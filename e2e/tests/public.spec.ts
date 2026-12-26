import { test, expect } from "../fixtures";
import { APP_URL } from "../support/env";
import { sql } from "../support/db";
import { gotoReady } from "../support/navigation";
import { createReferralCode } from "../support/users";

test.describe("Public pages", () => {
  // The auth pages are rendered per request, so a visitor only loads them by clicking.
  test("the landing page does not prefetch the auth pages", async ({ page }) => {
    const prefetched: string[] = [];
    page.on("request", (request) => {
      if (request.headers()["next-router-prefetch"]) {
        prefetched.push(new URL(request.url()).pathname);
      }
    });
    await gotoReady(page, "/");
    await expect.poll(() => prefetched).toContain("/features");
    await page.waitForLoadState("networkidle");

    expect(
      prefetched.filter((path) => ["/login", "/signup", "/request-access"].includes(path)),
    ).toEqual([]);
  });

  test("a public collection page shows its terms and a way to join", async ({ page }) => {
    await page.goto("/collections/standup");
    await expect(page.getByRole("heading", { name: "Standup", level: 1 })).toBeVisible();
    await expect(page.getByText("Blocker", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Add to my library|Sign up|Log in/ }).first(),
    ).toBeVisible();
  });

  test("the invite code in a signup link fills the form", async ({ page }) => {
    const code = await createReferralCode();
    await page.goto(`/signup?ref=${code}`);
    await expect(page.getByLabel("Invite code")).toHaveValue(code);
  });

  test("the sitemap lists the public collections", async ({ request }) => {
    const response = await request.get("/sitemap.xml");
    expect(response.ok()).toBe(true);
    expect(await response.text()).toContain("/collections/standup");
  });

  test("a cached public page still shows a signed-in member's account menu and theme", async ({
    page,
    context,
    user: _user,
  }) => {
    await context.addCookies([{ name: "theme", value: "dim", url: APP_URL }]);
    await page.goto("/about");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dim");
    await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
  });

  test("a member who opens the app from a cached page gets the app frame", async ({
    page,
    user: _user,
  }) => {
    await page.goto("/about");
    await page.getByRole("link", { name: "Study" }).click();

    await expect(page).toHaveURL(/\/app$/);
    await expect(page.locator("[data-chrome]")).toHaveAttribute("data-chrome", "study");
  });

  test("a signed-out visitor sees what each plan includes", async ({ page }) => {
    await page.goto("/pricing");

    await expect(page.getByRole("heading", { name: "Pro", exact: true })).toBeVisible();
    await expect(page.getByText(/Some AI every month: about \d+ short stories/)).toBeVisible();
    await expect(page.getByText(/Much more AI every month: about \d+ short stories/)).toBeVisible();
  });

  test("a visitor can log in to hear about Pro", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByText(/Planned price: €6.99 a month/)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Log in to hear when it's ready" }),
    ).toHaveAttribute("href", "/login?next=%2Fpricing");
  });

  test("a member asks to hear when Pro is ready", async ({ page, user }) => {
    await gotoReady(page, "/pricing");
    await page.getByRole("button", { name: "Tell me when it's ready" }).click();
    await expect(page.getByText("We'll email you once, when Pro is ready.")).toBeVisible();
    const [row] = await sql<{ asked: boolean }>(
      "select pro_interest_at is not null as asked from public.user_settings where user_id = $1",
      [user.id],
    );
    expect(row?.asked).toBe(true);
  });

  test("the phone apps show no price or way to ask for Pro", async ({ browser }) => {
    const context = await browser.newContext({
      baseURL: APP_URL,
      userAgent: "Mozilla/5.0 Chrome/140.0.0.0 LobyasApp/ios/1.2.0",
    });
    const page = await context.newPage();
    await page.goto("/pricing");
    await expect(page.getByText("Not on sale yet.")).toBeVisible();
    await expect(page.getByText(/Planned price/)).toBeHidden();
    await expect(page.getByRole("link", { name: "Log in to hear when it's ready" })).toBeHidden();
    await context.close();
  });

  test("a signed-in member adds a public collection to their library", async ({ page, user }) => {
    await gotoReady(page, "/collections/standup");
    await page
      .getByRole("button", { name: /Add to (my )?library/ })
      .first()
      .click();

    await expect
      .poll(async () => {
        const rows = await sql(
          `select 1 from public.user_active_collections uad join public.collections d on d.id = uad.collection_id
           where uad.user_id = $1 and d.slug = 'standup'`,
          [user.id],
        );
        return rows.length;
      })
      .toBe(1);
  });
});
