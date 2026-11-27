import { Server } from "socket.io";
import type { Socket } from "socket.io";
import type { Server as HttpServer } from "node:http";
import { randomUUID } from "node:crypto";
import { db } from "../db.ts";
import { digest } from "../security.ts";
let io: Server | undefined;
const origin = process.env.WEB_ORIGIN || "http://localhost:5173";
async function sessionValid(socket: Socket) {
  const session = await db.session.findUnique({
    where: { id: socket.data.sessionId },
  });
  return !!session && session.expiresAt > new Date();
}
async function allowed(socket: Socket, wid: string) {
  return (
    (await sessionValid(socket)) &&
    !!(await db.workspaceMember.findUnique({
      where: {
        userId_workspaceId: { userId: socket.data.userId, workspaceId: wid },
      },
    }))
  );
}
async function presence(wid: string) {
  if (!io) return;
  const sockets = [...io.sockets.sockets.values()].filter((s) =>
    s.rooms.has(`workspace:${wid}`),
  );
  const users = new Map<string, { id: string; name: string }>();
  for (const socket of sockets) {
    if (await allowed(socket, wid))
      users.set(socket.data.userId, {
        id: socket.data.userId,
        name: socket.data.name,
      });
    else socket.disconnect(true);
  }
  io.to(`workspace:${wid}`).emit("presence", {
    workspaceId: wid,
    users: [...users.values()],
  });
}
export async function publishWorkspace(wid: string) {
  if (!io) return;
  for (const socket of io.sockets.sockets.values()) {
    if (socket.rooms.has(`workspace:${wid}`) && !(await allowed(socket, wid)))
      socket.disconnect(true);
  }
  io.to(`workspace:${wid}`).emit("changed", {
    id: randomUUID(),
    workspaceId: wid,
  });
  await presence(wid);
}
export async function publishUser(uid: string) {
  if (!io) return;
  for (const socket of io.sockets.sockets.values())
    if (socket.data.userId === uid) {
      if (await sessionValid(socket)) socket.emit("inbox-changed");
      else socket.disconnect(true);
    }
}
export function attachRealtime(server: HttpServer) {
  const realtime = new Server(server, {
    cors: { origin, credentials: true },
    allowRequest: (req, done) => done(null, req.headers.origin === origin),
    maxHttpBufferSize: 8192,
  });
  io = realtime;
  realtime.use(async (socket, next) => {
    try {
      const name =
        process.env.NODE_ENV === "production"
          ? "__Host-git_session"
          : "git_session";
      const raw = (socket.handshake.headers.cookie || "")
        .split(";")
        .map((v) => v.trim())
        .find((v) => v.startsWith(`${name}=`))
        ?.slice(name.length + 1);
      const session = raw
        ? await db.session.findUnique({
            where: { tokenHash: digest(raw) },
            include: { user: { select: { name: true } } },
          })
        : null;
      if (
        !session ||
        session.expiresAt <= new Date() ||
        socket.handshake.auth.csrfToken !== session.csrfToken
      )
        return next(new Error("Authentication required"));
      socket.data = {
        userId: session.userId,
        sessionId: session.id,
        name: session.user.name,
        windowStart: Date.now(),
        events: 0,
      };
      next();
    } catch {
      next(new Error("Authentication unavailable"));
    }
  });
  realtime.on("connection", (socket) => {
    socket.use(async (_packet, next) => {
      try {
        if (Date.now() - socket.data.windowStart > 60_000) {
          socket.data.windowStart = Date.now();
          socket.data.events = 0;
        }
        if (++socket.data.events > 120 || !(await sessionValid(socket))) {
          socket.disconnect(true);
          return;
        }
        next();
      } catch {
        socket.disconnect(true);
      }
    });
    socket.on(
      "subscribe",
      async (input: unknown, ack?: (data: object) => void) => {
        try {
          const data = input as { workspaceId?: unknown; projectId?: unknown };
          if (
            typeof data?.workspaceId !== "string" ||
            !(await allowed(socket, data.workspaceId))
          )
            return ack?.({ error: "Workspace unavailable" });
          if (
            data.projectId !== undefined &&
            (typeof data.projectId !== "string" ||
              !(await db.project.findFirst({
                where: { id: data.projectId, workspaceId: data.workspaceId },
              })))
          )
            return ack?.({ error: "Project unavailable" });
          const previous = socket.data.workspaceId;
          for (const room of socket.rooms)
            if (room !== socket.id) await socket.leave(room);
          socket.data.workspaceId = data.workspaceId;
          await socket.join(`workspace:${data.workspaceId}`);
          if (data.projectId) await socket.join(`project:${data.projectId}`);
          ack?.({ ok: true });
          if (previous && previous !== data.workspaceId)
            await presence(previous);
          await presence(data.workspaceId);
        } catch {
          ack?.({ error: "Subscription unavailable" });
        }
      },
    );
    socket.on("typing", async (input: unknown) => {
      try {
        const data = input as { projectId?: unknown; active?: unknown };
        if (
          typeof data?.projectId !== "string" ||
          typeof data.active !== "boolean" ||
          !socket.rooms.has(`project:${data.projectId}`) ||
          !(await allowed(socket, socket.data.workspaceId))
        )
          return;
        const membership = await db.workspaceMember.findUnique({
          where: {
            userId_workspaceId: {
              userId: socket.data.userId,
              workspaceId: socket.data.workspaceId,
            },
          },
        });
        if (membership?.role === "GUEST") return;
        socket.to(`project:${data.projectId}`).emit("typing", {
          projectId: data.projectId,
          userId: socket.data.userId,
          name: socket.data.name,
          active: data.active,
        });
      } catch {
        /* Transient disconnects are recovered by reconnect. */
      }
    });
    socket.on("disconnect", () => {
      if (socket.data.workspaceId)
        void presence(socket.data.workspaceId).catch(() => {});
    });
  });
  const timer = setInterval(() => {
    for (const socket of realtime.sockets.sockets.values())
      void sessionValid(socket)
        .then((valid) => {
          if (!valid) socket.disconnect(true);
        })
        .catch(() => socket.disconnect(true));
  }, 30_000);
  timer.unref();
  server.on("close", () => clearInterval(timer));
  return realtime;
}
