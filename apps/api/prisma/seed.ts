import { db } from "../src/db.ts";
import argon2 from "argon2";
import { registerSchema } from "../../../packages/shared/src/index.ts";
try {
  const input = registerSchema.parse({
    name: "Alex Morgan",
    email: process.env.SEED_EMAIL,
    password: process.env.SEED_PASSWORD,
  });
  if (await db.user.findUnique({ where: { email: input.email } })) {
    console.log("Seed account already exists; unchanged.");
  } else {
    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
    });
    await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          bio: "Building thoughtful products, one idea at a time.",
          skills: ["Design", "Development"],
        },
      });
      const workspace = await tx.workspace.create({
        data: {
          name: "Studio workspace",
          members: { create: { userId: user.id, role: "OWNER" } },
        },
      });
      await tx.activityLog.create({
        data: {
          workspaceId: workspace.id,
          userId: user.id,
          action: "Created Studio workspace",
        },
      });
      const project = await tx.project.create({
        data: {
          workspaceId: workspace.id,
          ownerId: user.id,
          name: "Product launch",
          description: "A seeded workspace to explore planning and collaboration.",
          tasks: {
            create: [
              { title: "Shape the launch brief", status: "DONE", priority: "HIGH", assignees: { create: { userId: user.id } } },
              { title: "Prepare the first release", status: "IN_PROGRESS", priority: "MEDIUM", dueDate: new Date(Date.now() + 7 * 86400000), assignees: { create: { userId: user.id } } },
              { title: "Review launch metrics", status: "TODO", priority: "LOW", dueDate: new Date(Date.now() + 14 * 86400000) },
            ],
          },
          milestones: { create: [{ name: "Release candidate", dueDate: new Date(Date.now() + 10 * 86400000) }] },
        },
      });
      await tx.template.create({
        data: {
          workspaceId: workspace.id,
          name: "Launch checklist",
          description: "A small reusable release plan.",
          tasks: [{ title: "Write brief" }, { title: "Review metrics" }, { title: "Ship release" }],
        },
      });
      await tx.activityLog.create({ data: { workspaceId: workspace.id, userId: user.id, action: `Created ${project.name}` } });
    });
    console.log("Development account created.");
  }
} finally {
  await db.$disconnect();
}
