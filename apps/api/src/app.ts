import express from "express";
import type { Request, Response, NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import argon2 from "argon2";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import pino from "pino";
import {
  loginSchema,
  registerSchema,
  profileSchema,
} from "../../../packages/shared/src/index.ts";
import { db } from "./db.ts";
import { digest, token, publicSelect } from "./security.ts";
import { core, HttpError } from "./modules/core.ts";
import { collaboration } from "./modules/collaboration.ts";
import { MulterError } from "multer";
import { publishUser } from "./services/realtime.ts";

const logger = pino({
  level: process.env.NODE_ENV === "test" ? "silent" : "info",
});
const origin = process.env.WEB_ORIGIN || "http://localhost:5173";
const production = process.env.NODE_ENV === "production";
const cookieName = production ? "__Host-git_session" : "git_session";
const cookieOptions = {
  httpOnly: true,
  secure: production,
  sameSite: "lax" as const,
  path: "/",
};
const asyncRoute =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    void fn(req, res, next).catch(next);
  };
export const app = express();
app.disable("x-powered-by");
app.use(
  helmet(),
  cors({ origin, credentials: true }),
  express.json({ limit: "32kb" }),
  cookieParser(),
);
app.use(
  "/api",
  rateLimit({
    windowMs: 60_000,
    limit: 600,
    message: {
      error: "Too many requests. Please wait a minute and try again.",
    },
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
);
app.use((req, res, next) => {
  const requestId = token().slice(0, 16);
  res.setHeader("X-Request-Id", requestId);
  res.setHeader("Cache-Control", "no-store");
  res.on("finish", () =>
    logger.info(
      { requestId, method: req.method, path: req.path, status: res.statusCode },
      "request",
    ),
  );
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    req.get("origin") !== origin
  ) {
    res.status(403).json({ error: "Request origin not allowed" });
    return;
  }
  next();
});
app.get(
  "/api/health",
  asyncRoute(async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ status: "ok" });
  }),
);
app.get(
  "/api/ready",
  asyncRoute(async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ status: "ready" });
  }),
);
app.use(
  "/api/auth",
  rateLimit({
    windowMs: 15 * 60_000,
    limit: 30,
    skip: (req) => req.method === "GET",
    message: {
      error: "Too many sign-in attempts. Please try again in 15 minutes.",
    },
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
);
async function newSession(userId: string, res: Response) {
  const raw = token();
  const csrfToken = token();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60_000);
  await db.session.deleteMany({
    where: { userId, expiresAt: { lt: new Date() } },
  });
  await db.session.create({
    data: { userId, tokenHash: digest(raw), csrfToken, expiresAt },
  });
  res.cookie(cookieName, raw, { ...cookieOptions, expires: expiresAt });
  return csrfToken;
}
app.post(
  "/api/auth/register",
  asyncRoute(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    const user = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: input.email, name: input.name, passwordHash },
        select: publicSelect,
      });
      const workspace = await tx.workspace.create({
        data: {
          name: `${input.name.split(" ")[0]}'s workspace`,
          members: { create: { userId: user.id, role: "OWNER" } },
        },
      });
      await tx.activityLog.create({
        data: {
          userId: user.id,
          workspaceId: workspace.id,
          action: "Created your workspace",
        },
      });
      return user;
    });
    res.status(201).json({ user, csrfToken: await newSession(user.id, res) });
  }),
);
// Hash a dummy password for equivalent Argon2 work on unknown accounts.
const dummyHash = argon2.hash(token(), {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
});
app.post(
  "/api/auth/login",
  asyncRoute(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await db.user.findUnique({ where: { email: input.email } });
    const valid = await argon2.verify(
      user?.passwordHash || (await dummyHash),
      input.password,
    );
    if (!user || !valid) {
      res.status(401).json({ error: "Email or password is incorrect" });
      return;
    }
    if (req.cookies[cookieName])
      await db.session.deleteMany({
        where: { tokenHash: digest(req.cookies[cookieName]) },
      });
    const safeUser = await db.user.findUniqueOrThrow({
      where: { id: user.id },
      select: publicSelect,
    });
    res.json({ user: safeUser, csrfToken: await newSession(user.id, res) });
  }),
);
app.use(
  "/api",
  asyncRoute(async (req, res, next) => {
    const raw = req.cookies[cookieName];
    const session =
      typeof raw === "string"
        ? await db.session.findUnique({
            where: { tokenHash: digest(raw) },
            include: { user: { select: { email: true } } },
          })
        : null;
    if (!session || session.expiresAt <= new Date()) {
      res
        .clearCookie(cookieName, cookieOptions)
        .status(401)
        .json({ error: "Please sign in to continue" });
      return;
    }
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.get("x-csrf-token") !== session.csrfToken
    ) {
      res
        .status(403)
        .json({ error: "Invalid request token. Refresh and try again." });
      return;
    }
    res.locals.session = session;
    next();
  }),
);
app.use(
  "/api",
  rateLimit({
    windowMs: 60_000,
    limit: 300,
    keyGenerator: (_req, res) => res.locals.session.userId,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: "Too many requests. Please wait a minute and try again.",
    },
  }),
);
app.get(
  "/api/auth/me",
  asyncRoute(async (_req, res) => {
    res.json({
      user: await db.user.findUniqueOrThrow({
        where: { id: res.locals.session.userId },
        select: publicSelect,
      }),
      csrfToken: res.locals.session.csrfToken,
    });
  }),
);
app.use("/api", core);
app.use("/api", collaboration);
app.post(
  "/api/auth/logout",
  asyncRoute(async (_req, res) => {
    await db.session.delete({ where: { id: res.locals.session.id } });
    await publishUser(res.locals.session.userId).catch(() => {});
    res.clearCookie(cookieName, cookieOptions).status(204).end();
  }),
);
app.patch(
  "/api/users/me",
  asyncRoute(async (req, res) => {
    const input = profileSchema.parse(req.body);
    const user = await db.user.update({
      where: { id: res.locals.session.userId },
      data: input,
      select: publicSelect,
    });
    res.json({ user });
  }),
);
app.get(
  "/api/dashboard",
  asyncRoute(async (req, res) => {
    const userId = res.locals.session.userId as string;
    const memberships = await db.workspaceMember.findMany({
      where: { userId },
      include: { workspace: true },
      orderBy: { createdAt: "asc" },
    });
    const first = req.query.workspaceId
      ? memberships.find((m) => m.workspaceId === req.query.workspaceId)
      : memberships[0];
    if (req.query.workspaceId && !first)
      throw new HttpError(404, "Workspace not found");
    const activity = first
      ? await db.activityLog.findMany({
          where: { workspaceId: first.workspaceId },
          select: { id: true, action: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 10,
        })
      : [];
    const teammates = first
      ? await db.workspaceMember.count({
          where: { workspaceId: first.workspaceId },
        })
      : 0;
    res.json({
      workspace: {
        name: first?.workspace.name || "Personal workspace",
        role: first?.role || "MEMBER",
      },
      stats: [
        { label: "Your workspaces", value: memberships.length },
        { label: "Workspace members", value: teammates },
        { label: "Recent activity", value: activity.length },
      ],
      activity,
    });
  }),
);
app.use((_req, res) => {
  res.status(404).json({ error: "Endpoint not found" });
});
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof MulterError) {
    res
      .status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400)
      .json({ error: "Upload one supported file, at most 5 MB." });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof ZodError) {
    res
      .status(400)
      .json({ error: error.issues[0]?.message || "Invalid input" });
    return;
  }
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    res.status(409).json({
      error:
        "This record already exists. For an existing account, try signing in.",
    });
    return;
  }
  if (error instanceof SyntaxError) {
    res.status(400).json({ error: "Invalid JSON" });
    return;
  }
  logger.error(
    { errorType: error instanceof Error ? error.name : "UnknownError" },
    "Request failed",
  );
  res.status(500).json({ error: "Something went wrong. Please try again." });
});
