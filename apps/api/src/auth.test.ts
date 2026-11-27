import { afterAll, beforeAll, describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "./app.ts";
import { db } from "./db.ts";
const integration = process.env.TEST_DATABASE_URL ? describe : describe.skip;
integration("PostgreSQL authentication and authorization", () => {
  const email = `test-${Date.now()}@example.com`,
    otherEmail = `other-${Date.now()}@example.com`;
  const origin = "http://localhost:5173";
  const agent = request.agent(app);
  let csrf = "",
    userId = "";
  beforeAll(() => {
    if (process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL)
      throw new Error(
        "Set DATABASE_URL and TEST_DATABASE_URL to the same dedicated test database",
      );
  });
  afterAll(async () => {
    const memberships = await db.workspaceMember.findMany({
      where: { user: { email: { in: [email, otherEmail] } } },
    });
    await db.workspace.deleteMany({
      where: { id: { in: memberships.map((m) => m.workspaceId) } },
    });
    await db.user.deleteMany({ where: { email: { in: [email, otherEmail] } } });
    await db.$disconnect();
  });
  it("rejects unauthenticated access and cross-origin registration", async () => {
    expect((await agent.get("/api/dashboard")).status).toBe(401);
    expect(
      (
        await agent
          .post("/api/auth/register")
          .set("Origin", "https://evil.example")
          .send({})
      ).status,
    ).toBe(403);
  });
  it("registers, hashes passwords, and sets a session cookie", async () => {
    const res = await agent
      .post("/api/auth/register")
      .set("Origin", origin)
      .send({
        name: "Test Person",
        email,
        password: "correct horse battery staple",
      });
    expect(res.status).toBe(201);
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.headers["set-cookie"][0]).toContain("HttpOnly");
    expect(res.headers["set-cookie"][0]).toContain("SameSite=Lax");
    csrf = res.body.csrfToken;
    userId = res.body.user.id;
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: userId } })).passwordHash,
    ).toMatch(/^\$argon2id\$/);
  });
  it("retains sessions and validates profile mutations", async () => {
    expect((await agent.get("/api/auth/me")).body.user.email).toBe(email);
    const input = {
      name: "Updated Name",
      bio: "Hello",
      skills: ["TypeScript"],
      avatarUrl: "",
      theme: "dark",
    };
    expect(
      (await agent.patch("/api/users/me").set("Origin", origin).send(input))
        .status,
    ).toBe(403);
    expect(
      (
        await agent
          .patch("/api/users/me")
          .set("Origin", origin)
          .set("X-CSRF-Token", csrf)
          .send({ ...input, theme: "invalid" })
      ).status,
    ).toBe(400);
    expect(
      (
        await agent
          .patch("/api/users/me")
          .set("Origin", origin)
          .set("X-CSRF-Token", csrf)
          .send(input)
      ).status,
    ).toBe(200);
    expect((await agent.get("/api/auth/me")).body.user.name).toBe(
      "Updated Name",
    );
  });
  it("isolates workspace activity between accounts", async () => {
    const second = request.agent(app);
    const res = await second
      .post("/api/auth/register")
      .set("Origin", origin)
      .send({
        name: "Other Person",
        email: otherEmail,
        password: "another long password",
      });
    expect(res.status).toBe(201);
    const workspace = await db.workspaceMember.findFirstOrThrow({
      where: { userId: res.body.user.id },
    });
    await db.activityLog.create({
      data: {
        userId: res.body.user.id,
        workspaceId: workspace.workspaceId,
        action: "PRIVATE_OTHER_ACTIVITY",
      },
    });
    const dashboard = await agent.get("/api/dashboard");
    expect(dashboard.status).toBe(200);
    expect(JSON.stringify(dashboard.body)).not.toContain(
      "PRIVATE_OTHER_ACTIVITY",
    );
    expect(dashboard.body.stats[1].value).toBe(1);
  });
  it("invalidates logout sessions and handles incorrect login", async () => {
    expect(
      (
        await agent
          .post("/api/auth/logout")
          .set("Origin", origin)
          .set("X-CSRF-Token", csrf)
      ).status,
    ).toBe(204);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
    expect(
      (
        await agent
          .post("/api/auth/login")
          .set("Origin", origin)
          .send({ email, password: "wrong" })
      ).status,
    ).toBe(401);
    expect(
      (
        await agent
          .post("/api/auth/login")
          .set("Origin", origin)
          .send({ email, password: "correct horse battery staple" })
      ).status,
    ).toBe(200);
  });
  it("rejects expired sessions", async () => {
    await db.session.updateMany({
      where: { userId },
      data: { expiresAt: new Date(0) },
    });
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });
});
