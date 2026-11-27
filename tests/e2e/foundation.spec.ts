import { test, expect } from "@playwright/test";
import { db } from "../../apps/api/src/db.ts";
const email = `browser-${Date.now()}@example.com`;
const password = "Browser test long passphrase";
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
test("registration, profile persistence, themes, navigation, and login/logout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page
    .getByRole("textbox", { name: "Full name", exact: true })
    .fill("Browser Tester");
  await page
    .getByRole("textbox", { name: "Email address", exact: true })
    .fill(email);
  await page
    .getByRole("textbox", { name: "Password", exact: true })
    .fill(password);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Welcome home, Browser." }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/dashboard-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("link", { name: "Complete your profile", exact: true })
    .click();
  await page.getByLabel("About you").fill("Building a better workspace.");
  await page.getByLabel("Skills", { exact: false }).fill("TypeScript, Design");
  await page.getByLabel("Appearance").selectOption("dark");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Profile saved successfully.",
  );
  await page.reload();
  await expect(page.getByLabel("About you")).toHaveValue(
    "Building a better workspace.",
  );
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("button", { name: "Workspace overview", exact: true })
    .click();
  await expect(page.getByText("2 of 2 complete")).toBeVisible();
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Open navigation" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Profile & settings" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Profile & settings." }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/profile-mobile-dark.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Email address", exact: true })
    .fill(email);
  await page
    .getByRole("textbox", { name: "Password", exact: true })
    .fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome home, Browser." }),
  ).toBeVisible();
});
