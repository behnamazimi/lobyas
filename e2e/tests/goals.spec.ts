import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures";
import { sql } from "../support/db";
import { gotoReady } from "../support/navigation";
import {
  givePro,
  setCollectionGoals,
  setGoalDatePlannedYesterday,
  storedGoals,
} from "../support/goals";
import { seedCollection } from "../support/seed";

async function gradeGood(page: Page, times: number) {
  for (let i = 0; i < times; i++) {
    await page.getByRole("button", { name: /^Recall the meaning/ }).click();
    await page.getByRole("button", { name: /^Good/ }).click();
  }
}

test.describe("Daily goals", () => {
  test(
    "a member sets goals and meeting one celebrates it",
    { tag: "@smoke" },
    async ({ page, user }) => {
      const { collectionId } = await seedCollection(user);
      await gotoReady(page, "/app");
      const nav = page.getByRole("navigation", { name: "Main" });
      await nav.getByRole("link", { name: "Goals" }).click();
      await expect(page).toHaveURL(/\/app\/goals/);

      await page
        .getByRole("group", { name: "Review pace" })
        .getByRole("button", { name: "Light" })
        .click();
      await page
        .getByRole("heading", { name: "Review" })
        .locator("..")
        .locator("..")
        .getByRole("button", { name: "Fewer terms to recall a day" })
        .click();
      await page.getByRole("button", { name: "Start these goals" }).click();
      await expect
        .poll(() => storedGoals(user.id, collectionId))
        .toEqual({ read: 20, review: 5, quiz: 10 });

      await gotoReady(page, `/app/review?collection=${collectionId}`);
      await gradeGood(page, 5);

      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("heading", { name: "Review goal met!" })).toBeVisible();
      await dialog.getByRole("button", { name: /^Start reading/ }).click();
      await expect(page).toHaveURL(/\/app\/read/);
    },
  );

  test("Finish for today closes the celebration and goes Home", async ({ page, user }) => {
    const { collectionId } = await seedCollection(user);
    await setCollectionGoals(user.id, collectionId, { read: null, review: 1, quiz: null });
    await gotoReady(page, `/app/review?collection=${collectionId}`);
    await gradeGood(page, 1);
    await page.getByRole("dialog").getByRole("button", { name: "Finish for today" }).click();
    await expect(page).toHaveURL(/\/app$/);
  });

  test("a quiz goal celebrates on the results, not mid-quiz", async ({ page, user }) => {
    const { collectionId } = await seedCollection(user);
    await setCollectionGoals(user.id, collectionId, { read: null, review: null, quiz: 1 });
    await gotoReady(page, `/app/quiz?collection=${collectionId}`);
    await page.getByRole("radio", { name: "5", exact: true }).click({ force: true });
    await page.getByRole("button", { name: "Start quiz" }).click();

    const choices = page.getByRole("radiogroup", { name: "Answer choices" });
    const results = page.getByRole("heading", { name: /\d+ of \d+ right/ });
    const celebration = page.getByRole("dialog").getByRole("heading", { name: /goals? met!$/ });
    // An answer is saved when the quiz moves on, so answer one and go to the next.
    await choices.locator("label").first().click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText(/^Question 2 of/)).toBeVisible();
    await expect
      .poll(async () => {
        const [row] = await sql<{ count: string }>(
          "select count(*) as count from public.review_state where user_id = $1 and quiz_test_count > 0",
          [user.id],
        );
        return Number(row!.count);
      })
      .toBeGreaterThan(0);
    // Give the claim, and a retry, time to land before checking nothing opened.
    await page.waitForTimeout(2000);
    await expect(celebration).toBeHidden();

    // A wrong answer queues a retry, so the quiz can run past five questions.
    for (let answered = 0; answered < 10; answered++) {
      await choices.locator("label").first().click();
      await page.getByRole("button", { name: "Check", exact: true }).click();
      await page.getByRole("button", { name: /^(Next|See results)$/ }).click();
      await expect(results.or(choices)).toBeVisible();
      if (await results.isVisible()) break;
    }
    await expect(results).toBeVisible();
    await expect(celebration).toBeVisible();
  });

  test("a read goal celebrates on the next card's front, not its back", async ({ page, user }) => {
    const { collectionId } = await seedCollection(user);
    await setCollectionGoals(user.id, collectionId, { read: 1, review: null, quiz: null });
    await gotoReady(page, `/app/read?collection=${collectionId}&view=cards`);
    const celebration = page.getByRole("dialog").getByRole("heading", { name: /goals? met!$/ });

    await page.getByRole("button", { name: /^Show definition/ }).click();
    await expect
      .poll(async () => {
        const [row] = await sql<{ count: string }>(
          "select count(*) as count from public.review_state where user_id = $1 and read_count > 0",
          [user.id],
        );
        return Number(row!.count);
      })
      .toBeGreaterThan(0);
    // Give the claim, and a retry, time to land before checking nothing opened.
    await page.waitForTimeout(2000);
    await expect(celebration).toBeHidden();

    await page.getByRole("button", { name: /^Next term/ }).click();
    await expect(celebration).toBeVisible();
  });

  test("the last goal of the day celebrates once", async ({ page, user }) => {
    const { collectionId } = await seedCollection(user);
    await setCollectionGoals(user.id, collectionId, { read: null, review: 1, quiz: null });

    await gotoReady(page, `/app/review?collection=${collectionId}`);
    await gradeGood(page, 1);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Today’s goals met!" })).toBeVisible();
    await dialog.getByRole("button", { name: "Review more terms" }).click();
    await expect(dialog).toBeHidden();

    const toast = page.getByText("Review goal met. Keep going as long as you like.");
    await expect(toast).toBeHidden();
    await gotoReady(page, `/app/review?collection=${collectionId}`);
    await expect(toast).toBeVisible();
    await gradeGood(page, 1);
    await expect
      .poll(async () => {
        const [row] = await sql<{ count: string }>(
          "select count(distinct term_id) as count from public.review_events where user_id = $1 and grade is not null",
          [user.id],
        );
        return Number(row!.count);
      })
      .toBe(2);
    // A claim runs after the grade is saved and may retry 2 s later, so give
    // a second dialog the time it would need to show up before checking.
    await page.waitForTimeout(3000);
    await expect(page.getByRole("dialog")).toBeHidden();
    const [row] = await sql<{ celebrated_tiers: string[] }>(
      "select celebrated_tiers from public.collection_goals where user_id = $1 and collection_id = $2",
      [user.id, collectionId],
    );
    expect(row?.celebrated_tiers).toEqual(["review"]);
  });
});

test.describe("Goals per collection", () => {
  test("study in another collection doesn't count, and the every-collection switch copies the goals", async ({
    page,
    user,
    baseURL,
  }) => {
    const first = await seedCollection(user);
    const second = await seedCollection(user);
    await setCollectionGoals(user.id, first.collectionId, { review: 1 });
    await page
      .context()
      .addCookies([{ name: "lb_lib_collection", value: first.collectionId, url: baseURL ?? "" }]);

    await gotoReady(page, `/app/review?collection=${second.collectionId}`);
    await gradeGood(page, 1);
    await expect
      .poll(async () => {
        const [row] = await sql<{ count: string }>(
          "select count(*) as count from public.review_state where user_id = $1 and review_recall_count > 0",
          [user.id],
        );
        return Number(row!.count);
      })
      .toBeGreaterThan(0);
    await page.waitForTimeout(2000);
    await expect(page.getByRole("dialog")).toBeHidden();

    // Opening a collection from a link makes it the current one.
    await page
      .context()
      .addCookies([{ name: "lb_lib_collection", value: first.collectionId, url: baseURL ?? "" }]);
    await gotoReady(page, `/app/goals`);
    await page
      .getByRole("switch", { name: "Use these goals in every collection" })
      .click({ force: true });
    await page.getByRole("button", { name: "Save goals" }).click();
    await expect
      .poll(() => storedGoals(user.id, second.collectionId))
      .toEqual({
        read: null,
        review: 1,
        quiz: null,
      });
  });
});

test.describe("Be ready by a date", () => {
  const dayFromNow = (days: number) =>
    new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  test("a Pro member picks a date and gets the goals for it", async ({ page, user }) => {
    await givePro(user.id);
    const { collectionId } = await seedCollection(user);
    await gotoReady(page, "/app/goals");

    // Tomorrow can't be made, so a realistic day is offered instead.
    await page.getByLabel("Ready by").fill(dayFromNow(2));
    await page.getByRole("button", { name: "See the pace" }).click();
    await expect(page.getByText(/That's too soon for this collection/)).toBeVisible();

    await page.getByLabel("Ready by").fill(dayFromNow(200));
    await page.getByRole("button", { name: "See the pace" }).click();
    await expect(page.getByText(/^Each day: 10 to read/)).toBeVisible();
    expect(await storedGoals(user.id, collectionId)).toBeNull();
    await page.getByRole("button", { name: "Use this pace" }).click();
    await expect
      .poll(() => storedGoals(user.id, collectionId))
      .toEqual({ read: 10, review: 10, quiz: 5 });
    await expect(page.getByRole("button", { name: "Change date" })).toBeVisible();

    // Goals set by hand end it.
    await page.getByRole("button", { name: "More terms to read a day" }).click();
    await expect(page.getByText(/turns off your date/)).toBeVisible();
    await page.getByRole("button", { name: "Save goals" }).click();
    await expect(page.getByLabel("Ready by")).toBeVisible();
  });

  test("the goals are worked out again on the first load of a day", async ({ page, user }) => {
    await givePro(user.id);
    const { collectionId } = await seedCollection(user);
    await setCollectionGoals(user.id, collectionId, { read: 80, review: 80, quiz: 40 });
    await setGoalDatePlannedYesterday(user.id, collectionId, 200);
    await gotoReady(page, "/app/goals");
    await expect
      .poll(() => storedGoals(user.id, collectionId))
      .toEqual({ read: 10, review: 10, quiz: 5 });
    await expect(page.getByText("0 of 5 today")).toBeVisible();
  });

  test("a Free member doesn't see it", async ({ page, user }) => {
    await seedCollection(user);
    await gotoReady(page, "/app/goals");
    await expect(page.getByRole("heading", { name: "Goals", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Be ready by a date" })).toHaveCount(0);
  });
});

test("the reminders card is only for the phone apps", async ({ page, user }) => {
  await seedCollection(user);
  await gotoReady(page, "/app/goals");
  await expect(page.getByRole("heading", { name: "Goals", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reminders" })).toHaveCount(0);
});
