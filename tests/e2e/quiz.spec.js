import { FIXTURES, db, expect, goTo, openAsGuest, signIn, test } from "./site.js";

const start = page => page.locator("#quizStart");
const game = page => page.locator("#quizDialog");
const heading = page => game(page).getByRole("heading");
const choose = (page, n) => game(page).getByRole("button", { name: String(n), exact: true }).click();

test("guests cannot start the rating game", async ({ page }) => {
  await openAsGuest(page);
  await goTo(page, "watched");
  await expect(start(page)).toBeHidden();
  await start(page).evaluate(button => button.click());
  await expect(game(page)).toBeHidden();
});

test("both players get the same daily titles and guess the other person's ratings", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date("2026-12-26T14:00:00Z"));
  const daily = [];
  for (const player of ["vlad", "vika"]) {
    const partner = player === "vlad" ? "vika" : "vlad";
    if (player === "vika") {
      await page.evaluate(() => localStorage.clear());
      await page.goto("about:blank");
    }
    await signIn(page, player);
    await goTo(page, "watched");
    const before = await db(page, "cards");
    await expect(start(page)).toHaveText(new RegExp(`guess ${partner}'s rating`));
    await start(page).click();
    const titles = [];
    for (let i = 0; i < 5; i++) {
      await expect(page.locator("#quizRound")).toHaveText(`daily game · ${i + 1} / 5`);
      const title = await heading(page).textContent();
      titles.push(title);
      const row = FIXTURES.cards.find(c => c.title === title);
      expect(row.state).toBe("watched");
      const rating = row[`${partner}_score`];
      await choose(page, rating - i % 3);
      await expect(game(page).locator(".quiz-comparison strong").last()).toHaveText(`${rating} ♥`);
      await expect(game(page).locator(".quiz-verdict")).toHaveText(["spot on! +2", "so close! +1", "off by 2"][i % 3]);
      await game(page).getByRole("button", { name: i === 4 ? "see results" : "next title" }).click();
    }
    expect(new Set(titles).size).toBe(5);
    daily.push(titles);
    await expect(heading(page)).toHaveText("6 / 10");
    await expect(game(page).locator(".quiz-recap li")).toHaveCount(5);
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.__result = text; } } });
    });
    await game(page).getByText("copy result").click();
    expect(await page.evaluate(() => window.__result)).toBe(
      `w2w · daily game · 12/26/2026\nguessing ${partner}'s ratings · 6 / 10\n♥ ♡ · ♥ ♡`);
    await game(page).getByText("bonus round").click();
    expect(titles).not.toContain(await heading(page).textContent());
    await page.keyboard.press("Escape");
    await expect(start(page)).toBeFocused();
    expect(await db(page, "cards")).toEqual(before);
  }
  expect(daily[0]).toEqual(daily[1]);
  await start(page).click();
  await expect(heading(page)).toHaveText(daily[0][0]);
  await page.keyboard.press("Escape");
  await page.clock.setFixedTime(new Date("2026-12-27T14:00:00Z"));
  await start(page).click();
  await expect(heading(page)).not.toHaveText(daily[0][0]);
});

test("a short round fits a phone and only uses titles we both rated", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await signIn(page);
  await goTo(page, "watched");
  await page.evaluate(() => {
    for (const row of window.__fake.db.cards) {
      window.__fake.update("cards", row.id, { vika_score: 0 });
    }
  });
  await expect(start(page)).toBeHidden();
  const title = "a".repeat(90);
  await page.evaluate(title => window.__fake.update("cards", 1, { title, vika_score: 10 }), title);
  await start(page).click();
  await expect(heading(page)).toHaveText(title);
  expect(await game(page).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await choose(page, 10);
  await game(page).getByText("see results").click();
  await expect(heading(page)).toHaveText("2 / 2");
  expect(await game(page).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await game(page).getByText("play again").click();
  await expect(heading(page)).toHaveText(title);
});
