import { test, expect } from "../fixtures";
import { creditsLeft, drainCredits } from "../support/credits";
import { gotoReady } from "../support/navigation";

test.describe("Settings", () => {
  test("someone who used up their AI can get more from Me", async ({ page, user }) => {
    await drainCredits(user.id);
    await gotoReady(page, "/app/me");
    await expect(page.getByText("Free plan")).toBeVisible();
    await page.getByRole("link", { name: "Details" }).click();

    await expect(page.getByText(/You've used your AI for now\. Renews \w+ 1\./)).toBeVisible();
    await page.getByRole("button", { name: "Get more for free" }).click();

    await expect.poll(() => creditsLeft(user.id)).toBe(30);
    await expect(page.getByText(/Enough for about 6 short stories/)).toBeVisible();
  });

  test("a member can sign out", async ({ page, user: _user }) => {
    await gotoReady(page, "/app/me");
    await page.getByRole("button", { name: "Log out" }).click();

    await expect(page).toHaveURL(/\/($|login)/);
    await page.goto("/app/library");
    await expect(page).toHaveURL(/\/login/);
  });
});
