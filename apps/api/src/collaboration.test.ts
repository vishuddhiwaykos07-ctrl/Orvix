import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import { createServer } from "node:http";
import { io } from "socket.io-client";
import type { Socket } from "socket.io-client";
import { app } from "./app.ts";
import { db } from "./db.ts";
import { attachRealtime } from "./services/realtime.ts";
const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
suite("Phase 3 collaboration boundaries", () => {
  const origin = "http://localhost:5173",
    agents = [request.agent(app), request.agent(app), request.agent(app)];
  const emails = ["owner", "member", "outsider"].map(
      (n) => `collab-${n}-${Date.now()}@example.com`,
    ),
    tokens: string[] = [],
    cookies: string[] = [],
    ids: string[] = [];
  let wid = "",
    pid = "",
    tid = "",
    invite = "",
    file = "";
  const http = createServer(app),
    realtime = attachRealtime(http);
  let socket: Socket;
  let port = 0;
  const send = (
    i: number,
    method: "post" | "patch" | "delete",
    path: string,
    body: object = {},
  ) =>
    agents[i][method]("/api" + path)
      .set("Origin", origin)
      .set("X-CSRF-Token", tokens[i] || "")
      .send(body);
  const base = () => `/workspaces/${wid}`,
    project = () => `${base()}/projects/${pid}`,
    files = () => `${project()}/tasks/${tid}/attachments`;
  beforeAll(async () => {
    if (process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL)
      throw new Error("Separate test DB required");
    for (const [i, email] of emails.entries()) {
      const r = await send(i, "post", "/auth/register", {
        email,
        name: `Collab ${i}`,
        password: "Long testing password phrase",
      });
      expect(r.status).toBe(201);
      tokens.push(r.body.csrfToken);
      ids.push(r.body.user.id);
      cookies.push(
        (r.headers["set-cookie"] as unknown as string[])
          .map((c) => c.split(";")[0])
          .join(";"),
      );
    }
    wid = (await send(0, "post", "/workspaces", { name: "Collaboration lab" }))
      .body.id;
    pid = (
      await send(0, "post", base() + "/projects", { name: "Live project" })
    ).body.id;
    tid = (
      await send(0, "post", project() + "/tasks", { title: "Attached task" })
    ).body.id;
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
    port = (http.address() as { port: number }).port;
  });
  afterAll(async () => {
    socket?.disconnect();
    await new Promise<void>((resolve) => realtime.close(() => resolve()));
    const owned = await db.workspaceMember.findMany({
      where: { userId: { in: ids }, role: "OWNER" },
    });
    await db.workspace.deleteMany({
      where: { id: { in: owned.map((m) => m.workspaceId) } },
    });
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });
  it("invites only the matching account and prevents replay", async () => {
    const r = await send(0, "post", base() + "/invitations", {
      email: emails[1],
      role: "MEMBER",
    });
    expect(r.status).toBe(200);
    invite = r.body.id;
    expect((await agents[1].get("/api/invitations")).body).toHaveLength(1);
    expect(
      (
        await send(2, "post", `/invitations/${invite}/respond`, {
          accept: true,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await send(1, "post", `/invitations/${invite}/respond`, {
          accept: true,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await send(1, "post", `/invitations/${invite}/respond`, {
          accept: true,
        })
      ).status,
    ).toBe(409);
    expect(
      (await send(1, "post", base() + "/invitations", { email: emails[2] }))
        .status,
    ).toBe(403);
  });
  it("rejects expired and revoked invitations", async () => {
    const r = await send(0, "post", base() + "/invitations", {
      email: emails[2],
    });
    await db.workspaceInvitation.update({
      where: { id: r.body.id },
      data: { expiresAt: new Date(0) },
    });
    expect(
      (
        await send(2, "post", `/invitations/${r.body.id}/respond`, {
          accept: true,
        })
      ).status,
    ).toBe(409);
    await send(0, "post", base() + "/invitations", { email: emails[2] });
    await send(0, "delete", base() + "/invitations/" + r.body.id);
    expect(
      (
        await send(2, "post", `/invitations/${r.body.id}/respond`, {
          accept: true,
        })
      ).status,
    ).toBe(409);
  });
  it("stores private attachments and rejects spoofed or oversized uploads", async () => {
    const upload = (i: number, buffer: Buffer, name: string) =>
      agents[i]
        .post("/api" + files())
        .set("Origin", origin)
        .set("X-CSRF-Token", tokens[i])
        .attach("file", buffer, name);
    const r = await upload(1, Buffer.from("private notes"), "notes.txt");
    expect(r.status).toBe(200);
    file = r.body.id;
    expect(r.body.data).toBeUndefined();
    expect(
      (await agents[1].get("/api" + files() + `/${file}/download`)).status,
    ).toBe(200);
    expect(
      (await agents[2].get("/api" + files() + `/${file}/download`)).status,
    ).toBe(404);
    expect(
      (await upload(1, Buffer.from("fake image"), "image.png")).status,
    ).toBe(400);
    expect(
      (await upload(1, Buffer.alloc(5 * 1024 * 1024 + 1, 65), "big.txt"))
        .status,
    ).toBe(413);
    expect((await send(2, "delete", files() + "/" + file)).status).toBe(404);
  });
  it("persists discussions, assignment notices and read state privately", async () => {
    expect(
      (
        await send(1, "post", project() + "/messages", {
          body: "Team discussion",
        })
      ).status,
    ).toBe(200);
    expect(
      (await agents[0].get("/api" + project() + "/messages")).body[0].body,
    ).toBe("Team discussion");
    expect((await agents[2].get("/api" + project() + "/messages")).status).toBe(
      404,
    );
    await send(0, "patch", project() + "/tasks/" + tid, {
      assigneeIds: [ids[1]],
    });
    const notices = (await agents[1].get("/api/notifications")).body;
    expect(notices.unread).toBeGreaterThan(0);
    const n = notices.items.find((n: { message: string }) =>
      n.message.startsWith("Assigned"),
    );
    await send(2, "patch", "/notifications/" + n.id);
    expect(
      (await db.notification.findUniqueOrThrow({ where: { id: n.id } })).readAt,
    ).toBeNull();
    await send(1, "patch", "/notifications/all");
    expect((await agents[1].get("/api/notifications")).body.unread).toBe(0);
    expect(
      (await agents[1].get("/api" + base() + "/activity")).body.length,
    ).toBeGreaterThan(0);
  });
  it("authorizes socket rooms, delivers updates, and revokes access immediately", async () => {
    socket = io(`http://127.0.0.1:${port}`, {
      transports: ["websocket"],
      extraHeaders: { Origin: origin, Cookie: cookies[1] },
      auth: { csrfToken: tokens[1] },
      reconnection: false,
    });
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    expect(
      await socket.emitWithAck("subscribe", { workspaceId: "other" }),
    ).toHaveProperty("error");
    expect(
      await socket.emitWithAck("subscribe", {
        workspaceId: wid,
        projectId: pid,
      }),
    ).toEqual({ ok: true });
    const changed = new Promise<{ workspaceId: string }>((resolve) =>
      socket.once("changed", resolve),
    );
    await send(0, "patch", project() + "/tasks/" + tid, { status: "DONE" });
    expect((await changed).workspaceId).toBe(wid);
    const disconnected = new Promise((resolve) =>
      socket.once("disconnect", resolve),
    );
    await send(0, "delete", base() + "/members/" + ids[1]);
    await disconnected;
    expect(
      (await agents[1].get("/api" + files() + `/${file}/download`)).status,
    ).toBe(404);
  }, 10000);
});
