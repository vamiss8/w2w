import { card, expect, goTo, openMenu, signIn, test } from "./site.js";

test("copy link makes a stable address that follows the card to watched", async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.__copiedLink = text; } } });
  });
  await openMenu(page, 3, "copy-link");
  await expect(page.locator("#toasts .toast")).toHaveText("link copied");
  const url = await page.evaluate(() => window.__copiedLink);
  expect(url).toBe("http://w2w.test/#/card/3");

  await page.evaluate(() => window.__fake.update("cards", 3, { state: "watched", end_date: "2026-10-31" }));
  await expect(page.locator(".cards.watched > li[data-id='3']")).toHaveCount(1);
  await page.goto(url);
  await expect(page.locator("#view-watched")).toBeVisible();
  await expect(card(page, 3)).toHaveClass(/is-linked/);
  await expect(card(page, 3)).toBeInViewport();
});

test("a card link opens directly past a saved filter and leaves that filter selected", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("wStatus", "w-status-11"));
  await page.goto("/#/card/6");
  await expect(page.locator("#view-watched")).toBeVisible();
  await expect(card(page, 6)).toBeVisible();
  await expect(card(page, 6)).toBeFocused();
  await expect(page.locator("#w-status-11")).toBeChecked();

  await goTo(page, "watched");
  await expect(card(page, 6)).toBeHidden();
  await expect(page.locator("#w-status-11")).toBeChecked();
});
