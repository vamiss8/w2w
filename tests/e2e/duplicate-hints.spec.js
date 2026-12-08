import { card, expect, signIn, test } from "./site.js";

test("adding warns about a matching title or IMDb link and permits a separate season", async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => window.__fake.update("cards", 5, { imdb_id: "tt0098936" }));
  await expect(card(page, 5).locator(".imdb-link")).toHaveAttribute("href", /tt0098936/);
  await page.locator("[data-add]").click();

  const hint = page.locator("#cardDuplicate");
  await page.locator("#cardTitle").fill("TWIN PEAKS");
  await expect(hint).toContainText("already in the list: Twin Peaks");
  await page.locator("#cardTitle").fill("Twin Peaks season 2");
  await expect(hint).toBeHidden();
  await page.locator("#cardImdb").fill("https://www.imdb.com/title/tt0098936/");
  await expect(hint).toBeVisible();

  await page.locator("#cardSave").click();
  await expect(page.locator(".cards > li .filmTitle", { hasText: "Twin Peaks season 2" })).toBeVisible();
});
