import { card, db, expect, goTo, openMenu, requests, signIn, test } from "./site.js";

const savedCard = async (page, id) => (await db(page, "cards")).find(row => row.id === id);

test("start puts today's local date on the card and finishing preserves it", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-30T00:01:00+03:00"));
  await signIn(page);
  await openMenu(page, 3, "start");
  await expect(page.locator(".cards.unwatched > li").first()).toHaveAttribute("data-id", "3");
  await expect(card(page, 3).locator(".watch-date")).toHaveText("started on 10/30/2026");
  await expect(card(page, 3).locator(".progress-now")).toHaveText("ep1");
  expect(await savedCard(page, 3)).toMatchObject({ state: "started", start_date: "2026-10-30", end_date: null });

  await page.clock.setFixedTime(new Date("2026-10-31T00:01:00+03:00"));
  await openMenu(page, 3, "mark-watched");
  await expect(page.locator("#confirmDesc")).toContainText("as watched on 10/31/2026");
  await page.locator("#confirmCancel").click();
  await expect(card(page, 3)).toHaveAttribute("data-state", "started");

  await openMenu(page, 3, "mark-watched");
  await page.locator("#confirmOk").click();
  await goTo(page, "watched");
  await expect(page.locator(".cards.watched > li").first()).toHaveAttribute("data-id", "3");
  await expect(card(page, 3).locator(".watch-date")).toHaveText("watched from 10/30/2026 to 10/31/2026");
  expect(await savedCard(page, 3)).toMatchObject({ state: "watched", start_date: "2026-10-30", end_date: "2026-10-31" });
  await expect.poll(async () => (await requests(page)).filter(r => r.body?.action === "set_state").map(r => r.body.details.to)).toEqual(["started", "watched"]);
});

test("a planned film can be marked watched directly with just an end date", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-31T00:01:00+03:00"));
  await signIn(page);
  await openMenu(page, 7, "mark-watched");
  await page.locator("#confirmOk").click();
  await goTo(page, "watched");
  await expect(page.locator(".cards.watched > li").first()).toHaveAttribute("data-id", "7");
  await expect(card(page, 7).locator(".watch-date")).toHaveText("watched on 10/31/2026");
  expect(await savedCard(page, 7)).toMatchObject({ state: "watched", start_date: null, end_date: "2026-10-31" });
});

test("a failed start leaves the card where it was and allows another attempt", async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => window.__fake.failNext("PATCH", "cards"));
  await openMenu(page, 3, "start");
  await expect(page.locator("#toasts .toast")).toContainText("could not start");
  await expect(card(page, 3)).toHaveAttribute("data-state", "planned");
  expect((await requests(page)).filter(r => r.body?.action === "set_state")).toEqual([]);
  await openMenu(page, 3, "start");
  await expect(card(page, 3)).toHaveAttribute("data-state", "started");
});
