import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { db } from "../db.ts";
import { scope, wrap, admin, project, task, log, HttpError } from "./core.ts";
import { publishWorkspace, publishUser } from "../services/realtime.ts";
import { notify } from "../services/notifications.ts";
export const collaboration = Router();
const planningBase = "/workspaces/:wid/projects/:pid";
const milestoneInput = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(2000).default(""),
  dueDate: z.string().datetime().nullable().optional(),
  status: z.enum(["OPEN", "DONE"]).default("OPEN"),
});
const documentInput = z.object({
  title: z.string().trim().min(1).max(160),
  content: z.string().max(100000),
});
const base = "/workspaces/:wid/projects/:pid";
const files = base + "/tasks/:tid/attachments";
const fileSelect = {
  id: true,
  name: true,
  mimeType: true,
  size: true,
  uploaderId: true,
  createdAt: true,
} as const;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
});
collaboration.get(
  "/invitations",
  wrap(async (_req, res) =>
    res.json(
      await db.workspaceInvitation.findMany({
        where: {
          email: res.locals.session.user.email,
          status: "PENDING",
          expiresAt: { gt: new Date() },
        },
        include: { workspace: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      }),
    ),
  ),
);
collaboration.get(
  "/workspaces/:wid/invitations",
  scope(async (c) => {
    admin(c);
    return c.tx.workspaceInvitation.findMany({
      where: { workspaceId: c.wid },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }),
);
collaboration.post(
  "/workspaces/:wid/invitations",
  scope(async (c) => {
    admin(c);
    const input = z
      .object({
        email: z.email().toLowerCase(),
        role: z.enum(["ADMIN", "MEMBER", "GUEST"]).default("MEMBER"),
      })
      .parse(c.req.body);
    if (input.role === "ADMIN" && c.role !== "OWNER")
      throw new HttpError(403, "Only owners may invite admins");
    const user = await c.tx.user.findUnique({ where: { email: input.email } });
    if (
      user &&
      (await c.tx.workspaceMember.findUnique({
        where: { userId_workspaceId: { userId: user.id, workspaceId: c.wid } },
      }))
    )
      throw new HttpError(409, "Already a workspace member");
    const data = {
      ...input,
      status: "PENDING",
      expiresAt: new Date(Date.now() + 7 * 86400000),
    };
    const invite = await c.tx.workspaceInvitation.upsert({
      where: { workspaceId_email: { workspaceId: c.wid, email: input.email } },
      create: { workspaceId: c.wid, ...data },
      update: data,
    });
    if (user) {
      await notify(
        c.tx,
        c.wid,
        c.uid,
        [user.id],
        "You have a workspace invitation",
        "/team",
      );
      c.res.locals.refreshUsers = [user.id];
    }
    await log(c, `Invited ${input.email}`);
    return invite;
  }, true),
);
collaboration.delete(
  "/workspaces/:wid/invitations/:iid",
  scope(async (c) => {
    admin(c);
    const invite = await c.tx.workspaceInvitation.findFirst({
      where: { id: String(c.req.params.iid), workspaceId: c.wid },
    });
    if (!invite) throw new HttpError(404, "Invitation not found");
    if (invite.role === "ADMIN" && c.role !== "OWNER")
      throw new HttpError(403, "Only owners may revoke admin invitations");
    await c.tx.workspaceInvitation.update({
      where: { id: invite.id },
      data: { status: "REVOKED" },
    });
    return { ok: true };
  }, true),
);

collaboration.get(
  planningBase + "/milestones",
  scope(async (c) => {
    const p = await project(c);
    return c.tx.milestone.findMany({
      where: { projectId: p.id },
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
    });
  }),
);
collaboration.post(
  planningBase + "/milestones",
  scope(async (c) => {
    const p = await project(c);
    if (p.archived) throw new HttpError(409, "Restore this project first");
    const input = milestoneInput.parse(c.req.body);
    const row = await c.tx.milestone.create({
      data: {
        projectId: p.id,
        ...input,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
      },
    });
    await log(c, `Created milestone: ${row.name}`);
    return row;
  }, true),
);
collaboration.patch(
  planningBase + "/milestones/:mid",
  scope(async (c) => {
    const p = await project(c);
    admin(c);
    const input = milestoneInput.partial().parse(c.req.body);
    const row = await c.tx.milestone.findFirst({
      where: { id: String(c.req.params.mid), projectId: p.id },
    });
    if (!row) throw new HttpError(404, "Milestone not found");
    return c.tx.milestone.update({
      where: { id: row.id },
      data: {
        ...input,
        dueDate:
          input.dueDate === undefined
            ? undefined
            : input.dueDate
              ? new Date(input.dueDate)
              : null,
      },
    });
  }, true),
);
collaboration.delete(
  planningBase + "/milestones/:mid",
  scope(async (c) => {
    const p = await project(c);
    admin(c);
    const row = await c.tx.milestone.findFirst({
      where: { id: String(c.req.params.mid), projectId: p.id },
    });
    if (!row) throw new HttpError(404, "Milestone not found");
    await c.tx.milestone.delete({ where: { id: row.id } });
    return { ok: true };
  }, true),
);
collaboration.get(
  planningBase + "/planning",
  scope(async (c) => {
    const p = await project(c);
    const tasks = await c.tx.task.findMany({
      where: { projectId: p.id },
      select: {
        id: true,
        title: true,
        status: true,
        dueDate: true,
        createdAt: true,
        updatedAt: true,
        parentId: true,
      },
      orderBy: { dueDate: "asc" },
    });
    const milestones = await c.tx.milestone.findMany({
      where: { projectId: p.id },
      orderBy: { dueDate: "asc" },
    });
    return {
      project: { id: p.id, name: p.name, dueDate: p.dueDate },
      tasks,
      milestones,
    };
  }),
);
collaboration.get(
  "/workspaces/:wid/analytics",
  scope(async (c) => {
    const projects = await c.tx.project.findMany({
      where: { workspaceId: c.wid },
      select: {
        id: true,
        name: true,
        archived: true,
        dueDate: true,
        status: true,
        _count: { select: { tasks: true } },
      },
    });
    const tasks = await c.tx.task.findMany({
      where: { project: { workspaceId: c.wid } },
      select: {
        status: true,
        priority: true,
        dueDate: true,
        projectId: true,
        updatedAt: true,
      },
    });
    const byStatus = Object.fromEntries(
      ["BACKLOG", "TODO", "IN_PROGRESS", "DONE"].map((s) => [
        s,
        tasks.filter((t) => t.status === s).length,
      ]),
    );
    const overdue = tasks.filter(
      (t) => t.dueDate && t.dueDate < new Date() && t.status !== "DONE",
    ).length;
    return {
      projects,
      tasksTotal: tasks.length,
      completed: tasks.filter((t) => t.status === "DONE").length,
      overdue,
      byStatus,
      completionRate: tasks.length
        ? Math.round(
            (tasks.filter((t) => t.status === "DONE").length / tasks.length) *
              100,
          )
        : 0,
    };
  }),
);
collaboration.get(
  "/workspaces/:wid/reports",
  scope(async (c) => {
    const projects = await c.tx.project.findMany({
      where: { workspaceId: c.wid },
      include: {
        tasks: { select: { status: true, priority: true, dueDate: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    return projects.map((p) => ({
      id: p.id,
      name: p.name,
      archived: p.archived,
      dueDate: p.dueDate,
      total: p.tasks.length,
      done: p.tasks.filter((t) => t.status === "DONE").length,
      overdue: p.tasks.filter(
        (t) => t.dueDate && t.dueDate < new Date() && t.status !== "DONE",
      ).length,
      priorities: Object.fromEntries(
        ["LOW", "MEDIUM", "HIGH", "URGENT"].map((x) => [
          x,
          p.tasks.filter((t) => t.priority === x).length,
        ]),
      ),
    }));
  }),
);
collaboration.get(
  planningBase + "/documents",
  scope(async (c) => {
    const p = await project(c);
    return c.tx.document.findMany({
      where: { projectId: p.id },
      orderBy: { updatedAt: "desc" },
    });
  }),
);
collaboration.post(
  planningBase + "/documents",
  scope(async (c) => {
    const p = await project(c);
    if (p.archived) throw new HttpError(409, "Restore this project first");
    const input = documentInput.parse(c.req.body);
    const row = await c.tx.document.create({
      data: { projectId: p.id, ...input },
    });
    await log(c, `Created document: ${row.title}`);
    return row;
  }, true),
);
collaboration.patch(
  planningBase + "/documents/:did",
  scope(async (c) => {
    const p = await project(c);
    const input = documentInput.partial().parse(c.req.body);
    const row = await c.tx.document.findFirst({
      where: { id: String(c.req.params.did), projectId: p.id },
    });
    if (!row) throw new HttpError(404, "Document not found");
    return c.tx.document.update({ where: { id: row.id }, data: input });
  }, true),
);
collaboration.delete(
  planningBase + "/documents/:did",
  scope(async (c) => {
    const p = await project(c);
    admin(c);
    const row = await c.tx.document.findFirst({
      where: { id: String(c.req.params.did), projectId: p.id },
    });
    if (!row) throw new HttpError(404, "Document not found");
    await c.tx.document.delete({ where: { id: row.id } });
    return { ok: true };
  }, true),
);
const depPath = planningBase + "/tasks/:tid/dependencies";
collaboration.get(
  depPath,
  scope(async (c) => {
    const t = await task(c);
    return c.tx.taskDependency.findMany({
      where: { taskId: t.id },
      include: {
        dependsOn: {
          select: { id: true, title: true, status: true, dueDate: true },
        },
      },
    });
  }),
);
collaboration.post(
  depPath,
  scope(async (c) => {
    const t = await task(c);
    const { dependsOnId } = z
      .object({ dependsOnId: z.string() })
      .parse(c.req.body);
    if (dependsOnId === t.id)
      throw new HttpError(400, "A task cannot depend on itself");
    const other = await c.tx.task.findFirst({
      where: { id: dependsOnId, projectId: t.projectId },
    });
    if (!other) throw new HttpError(404, "Dependency task not found");
    const cycle = await c.tx.taskDependency.findUnique({
      where: { taskId_dependsOnId: { taskId: dependsOnId, dependsOnId: t.id } },
    });
    if (cycle) throw new HttpError(409, "That dependency would create a cycle");
    return c.tx.taskDependency.create({
      data: { taskId: t.id, dependsOnId },
      include: {
        dependsOn: {
          select: { id: true, title: true, status: true, dueDate: true },
        },
      },
    });
  }, true),
);
collaboration.delete(
  depPath + "/:did",
  scope(async (c) => {
    const t = await task(c);
    await c.tx.taskDependency.delete({
      where: {
        taskId_dependsOnId: {
          taskId: t.id,
          dependsOnId: String(c.req.params.did),
        },
      },
    });
    return { ok: true };
  }, true),
);
collaboration.post(
  "/invitations/:iid/respond",
  wrap(async (req, res) => {
    const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
    const uid = res.locals.session.userId as string;
    const invitation = await db.$transaction(async (tx) => {
      const first = await tx.workspaceInvitation.findUnique({
        where: { id: String(req.params.iid) },
      });
      if (!first || first.email !== res.locals.session.user.email)
        throw new HttpError(404, "Invitation not found");
      await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${first.workspaceId} FOR UPDATE`;
      const i = await tx.workspaceInvitation.findUniqueOrThrow({
        where: { id: first.id },
      });
      if (i.status !== "PENDING" || i.expiresAt <= new Date())
        throw new HttpError(
          409,
          "Invitation has expired or already been answered",
        );
      if (accept) {
        await tx.workspaceMember.upsert({
          where: {
            userId_workspaceId: { userId: uid, workspaceId: i.workspaceId },
          },
          create: { userId: uid, workspaceId: i.workspaceId, role: i.role },
          update: {},
        });
        await tx.activityLog.create({
          data: {
            workspaceId: i.workspaceId,
            userId: uid,
            action: "Joined through an invitation",
          },
        });
      }
      return tx.workspaceInvitation.update({
        where: { id: i.id },
        data: { status: accept ? "ACCEPTED" : "REJECTED" },
      });
    });
    await Promise.allSettled([
      publishWorkspace(invitation.workspaceId),
      publishUser(uid),
    ]);
    res.json(invitation);
  }),
);
collaboration.get(
  "/notifications",
  wrap(async (_req, res) => {
    const userId = res.locals.session.userId as string;
    const where = {
      userId,
      workspace: {
        OR: [
          { members: { some: { userId } } },
          {
            invitations: {
              some: {
                email: res.locals.session.user.email,
                status: "PENDING",
                expiresAt: { gt: new Date() },
              },
            },
          },
        ],
      },
    };
    res.json({
      items: await db.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      unread: await db.notification.count({
        where: { ...where, readAt: null },
      }),
    });
  }),
);
collaboration.patch(
  "/notifications/:nid",
  wrap(async (req, res) => {
    await db.notification.updateMany({
      where: {
        userId: res.locals.session.userId,
        ...(req.params.nid === "all" ? {} : { id: String(req.params.nid) }),
      },
      data: { readAt: new Date() },
    });
    await publishUser(res.locals.session.userId).catch(() => {});
    res.json({ ok: true });
  }),
);
collaboration.get(
  "/workspaces/:wid/activity",
  scope(async (c) => {
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .default(1)
      .parse(c.req.query.page);
    return c.tx.activityLog.findMany({
      where: { workspaceId: c.wid },
      include: { user: { select: { name: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * 30,
      take: 30,
    });
  }),
);
collaboration.get(
  base + "/messages",
  scope(async (c) => {
    const p = await project(c);
    return c.tx.discussionMessage.findMany({
      where: { projectId: p.id },
      include: { author: { select: { id: true, name: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
    });
  }),
);
collaboration.post(
  base + "/messages",
  scope(async (c) => {
    const p = await project(c);
    if (p.archived) throw new HttpError(409, "Restore this project to post");
    const { body } = z
      .object({ body: z.string().trim().min(1).max(4000) })
      .parse(c.req.body);
    const message = await c.tx.discussionMessage.create({
      data: { projectId: p.id, authorId: c.uid, body },
      include: { author: { select: { id: true, name: true } } },
    });
    await log(c, `Posted in ${p.name}`);
    await notify(
      c.tx,
      c.wid,
      c.uid,
      [p.ownerId],
      `New discussion in ${p.name}`,
      `/projects/${p.id}`,
    );
    c.res.locals.refreshUsers = [p.ownerId];
    return message;
  }, true),
);
collaboration.get(
  files,
  scope(async (c) => {
    const t = await task(c);
    return c.tx.attachment.findMany({
      where: { taskId: t.id },
      select: fileSelect,
      orderBy: { createdAt: "asc" },
    });
  }),
);
collaboration.post(
  files,
  upload.single("file"),
  scope(async (c) => {
    const t = await task(c);
    const p = await project(c);
    if (p.archived) throw new HttpError(409, "Restore this project to upload");
    const f = c.req.file;
    if (!f || !f.size) throw new HttpError(400, "Choose a non-empty file");
    const name = f.originalname
      .replace(/[/\\\x00-\x1f\x7f]/g, "_")
      .slice(0, 120);
    const ext = name.split(".").pop()?.toLowerCase();
    let mime = "";
    if (
      ext === "png" &&
      f.buffer
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    )
      mime = "image/png";
    if (
      ["jpg", "jpeg"].includes(ext || "") &&
      f.buffer[0] === 255 &&
      f.buffer[1] === 216 &&
      f.buffer[2] === 255
    )
      mime = "image/jpeg";
    if (ext === "pdf" && f.buffer.subarray(0, 5).toString() === "%PDF-")
      mime = "application/pdf";
    if (["txt", "md", "csv", "json"].includes(ext || "")) {
      try {
        new TextDecoder("utf-8", { fatal: true }).decode(f.buffer);
        if (!f.buffer.includes(0)) mime = "text/plain";
      } catch {
        /* reject binary text */
      }
    }
    if (!mime)
      throw new HttpError(
        400,
        "Supported files: PNG, JPG, PDF, UTF-8 TXT, MD, CSV and JSON",
      );
    if ((await c.tx.attachment.count({ where: { taskId: t.id } })) >= 25)
      throw new HttpError(409, "Maximum 25 files per task");
    const used = await c.tx.attachment.aggregate({
      where: { task: { project: { workspaceId: c.wid } } },
      _sum: { size: true },
    });
    if ((used._sum.size || 0) + f.size > 100 * 1024 * 1024)
      throw new HttpError(409, "Workspace file storage limit reached (100 MB)");
    const result = await c.tx.attachment.create({
      data: {
        taskId: t.id,
        uploaderId: c.uid,
        name,
        mimeType: mime,
        size: f.size,
        data: new Uint8Array(f.buffer),
      },
      select: fileSelect,
    });
    await log(c, `Attached ${name} to ${t.title}`);
    return result;
  }, true),
);
collaboration.get(
  files + "/:aid/download",
  scope(async (c) => {
    const t = await task(c);
    const f = await c.tx.attachment.findFirst({
      where: { id: String(c.req.params.aid), taskId: t.id },
    });
    if (!f) throw new HttpError(404, "File not found");
    c.res.set({
      "Content-Type": "application/octet-stream",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    });
    c.res.send(Buffer.from(f.data));
  }),
);
collaboration.delete(
  files + "/:aid",
  scope(async (c) => {
    const t = await task(c);
    const f = await c.tx.attachment.findFirst({
      where: { id: String(c.req.params.aid), taskId: t.id },
    });
    if (!f) throw new HttpError(404, "File not found");
    if (f.uploaderId !== c.uid) admin(c);
    await c.tx.attachment.delete({ where: { id: f.id } });
    await log(c, `Removed attachment ${f.name}`);
    return { ok: true };
  }, true),
);

collaboration.get(
  "/workspaces/:wid/team-balance",
  scope(async (c) => {
    const members = await c.tx.workspaceMember.findMany({
      where: { workspaceId: c.wid },
      include: { user: { select: { id: true, name: true } } },
    });
    return Promise.all(
      members.map(async (m) => ({
        id: m.userId,
        name: m.user.name,
        role: m.role,
        active: await c.tx.taskAssignee.count({
          where: {
            userId: m.userId,
            task: { project: { workspaceId: c.wid }, status: { not: "DONE" } },
          },
        }),
        done: await c.tx.taskAssignee.count({
          where: {
            userId: m.userId,
            task: { project: { workspaceId: c.wid }, status: "DONE" },
          },
        }),
      })),
    );
  }),
);
collaboration.get(
  planningBase + "/pulse",
  scope(async (c) => {
    const p = await project(c);
    const tasks = await c.tx.task.findMany({
      where: { projectId: p.id },
      select: { status: true, dueDate: true, updatedAt: true },
    });
    const total = tasks.length,
      done = tasks.filter((t) => t.status === "DONE").length,
      overdue = tasks.filter(
        (t) => t.dueDate && t.dueDate < new Date() && t.status !== "DONE",
      ).length;
    return {
      project: { id: p.id, name: p.name, githubUrl: p.githubUrl },
      health:
        total === 0
          ? "PLANNING"
          : overdue > Math.max(2, total * 0.25)
            ? "AT_RISK"
            : done / total > 0.7
              ? "STRONG"
              : "ON_TRACK",
      total,
      done,
      overdue,
      completionRate: total ? Math.round((done / total) * 100) : 0,
    };
  }),
);
collaboration.patch(
  planningBase + "/integration",
  scope(async (c) => {
    admin(c);
    const p = await project(c);
    const { githubUrl } = z
      .object({ githubUrl: z.string().url().or(z.literal("")) })
      .parse(c.req.body);
    return c.tx.project.update({ where: { id: p.id }, data: { githubUrl } });
  }, true),
);
collaboration.get(
  "/workspaces/:wid/templates",
  scope(async (c) =>
    c.tx.template.findMany({
      where: { workspaceId: c.wid },
      orderBy: { updatedAt: "desc" },
    }),
  ),
);
collaboration.post(
  "/workspaces/:wid/templates",
  scope(async (c) => {
    admin(c);
    const input = z
      .object({
        name: z.string().trim().min(1).max(120),
        description: z.string().max(500).default(""),
        tasks: z
          .array(
            z.object({
              title: z.string().min(1).max(160),
              description: z.string().max(2000).default(""),
              priority: z.string().default("MEDIUM"),
            }),
          )
          .max(100),
      })
      .parse(c.req.body);
    return c.tx.template.create({ data: { workspaceId: c.wid, ...input } });
  }, true),
);
collaboration.delete(
  "/workspaces/:wid/templates/:templateId",
  scope(async (c) => {
    admin(c);
    await c.tx.template.delete({
      where: { id: String(c.req.params.templateId) },
    });
    return { ok: true };
  }, true),
);
collaboration.post(
  planningBase + "/apply-template",
  scope(async (c) => {
    const p = await project(c);
    const { templateId } = z
      .object({ templateId: z.string() })
      .parse(c.req.body);
    const template = await c.tx.template.findFirst({
      where: { id: templateId, workspaceId: c.wid },
    });
    if (!template) throw new HttpError(404, "Template not found");
    if (p.archived) throw new HttpError(409, "Restore this project first");
    const tasks = Array.isArray(template.tasks)
      ? (template.tasks as {
          title: string;
          description?: string;
          priority?: string;
        }[])
      : [];
    for (const item of tasks)
      await c.tx.task.create({
        data: {
          projectId: p.id,
          title: item.title,
          description: item.description || "",
          priority: item.priority || "MEDIUM",
        },
      });
    await log(c, `Applied template: ${template.name}`);
    return { created: tasks.length };
  }, true),
);
collaboration.get(
  "/workspaces/:wid/achievements",
  scope(async (c) => {
    const projects = await c.tx.project.count({
      where: { workspaceId: c.wid, ownerId: c.uid },
    });
    const done = await c.tx.task.count({
      where: {
        project: { workspaceId: c.wid },
        status: "DONE",
        assignees: { some: { userId: c.uid } },
      },
    });
    const messages = await c.tx.discussionMessage.count({
      where: { authorId: c.uid, project: { workspaceId: c.wid } },
    });
    return {
      items: [
        {
          key: "first-project",
          label: "Project starter",
          earned: projects > 0,
          detail: "Own a project",
        },
        {
          key: "finisher",
          label: "Finisher",
          earned: done >= 5,
          detail: "Complete five assigned tasks",
        },
        {
          key: "conversation",
          label: "Team voice",
          earned: messages >= 3,
          detail: "Post three discussions",
        },
      ],
    };
  }),
);
