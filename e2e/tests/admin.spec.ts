import { test, expect } from "../fixtures";
import { sql } from "../support/db";
import { APP_URL } from "../support/env";
import { stub } from "../support/stub-client";
import { gotoReady } from "../support/navigation";
import { creditsLeft } from "../support/credits";
import { createUser, signInContext } from "../support/users";

test.describe("Admin area", () => {
  test("a member does not see the admin area", async ({ page, user: _user }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "We can’t find that page" })).toBeVisible();
  });

  test.describe("as an admin", () => {
    test.use({ storageState: "e2e/.auth/admin.json" });

    test("approving a waitlist request sends an invite", async ({ page, browser }) => {
      const email = `waitlist-${crypto.randomUUID()}@lobyas.test`;
      // A new context inherits this describe's admin session, so start the visitor signed out.
      const visitor = await browser.newContext({
        baseURL: APP_URL,
        storageState: { cookies: [], origins: [] },
      });
      const form = await visitor.newPage();
      await gotoReady(form, "/request-access");
      await form.getByLabel("Email").fill(email);
      await form.getByRole("button", { name: /request/i }).click();
      await expect
        .poll(
          async () =>
            (await sql("select 1 from public.waitlist_requests where email = $1", [email])).length,
        )
        .toBe(1);
      await visitor.close();

      await gotoReady(page, `/admin/people?q=${encodeURIComponent(email)}`);
      await page.getByRole("searchbox", { name: "Search by email" }).fill(email);
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await page
        .getByRole("row", { name: new RegExp(email) })
        .getByRole("checkbox")
        .check();
      await page.getByRole("button", { name: /Approve selected/ }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Approve and email" })
        .click();

      await expect
        .poll(async () => (await stub.outbox()).some((mail) => mail.to.includes(email)))
        .toBe(true);
    });

    test("giving Pro reaches the member's settings, and ending it does too", async ({
      page,
      browser,
    }) => {
      const member = await createUser();
      const before = await creditsLeft(member.id);

      await gotoReady(page, `/admin/people/${member.id}`);
      await page.getByLabel("Ends on (optional)").fill("2099-06-30");
      await page.getByRole("button", { name: "Give Pro" }).click();
      await expect(page.getByText(/until 2099-06-30/)).toBeVisible();
      expect(await creditsLeft(member.id)).toBeGreaterThan(before);

      const memberContext = await browser.newContext({
        baseURL: APP_URL,
        storageState: { cookies: [], origins: [] },
      });
      await signInContext(memberContext, member);
      const settings = await memberContext.newPage();
      await gotoReady(settings, "/app/settings");
      await expect(settings.getByText(/until June 30, 2099 \(UTC\)/)).toBeVisible();

      await page.getByRole("button", { name: "End Pro" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "End Pro" }).click();
      await expect(page.getByRole("button", { name: "Give Pro" })).toBeVisible();
      await settings.reload();
      await expect(settings.getByRole("heading", { name: "Free plan" })).toBeVisible();
      await memberContext.close();
    });
  });
});
