import { Router } from "express";
import type { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "../db.ts";
import { publishWorkspace, publishUser } from "../services/realtime.ts";
import { notify } from "../services/notifications.ts";
import {
  workspaceSchema,
  taskPatchSchema,
  projectPatchSchema,
  projectSchema,
  taskSchema,
  commentSchema,
  roles,
  statuses,
  priorities,
} from "../../../../packages/shared/src/index.ts";
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
type Tx = Prisma.TransactionClient;
export type Context = {
  tx: Tx;
  req: Request;
  res: Response;
  wid: string;
  uid: string;
  role: (typeof roles)[number];
};
const fail = (status: number, message: string): never => {
  throw new HttpError(status, message);
};
export const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: import("express").NextFunction) => {
    void fn(req, res).catch(next);
  };
export const core = Router();
const person = { id: true, name: true, avatarUrl: true } as const;
const taskInclude = {
  assignees: { include: { user: { select: person } } },
  _count: { select: { comments: true, subtasks: true } },
} as const;
export const scope = (
  fn: (context: Context) => Promise<unknown>,
  write = false,
  allowGuest = false,
) =>
  wrap(async (req, res) => {
    const wid = String(req.params.wid),
      uid = res.locals.session.userId as string;
    const result = await db.$transaction(async (tx) => {
      if (write)
        await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${wid} FOR UPDATE`;
      const member = await tx.workspaceMember.findUnique({
        where: { userId_workspaceId: { userId: uid, workspaceId: wid } },
      });
      if (!member) return fail(404, "Workspace not found");
      if (write && !allowGuest && member.role === "GUEST")
        return fail(403, "Guests have read-only access");
      return fn({ tx, req, res, wid, uid, role: member.role });
    });
    if (write)
      await Promise.allSettled([
        publishWorkspace(wid),
        ...((res.locals.refreshUsers || []) as string[]).map(publishUser),
      ]);
    if (!res.headersSent) res.json(result);
  });
export const admin = (c: Context) => {
  if (c.role !== "OWNER" && c.role !== "ADMIN")
    fail(403, "Workspace admin access required");
};
export const project = async (c: Context) => {
  const p = await c.tx.project.findFirst({
    where: { id: String(c.req.params.pid), workspaceId: c.wid },
  });
  if (!p) return fail(404, "Project not found");
  return p;
};
export const task = async (c: Context) => {
  await project(c);
  const t = await c.tx.task.findFirst({
    where: {
      id: String(c.req.params.tid),
      projectId: String(c.req.params.pid),
    },
  });
  if (!t) return fail(404, "Task not found");
  return t;
};
export const log = (c: Context, action: string) =>
  c.tx.activityLog.create({
    data: { workspaceId: c.wid, userId: c.uid, action },
  });
core.get(
  "/workspaces",
  wrap(async (_req, res) => {
    const rows = await db.workspaceMember.findMany({
      where: { userId: res.locals.session.userId },
      include: { workspace: true },
      orderBy: { createdAt: "asc" },
    });
    res.json(rows.map((m) => ({ ...m.workspace, role: m.role })));
  }),
);
core.post(
  "/workspaces",
  wrap(async (req, res) => {
    const { name } = workspaceSchema.parse(req.body);
    const uid = res.locals.session.userId as string;
    const created = await db.$transaction(async (tx) => {
      const w = await tx.workspace.create({
        data: { name, members: { create: { userId: uid, role: "OWNER" } } },
      });
      await tx.activityLog.create({
        data: { workspaceId: w.id, userId: uid, action: `Created ${name}` },
      });
      return w;
    });
    res.status(201).json({ ...created, role: "OWNER" });
  }),
);
core.patch(
  "/workspaces/:wid",
  scope(async (c) => {
    admin(c);
    const input = workspaceSchema.parse(c.req.body);
    await log(c, `Renamed workspace to ${input.name}`);
    return c.tx.workspace.update({ where: { id: c.wid }, data: input });
  }, true),
);
core.get(
  "/workspaces/:wid/members",
  scope((c) =>
    c.tx.workspaceMember.findMany({
      where: { workspaceId: c.wid },
      include: { user: { select: { ...person, email: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ),
);
core.post(
  "/workspaces/:wid/members",
  scope(async (c) => {
    admin(c);
    const input = z
      .object({
        email: z
          .string()
          .trim()
          .email()
          .transform((v) => v.toLowerCase()),
        role: z.enum(["ADMIN", "MEMBER", "GUEST"]).default("MEMBER"),
      })
      .parse(c.req.body);
    if (input.role === "ADMIN" && c.role !== "OWNER")
      fail(403, "Only the owner can appoint admins");
    const user = await c.tx.user.findUnique({ where: { email: input.email } });
    if (!user)
      fail(
        400,
        "This person needs to register before being added. Invitations arrive in Phase 3.",
      );
    await c.tx.workspaceMember.create({
      data: { workspaceId: c.wid, userId: user!.id, role: input.role },
    });
    await log(c, `Added ${user!.name} to the workspace`);
    return { ok: true };
  }, true),
);
core.patch(
  "/workspaces/:wid/members/:uid",
  scope(async (c) => {
    admin(c);
    const { role } = z.object({ role: z.enum(roles) }).parse(c.req.body);
    const target = await c.tx.workspaceMember.findUnique({
      where: {
        userId_workspaceId: {
          userId: String(c.req.params.uid),
          workspaceId: c.wid,
        },
      },
    });
    if (!target) fail(404, "Member not found");
    if (target!.role === "OWNER")
      fail(400, "Transfer ownership to another member first");
    if (
      c.role !== "OWNER" &&
      (target!.role === "ADMIN" || role === "ADMIN" || role === "OWNER")
    )
      fail(403, "Only the owner can manage admins and ownership");
    if (role === "OWNER")
      await c.tx.workspaceMember.update({
        where: { userId_workspaceId: { userId: c.uid, workspaceId: c.wid } },
        data: { role: "ADMIN" },
      });
    await c.tx.workspaceMember.update({
      where: {
        userId_workspaceId: { userId: target!.userId, workspaceId: c.wid },
      },
      data: { role },
    });
    await log(c, "Updated a workspace role");
    return { ok: true };
  }, true),
);
core.delete(
  "/workspaces/:wid/members/:uid",
  scope(
    async (c) => {
      const uid = String(c.req.params.uid);
      const target = await c.tx.workspaceMember.findUnique({
        where: { userId_workspaceId: { userId: uid, workspaceId: c.wid } },
      });
      if (!target) fail(404, "Member not found");
      if (uid !== c.uid) admin(c);
      if (target!.role === "OWNER")
        fail(400, "Transfer workspace ownership before leaving");
      if (uid !== c.uid && target!.role === "ADMIN" && c.role !== "OWNER")
        fail(403, "Only the owner can remove admins");
      const owner = await c.tx.workspaceMember.findFirstOrThrow({
        where: { workspaceId: c.wid, role: "OWNER" },
      });
      await c.tx.project.updateMany({
        where: { workspaceId: c.wid, ownerId: uid },
        data: { ownerId: owner.userId },
      });
      await c.tx.taskAssignee.deleteMany({
        where: { userId: uid, task: { project: { workspaceId: c.wid } } },
      });
      await c.tx.workspaceMember.delete({
        where: { userId_workspaceId: { userId: uid, workspaceId: c.wid } },
      });
      await log(
        c,
        uid === c.uid ? "Left the workspace" : "Removed a workspace member",
      );
      return { ok: true };
    },
    true,
    true,
  ),
);
core.get(
  "/workspaces/:wid/projects",
  scope(async (c) => {
    const rows = await c.tx.project.findMany({
      where: { workspaceId: c.wid },
      include: { _count: { select: { tasks: true } } },
      orderBy: { createdAt: "desc" },
    });
    const completed = await c.tx.task.groupBy({
      by: ["projectId"],
      where: { project: { workspaceId: c.wid }, status: "DONE" },
      _count: true,
    });
    return rows.map((p) => ({
      ...p,
      completedTasks: completed.find((t) => t.projectId === p.id)?._count || 0,
    }));
  }),
);
core.post(
  "/workspaces/:wid/projects",
  scope(async (c) => {
    const input = projectSchema.parse(c.req.body);
    const p = await c.tx.project.create({
      data: { ...input, workspaceId: c.wid, ownerId: c.uid },
    });
    await log(c, `Created project: ${p.name}`);
    return p;
  }, true),
);
core.patch(
  "/workspaces/:wid/projects/:pid",
  scope(async (c) => {
    const p = await project(c);
    if (c.uid !== p.ownerId) admin(c);
    const input = projectPatchSchema.parse(c.req.body);
    await log(c, `Updated project: ${p.name}`);
    return c.tx.project.update({ where: { id: p.id }, data: input });
  }, true),
);
core.delete(
  "/workspaces/:wid/projects/:pid",
  scope(async (c) => {
    const p = await project(c);
    if (c.uid !== p.ownerId) admin(c);
    await c.tx.project.delete({ where: { id: p.id } });
    await log(c, `Deleted project: ${p.name}`);
    return { ok: true };
  }, true),
);
const querySchema = z.object({
  q: z.string().max(200).default(""),
  status: z.enum(statuses).optional(),
  priority: z.enum(priorities).optional(),
  assignee: z.string().optional(),
  sort: z.enum(["newest", "oldest", "due", "title"]).default("newest"),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
core.get(
  "/workspaces/:wid/projects/:pid/tasks",
  scope(async (c) => {
    const p = await project(c),
      q = querySchema.parse(c.req.query);
    const where: Prisma.TaskWhereInput = {
      projectId: p.id,
      ...(q.status ? { status: q.status } : {}),
      ...(q.priority ? { priority: q.priority } : {}),
      ...(q.assignee ? { assignees: { some: { userId: q.assignee } } } : {}),
      ...(q.q
        ? {
            OR: [
              { title: { contains: q.q, mode: "insensitive" } },
              { description: { contains: q.q, mode: "insensitive" } },
              { labels: { has: q.q } },
            ],
          }
        : {}),
    };
    const total = await c.tx.task.count({ where });
    const items = await c.tx.task.findMany({
      where,
      include: taskInclude,
      take: 50,
      skip: (q.page - 1) * 50,
      orderBy:
        q.sort === "due"
          ? [{ dueDate: { sort: "asc", nulls: "last" } }, { id: "asc" }]
          : q.sort === "title"
            ? [{ title: "asc" }, { id: "asc" }]
            : [
                { createdAt: q.sort === "oldest" ? "asc" : "desc" },
                { id: "asc" },
              ],
    });
    return { items, total, page: q.page, pageSize: 50 };
  }),
);
async function validateTask(
  c: Context,
  input: { assigneeIds?: string[]; parentId?: string | null },
  id?: string,
) {
  if (input.assigneeIds) {
    const ids = [...new Set(input.assigneeIds)];
    const count = await c.tx.workspaceMember.count({
      where: {
        workspaceId: c.wid,
        userId: { in: ids },
        role: { not: "GUEST" },
      },
    });
    if (count !== ids.length)
      fail(400, "Assignees must be non-guest members of this workspace");
  }
  if (input.parentId) {
    const parent = await c.tx.task.findFirst({
      where: {
        id: input.parentId,
        projectId: String(c.req.params.pid),
        parentId: null,
      },
    });
    if (!parent || parent.id === id)
      fail(400, "Choose a top-level task in this project");
    if (id && (await c.tx.task.count({ where: { parentId: id } })))
      fail(400, "A task with subtasks cannot itself become a subtask");
  }
}
core.post(
  "/workspaces/:wid/projects/:pid/tasks",
  scope(async (c) => {
    const p = await project(c);
    if (p.archived) fail(400, "Restore the project before editing tasks");
    const input = taskSchema.parse(c.req.body);
    await validateTask(c, input);
    const { assigneeIds, ...data } = input;
    const t = await c.tx.task.create({
      data: {
        ...data,
        projectId: p.id,
        assignees: {
          create: [...new Set(assigneeIds)].map((userId) => ({ userId })),
        },
      },
      include: taskInclude,
    });
    await log(c, `Created task: ${t.title}`);
    await notify(
      c.tx,
      c.wid,
      c.uid,
      assigneeIds,
      `Assigned to: ${t.title}`,
      `/projects/${t.projectId}`,
    );
    c.res.locals.refreshUsers = assigneeIds;
    return t;
  }, true),
);
core.patch(
  "/workspaces/:wid/projects/:pid/tasks/:tid",
  scope(async (c) => {
    const t = await task(c);
    const p = await project(c);
    if (p.archived) fail(400, "Restore the project before editing tasks");
    const input = taskPatchSchema.parse(c.req.body);
    await validateTask(c, input, t.id);
    const { assigneeIds, ...data } = input;
    const previous = await c.tx.taskAssignee.findMany({
      where: { taskId: t.id },
    });
    if (assigneeIds)
      await c.tx.taskAssignee.deleteMany({ where: { taskId: t.id } });
    const updated = await c.tx.task.update({
      where: { id: t.id },
      data: {
        ...data,
        ...(assigneeIds
          ? {
              assignees: {
                create: [...new Set(assigneeIds)].map((userId) => ({ userId })),
              },
            }
          : {}),
      },
      include: taskInclude,
    });
    await log(c, `Updated task: ${t.title}`);
    const added = (assigneeIds || []).filter(
      (id) => !previous.some((a) => a.userId === id),
    );
    await notify(
      c.tx,
      c.wid,
      c.uid,
      added,
      `Assigned to: ${t.title}`,
      `/projects/${t.projectId}`,
    );
    c.res.locals.refreshUsers = added;
    return updated;
  }, true),
);
core.delete(
  "/workspaces/:wid/projects/:pid/tasks/:tid",
  scope(async (c) => {
    const t = await task(c);
    if ((await project(c)).archived)
      fail(400, "Restore the project before editing tasks");
    await c.tx.task.delete({ where: { id: t.id } });
    await log(c, `Deleted task: ${t.title}`);
    return { ok: true };
  }, true),
);
core.get(
  "/workspaces/:wid/projects/:pid/tasks/:tid/comments",
  scope(async (c) => {
    const t = await task(c);
    return c.tx.comment.findMany({
      where: { taskId: t.id },
      include: { author: { select: person } },
      orderBy: { createdAt: "asc" },
      take: 200,
    });
  }),
);
core.post(
  "/workspaces/:wid/projects/:pid/tasks/:tid/comments",
  scope(async (c) => {
    const t = await task(c);
    const input = commentSchema.parse(c.req.body);
    const comment = await c.tx.comment.create({
      data: { ...input, taskId: t.id, authorId: c.uid },
      include: { author: { select: person } },
    });
    await log(c, `Commented on: ${t.title}`);
    const recipients = (
      await c.tx.taskAssignee.findMany({ where: { taskId: t.id } })
    ).map((a) => a.userId);
    await notify(
      c.tx,
      c.wid,
      c.uid,
      recipients,
      `New comment on: ${t.title}`,
      `/projects/${t.projectId}`,
    );
    c.res.locals.refreshUsers = recipients;
    return comment;
  }, true),
);
for (const method of ["patch", "delete"] as const)
  core[method](
    "/workspaces/:wid/projects/:pid/tasks/:tid/comments/:cid",
    scope(async (c) => {
      const t = await task(c);
      const comment = await c.tx.comment.findFirst({
        where: { id: String(c.req.params.cid), taskId: t.id },
      });
      if (!comment) fail(404, "Comment not found");
      if (comment!.authorId !== c.uid) admin(c);
      if (method === "delete") {
        await c.tx.comment.delete({ where: { id: comment!.id } });
        return { ok: true };
      }
      return c.tx.comment.update({
        where: { id: comment!.id },
        data: commentSchema.parse(c.req.body),
        include: { author: { select: person } },
      });
    }, true),
  );
