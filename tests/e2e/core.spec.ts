import { test, expect } from "@playwright/test";
import { db } from "../../apps/api/src/db.ts";
const email = `core-browser-${Date.now()}@example.com`;
test.afterAll(async () => {
  const user = await db.user.findUnique({ where: { email } });
  if (user) {
    const memberships = await db.workspaceMember.findMany({
      where: { userId: user.id },
    });
    await db.workspace.deleteMany({
      where: { id: { in: memberships.map((m) => m.workspaceId) } },
    });
    await db.user.delete({ where: { id: user.id } });
  }
  await db.$disconnect();
});
test("workspace, project, task, drag-and-drop, subtask and comment workflow", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page
    .getByRole("textbox", { name: "Full name", exact: true })
    .fill("Core Browser");
  await page
    .getByRole("textbox", { name: "Email address", exact: true })
    .fill(email);
  await page
    .getByRole("textbox", { name: "Password", exact: true })
    .fill("Long browser test password");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Welcome home, Core." }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Workspace & team", exact: true })
    .click();
  await page
    .getByRole("button", { name: "New workspace", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Workspace name")
    .fill("Launch studio");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Launch studio", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await page.getByRole("button", { name: "New project", exact: true }).click();
  await page.getByLabel("Project name").fill("Launch website");
  await page
    .getByLabel("Description", { exact: true })
    .fill("A clear home for our next release.");
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page
    .getByRole("link")
    .filter({ has: page.getByRole("heading", { name: "Launch website" }) })
    .click();
  await page.getByRole("button", { name: "New task", exact: true }).click();
  await page.getByLabel("Task title").fill("Ship launch page");
  await page.getByLabel("Priority", { exact: true }).selectOption("HIGH");
  await page.getByRole("checkbox", { name: "Core Browser" }).check();
  await page.getByLabel("Labels", { exact: true }).fill("frontend, launch");
  await page.getByRole("button", { name: "Save task", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Ship launch page", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Ship launch page", exact: true })
    .click();
  await page.getByLabel("Add a comment").fill("Ready for a design review.");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(
    page.getByText("Ready for a design review.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add subtask", exact: true }).click();
  await expect(page.getByLabel("Task title")).toHaveValue("");
  await expect(page.getByLabel("Priority", { exact: true })).toHaveValue(
    "MEDIUM",
  );
  await expect(
    page.getByRole("checkbox", { name: "Core Browser" }),
  ).not.toBeChecked();
  await page.getByLabel("Task title").fill("Review mobile layout");
  await page.getByRole("button", { name: "Save task", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Review mobile layout", exact: true }),
  ).toBeVisible();
  const handle = page.getByRole("button", {
    name: "Move Ship launch page",
    exact: true,
  });
  const target = page.getByRole("region", { name: "Done", exact: true });
  const start = await handle.boundingBox(),
    end = await target.boundingBox();
  if (!start || !end) throw new Error("Drag targets unavailable");
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + 15, start.y + 15);
  await page.mouse.move(end.x + end.width / 2, end.y + 100, { steps: 15 });
  await page.mouse.up();
  await expect(
    target.getByRole("button", { name: "Ship launch page", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Status for Ship launch page" }),
  ).toHaveValue("DONE");
  const row = page.getByRole("row").filter({
    has: page.getByRole("button", { name: "Ship launch page", exact: true }),
  });
  await expect(row).toContainText("high");
  await expect(row).toContainText("Core Browser");
  await page
    .getByRole("textbox", { name: "Search tasks" })
    .fill("Review mobile");
  await expect(
    page.getByRole("button", { name: "Ship launch page", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Review mobile layout", exact: true }),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Search tasks" }).fill("");
  await page.reload();
  await expect(
    page
      .getByRole("region", { name: "Done", exact: true })
      .getByRole("button", { name: "Ship launch page", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/phase2-board-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/phase2-board-mobile.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Ship launch page", exact: true })
    .click();
  await expect(
    page.getByText("Ready for a design review.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page
    .getByRole("button", { name: "Archive project", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "New task", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Restore project", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "New task", exact: true }),
  ).toBeVisible();
});
