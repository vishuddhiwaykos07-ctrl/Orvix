import { test, expect } from "@playwright/test";
import { db } from "../../apps/api/src/db.ts";
const emails = [0, 1].map((i) => `live-browser-${Date.now()}-${i}@example.com`);
test.afterAll(async () => {
  const members = await db.workspaceMember.findMany({
    where: { user: { email: { in: emails } }, role: "OWNER" },
  });
  await db.workspace.deleteMany({
    where: { id: { in: members.map((m) => m.workspaceId) } },
  });
  await db.user.deleteMany({ where: { email: { in: emails } } });
  await db.$disconnect();
});
test("two people accept invitations, chat live, upload and download private files", async ({
  browser,
}) => {
  test.setTimeout(60000);
  const contexts = await Promise.all([
    browser.newContext(),
    browser.newContext(),
  ]);
  const pages = await Promise.all(contexts.map((c) => c.newPage()));
  const tokens: string[] = [];
  for (const [i, context] of contexts.entries()) {
    const r = await context.request.post(
      "http://localhost:5173/api/auth/register",
      {
        headers: { Origin: "http://localhost:5173" },
        data: {
          name: `Live Person ${i}`,
          email: emails[i],
          password: "Long browser testing password",
        },
      },
    );
    expect(r.status()).toBe(201);
    tokens.push((await r.json()).csrfToken);
  }
  const post = async (path: string, body: object) => {
    const r = await contexts[0].request.post(
      "http://localhost:5173/api" + path,
      {
        headers: { Origin: "http://localhost:5173", "X-CSRF-Token": tokens[0] },
        data: body,
      },
    );
    expect(r.ok()).toBeTruthy();
    return r.json();
  };
  const w = await post("/workspaces", { name: "Live browser studio" });
  const p = await post(`/workspaces/${w.id}/projects`, {
    name: "Shared launch",
  });
  const t = await post(`/workspaces/${w.id}/projects/${p.id}/tasks`, {
    title: "Shared task",
  });
  await pages[0].goto("http://localhost:5173/team");
  await pages[0].getByLabel("Switch workspace").selectOption(w.id);
  await pages[0].goto("http://localhost:5173/team");
  await pages[0].getByLabel("Invitation email").fill(emails[1]);
  await pages[0]
    .getByRole("button", { name: "Send invitation", exact: true })
    .click();
  await expect(
    pages[0].getByText(`${emails[1]} · PENDING`, { exact: true }),
  ).toBeVisible();
  await pages[1].goto("http://localhost:5173/team");
  await pages[1].getByRole("button", { name: "Accept", exact: true }).click();
  await expect(
    pages[1].getByRole("heading", { name: "Live browser studio", exact: true }),
  ).toBeVisible();
  for (const page of pages)
    await page.goto(`http://localhost:5173/projects/${p.id}`);
  await expect(
    pages[1].getByText("Live · 2 online", { exact: true }),
  ).toBeVisible();
  await pages[0]
    .getByLabel("Message", { exact: true })
    .fill("Live message from owner");
  await expect(
    pages[1].getByText("Live Person 0 is typing…", { exact: true }),
  ).toBeVisible();
  await pages[0]
    .getByRole("button", { name: "Send message", exact: true })
    .click();
  await expect(
    pages[1].getByText("Live message from owner", { exact: true }),
  ).toBeVisible({ timeout: 8000 });
  await pages[1]
    .getByLabel("Message", { exact: true })
    .fill("Reply from teammate");
  await pages[1]
    .getByRole("button", { name: "Send message", exact: true })
    .click();
  await expect(
    pages[0].getByText("Reply from teammate", { exact: true }),
  ).toBeVisible({ timeout: 8000 });
  await contexts[1].setOffline(true);
  await pages[0]
    .getByLabel("Message", { exact: true })
    .fill("Saved while teammate was offline");
  await pages[0]
    .getByRole("button", { name: "Send message", exact: true })
    .click();
  await contexts[1].setOffline(false);
  await expect(
    pages[1].getByText("Saved while teammate was offline", { exact: true }),
  ).toHaveCount(1, { timeout: 10000 });
  await pages[1]
    .getByRole("button", { name: "Shared task", exact: true })
    .click();
  await pages[1].getByLabel("Upload attachment").setInputFiles({
    name: "review.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Private review"),
  });
  await expect(
    pages[1].getByRole("link", { name: "review.txt (1 KB)" }),
  ).toBeVisible();
  const download = pages[1].waitForEvent("download");
  await pages[1].getByRole("link", { name: "review.txt (1 KB)" }).click();
  expect((await download).suggestedFilename()).toBe("review.txt");
  await pages[0]
    .getByRole("button", { name: "Notifications", exact: true })
    .click();
  await expect(
    pages[0]
      .getByRole("region", { name: "Notification inbox" })
      .getByText("New discussion in Shared launch"),
  ).toBeVisible();
  const list = await contexts[1].request.get(
    `http://localhost:5173/api/workspaces/${w.id}/projects/${p.id}/tasks/${t.id}/attachments`,
  );
  expect((await list.json()).length).toBe(1);
  for (const context of contexts) await context.close();
});
