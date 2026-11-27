import { afterAll, beforeAll, describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "./app.ts";
import { db } from "./db.ts";
const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
suite("Phase 2 workspace, project and task workflows", () => {
  const origin = "http://localhost:5173",
    stamp = Date.now();
  const owner = request.agent(app),
    member = request.agent(app),
    guest = request.agent(app),
    outsider = request.agent(app);
  const emails = ["owner", "member", "guest", "outsider"].map(
    (name) => `core-${name}-${stamp}@example.com`,
  );
  let ownerId = "",
    memberId = "",
    guestId = "",
    outsiderId = "",
    wid = "",
    pid = "",
    tid = "",
    subid = "",
    csrf = "",
    memberCsrf = "",
    guestCsrf = "";
  const send = (
    agent: typeof owner,
    method: "post" | "patch" | "delete",
    path: string,
    token: string,
    body: object = {},
  ) =>
    agent[method](path)
      .set("Origin", origin)
      .set("X-CSRF-Token", token)
      .send(body);
  const base = () => `/api/workspaces/${wid}`;
  const project = () => `${base()}/projects/${pid}`;
  beforeAll(async () => {
    if (process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL)
      throw new Error("Use a dedicated test database");
    const accounts = [];
    for (const [i, agent] of [owner, member, guest, outsider].entries()) {
      const res = await send(agent, "post", "/api/auth/register", "", {
        name: `Core ${i}`,
        email: emails[i],
        password: "Long test password phrase",
      });
      expect(res.status).toBe(201);
      accounts.push(res.body);
    }
    [ownerId, memberId, guestId, outsiderId] = accounts.map((a) => a.user.id);
    [csrf, memberCsrf, guestCsrf] = accounts.map((a) => a.csrfToken);
  });
  afterAll(async () => {
    const memberships = await db.workspaceMember.findMany({
      where: { user: { email: { in: emails } }, role: "OWNER" },
    });
    await db.workspace.deleteMany({
      where: { id: { in: memberships.map((m) => m.workspaceId) } },
    });
    await db.user.deleteMany({ where: { email: { in: emails } } });
    await db.$disconnect();
  });
  it("creates workspaces, renames them and enforces tenant boundaries", async () => {
    const created = await send(owner, "post", "/api/workspaces", csrf, {
      name: "Core test studio",
    });
    expect(created.status).toBe(201);
    wid = created.body.id;
    expect(
      (await send(owner, "patch", base(), csrf, { name: "Renamed studio" }))
        .status,
    ).toBe(200);
    expect((await outsider.get(`${base()}/projects`)).status).toBe(404);
    expect(
      (await outsider.get(`/api/dashboard?workspaceId=${wid}`)).status,
    ).toBe(404);
    expect(
      (
        await send(owner, "post", `${base()}/members`, csrf, {
          email: emails[1],
          role: "MEMBER",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await send(owner, "post", `${base()}/members`, csrf, {
          email: emails[2],
          role: "GUEST",
        })
      ).status,
    ).toBe(200);
    expect(
      (await send(member, "patch", base(), memberCsrf, { name: "Not allowed" }))
        .status,
    ).toBe(403);
  });
  it("creates projects and multi-assignee tasks with membership validation", async () => {
    const created = await send(owner, "post", `${base()}/projects`, csrf, {
      name: "Ship the foundation",
    });
    expect(created.status).toBe(200);
    pid = created.body.id;
    expect(
      (
        await send(owner, "post", `${project()}/tasks`, csrf, {
          title: "Bad assignment",
          assigneeIds: [outsiderId],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await send(owner, "post", `${project()}/tasks`, csrf, {
          title: "Guest assignment",
          assigneeIds: [guestId],
        })
      ).status,
    ).toBe(400);
    const task = await send(owner, "post", `${project()}/tasks`, csrf, {
      title: "Build dashboard",
      assigneeIds: [ownerId, memberId],
      priority: "HIGH",
      labels: ["frontend"],
    });
    expect(task.status).toBe(200);
    tid = task.body.id;
    expect(task.body.assignees).toHaveLength(2);
    expect(JSON.stringify(task.body)).not.toContain("passwordHash");
  });
  it("persists status changes and supports search, filtering, sorting", async () => {
    expect(
      (
        await send(member, "patch", `${project()}/tasks/${tid}`, memberCsrf, {
          status: "IN_PROGRESS",
        })
      ).status,
    ).toBe(200);
    const list = await owner.get(
      `${project()}/tasks?status=IN_PROGRESS&priority=HIGH&assignee=${memberId}&q=dashboard&sort=due`,
    );
    expect(list.body.total).toBe(1);
    expect(list.body.items[0].status).toBe("IN_PROGRESS");
    expect((await owner.get(`${project()}/tasks?status=DONE`)).body.total).toBe(
      0,
    );
    expect((await owner.get(`${project()}/tasks?page=-1`)).status).toBe(400);
    expect((await send(member, "delete", project(), memberCsrf)).status).toBe(
      403,
    );
  });
  it("keeps guests read-only and protects project/task IDs", async () => {
    expect((await guest.get(`${project()}/tasks`)).status).toBe(200);
    expect(
      (
        await send(guest, "patch", `${project()}/tasks/${tid}`, guestCsrf, {
          status: "DONE",
        })
      ).status,
    ).toBe(403);
    expect((await outsider.get(`${project()}/tasks`)).status).toBe(404);
    const foreignWorkspace = (await outsider.get("/api/workspaces")).body[0].id;
    expect(
      (
        await owner.get(
          `/api/workspaces/${foreignWorkspace}/projects/${pid}/tasks`,
        )
      ).status,
    ).toBe(404);
  });
  it("supports subtasks, rejects cycles and cross-project parents", async () => {
    const sub = await send(owner, "post", `${project()}/tasks`, csrf, {
      title: "Review keyboard navigation",
      parentId: tid,
    });
    expect(sub.status).toBe(200);
    subid = sub.body.id;
    expect(
      (
        await send(owner, "patch", `${project()}/tasks/${tid}`, csrf, {
          parentId: tid,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await send(owner, "patch", `${project()}/tasks/${tid}`, csrf, {
          parentId: subid,
        })
      ).status,
    ).toBe(400);
    const p2 = await send(owner, "post", `${base()}/projects`, csrf, {
      name: "Other project",
    });
    expect(
      (
        await send(
          owner,
          "post",
          `${base()}/projects/${p2.body.id}/tasks`,
          csrf,
          { title: "Wrong parent", parentId: tid },
        )
      ).status,
    ).toBe(400);
  });
  it("persists comments and enforces edit ownership", async () => {
    const c = await send(
      owner,
      "post",
      `${project()}/tasks/${tid}/comments`,
      csrf,
      { body: "Ready for review" },
    );
    expect(c.status).toBe(200);
    expect(
      (
        await send(
          member,
          "patch",
          `${project()}/tasks/${tid}/comments/${c.body.id}`,
          memberCsrf,
          { body: "Unauthorized edit" },
        )
      ).status,
    ).toBe(403);
    const edited = await send(
      owner,
      "patch",
      `${project()}/tasks/${tid}/comments/${c.body.id}`,
      csrf,
      { body: "Review complete" },
    );
    expect(edited.body.body).toBe("Review complete");
    expect(
      (await guest.get(`${project()}/tasks/${tid}/comments`)).body[0].body,
    ).toBe("Review complete");
  });
  it("archives and restores projects without losing tasks", async () => {
    expect(
      (await send(owner, "patch", project(), csrf, { archived: true })).status,
    ).toBe(200);
    expect(
      (
        await send(member, "patch", `${project()}/tasks/${tid}`, memberCsrf, {
          status: "DONE",
        })
      ).status,
    ).toBe(400);
    expect((await owner.get(`${project()}/tasks`)).body.total).toBe(2);
    expect(
      (await send(owner, "patch", project(), csrf, { archived: false })).status,
    ).toBe(200);
  });
  it("protects ownership and clears assignments when removing a member", async () => {
    expect(
      (await send(owner, "delete", `${base()}/members/${ownerId}`, csrf))
        .status,
    ).toBe(400);
    expect(
      (
        await send(
          member,
          "patch",
          `${base()}/members/${memberId}`,
          memberCsrf,
          { role: "OWNER" },
        )
      ).status,
    ).toBe(403);
    expect(
      (await send(owner, "delete", `${base()}/members/${memberId}`, csrf))
        .status,
    ).toBe(200);
    expect((await member.get(`${project()}/tasks`)).status).toBe(404);
    const saved = await db.taskAssignee.count({
      where: { taskId: tid, userId: memberId },
    });
    expect(saved).toBe(0);
    expect(
      (await send(guest, "delete", `${base()}/members/${guestId}`, guestCsrf))
        .status,
    ).toBe(200);
  });
  it("deletes tasks and their dependent subtasks/comments atomically", async () => {
    expect(
      (await send(owner, "delete", `${project()}/tasks/${tid}`, csrf)).status,
    ).toBe(200);
    expect(await db.task.count({ where: { id: { in: [tid, subid] } } })).toBe(
      0,
    );
    expect(await db.comment.count({ where: { taskId: tid } })).toBe(0);
    expect((await send(owner, "delete", project(), csrf)).status).toBe(200);
  });
});
