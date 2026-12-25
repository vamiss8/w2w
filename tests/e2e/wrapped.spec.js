import { expect, goTo, openAsGuest, requests, signIn, test } from "./site.js";

const stage = page => page.locator("#wrappedStage .wrap-scene:not([inert])");
const advance = page => page.keyboard.press("ArrowRight");

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-25T00:01:00+03:00"));
});

test("only members get the invitation, with a replay after dismissing it", async ({ page }) => {
  await openAsGuest(page);
  await expect(page.locator("#wrappedInvite")).toBeHidden();
  await goTo(page, "stats");
  await expect(page.locator("#wrappedReplay")).toBeHidden();

  await page.goto("about:blank");
  await signIn(page, "vika");
  await expect(page.locator("#wrappedInvite .wrap-label")).toHaveText("w2w wrapped · 2026");
  await page.locator("#wrappedDismiss").click();
  await page.reload();
  await expect(page.locator("#wrappedReplay")).toBeVisible();
  await expect(page.locator("#wrappedInvite")).toBeHidden();
  await page.locator("#wrappedReplay").click();
  await expect(stage(page)).toContainText("merry christmas,");
  await page.keyboard.press("Escape");
  await expect(page.locator("#wrappedDialog")).toBeHidden();
  await goTo(page, "to-watch");
  await page.reload();
  await expect(page.locator("#wrappedInvite")).toBeHidden();
  await page.locator("#wrappedStart").click();
  await expect(stage(page)).toContainText("merry christmas,");
  await page.keyboard.press("Escape");
  await page.locator("#userToggle").click();
  await page.locator("#authSignOut").click();
  await expect(page.locator("#wrappedReplay")).toBeHidden();
  await page.goto("about:blank");
  await signIn(page, "vlad");
  await expect(page.locator("#wrappedInvite")).toBeVisible();
});

test("the Christmas story counts finishes by day and keeps long rankings aligned", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => {
    const { cards } = window.__fake.db;
    cards.find(c => c.title === "Knives Out").title = "a very long title that needs multiple lines on a phone";
    cards.find(c => c.id === 9).imdb_id = "tt1130884";
    cards.find(c => c.id === 6).imdb_id = "tt3895150";
    Object.assign(cards.find(c => c.id === 3), { state: "watched", end_date: "2026-12-31" });
  });
  await signIn(page, "vika");
  await page.locator("#wrappedOpen").click();
  await expect(page.locator("#wrappedPause")).toHaveAccessibleName("play");
  const story = stage(page);
  await expect(story.locator(".wrap-label")).toHaveText("vika & vlad ✦ christmas 2026");
  await expect(story.locator(".wrap-label")).toHaveCSS("text-transform", "lowercase");
  await expect(story).toContainText("i made us our very own w2w wrapped.");
  await expect(story).toContainText("you didn’t get a youtube wrapped");
  await advance(page);
  await expect(story.locator(".wrap-number")).toHaveText("14");
  await expect(story.locator(".wrap-hearts span")).toHaveCount(14);
  await expect(story).toContainText("1 year and 2 months");
  await expect(story).toContainText("christmas falls on our little anniversary");
  await expect(story).toContainText("because of you, vikunya.");
  await advance(page);
  await expect(story.locator(".wrap-number")).toHaveText("10");
  await expect(story).toContainText("9 different days");
  await advance(page);
  await expect(story.locator(".wrap-ticket strong")).toHaveText(["Amélie", "Little Women"]);
  await advance(page);
  await expect(story.locator(".wrap-bars > div")).toHaveCount(12);
  await expect(story.locator(".peak")).toHaveCount(2);
  await advance(page);
  await expect(story.locator(".wrap-firsts strong")).toHaveText(["3", "2", "4", "1"]);
  await advance(page);
  await expect(story).toContainText("1 day when we finished at least two titles");
  await expect(story.locator(".wrap-feature strong")).toHaveText("2 titles");
  await expect(story).toContainText("sep 23");
  await advance(page);
  await expect(story.locator(".wrap-score strong")).toHaveText(["8.1", "7.5"]);
  await expect(story.locator(".wrap-score .wrap-label")).toHaveText(["vika", "vlad"]);
  await advance(page);
  await expect(story).toContainText("70%");
  await advance(page);
  await expect(story.locator(".wrap-ranking strong")).toHaveText(["Ratatouille", "Howl's Moving Castle", /a very long title/]);
  const third = story.locator(".wrap-ranking li").last();
  await expect(third.locator("i")).toHaveText("03");
  await expect(third.locator("span")).toHaveText("8.0");
  for (const cell of await third.locator("i,span").all()) {
    expect(await cell.evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getClientRects().length;
    })).toBe(1);
  }
  await advance(page);
  await expect(story.locator(".wrap-caption strong")).toHaveText(["Amélie", "Dark"]);
  await advance(page);
  await expect(story.locator(".wrap-sign")).toHaveText("i love you, vika. ♥ vlad");
  await expect(story.locator("img")).toHaveJSProperty("naturalWidth", 1200);
  await page.getByRole("button", { name: "replay wrapped" }).click();
  await expect(story).toContainText("merry christmas");
  await page.getByRole("button", { name: "close wrapped" }).click();
  await expect(page.locator("#wrappedStage")).toBeEmpty();
  await page.reload();
  await expect(page.locator("#userToggle")).toHaveText("vika");
  await expect(page.locator("#wrappedInvite")).toBeHidden();
  expect((await requests(page)).filter(r => r.method !== "GET" && !r.table.startsWith("rpc/"))).toEqual([]);
});

test("slides move in both directions even with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, "vika");
  await page.locator("#wrappedOpen").click();
  // Inspect the middle of the transition before the outgoing slide is removed.
  const halfway = () => page.evaluate(() => {
    const scene = document.querySelector("#wrappedStage .wrap-scene:not([inert])");
    const animation = scene.getAnimations()[0];
    animation.pause();
    animation.currentTime = animation.effect.getTiming().duration / 2;
    return scene.getBoundingClientRect().left - scene.parentNode.getBoundingClientRect().left;
  });
  await advance(page);
  expect(await halfway()).toBeGreaterThan(50);
  await page.keyboard.press("ArrowLeft");
  expect(await halfway()).toBeLessThan(-50);
  await advance(page);
  await expect(page.locator(".wrap-outgoing")).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".wrap-outgoing")).toHaveCount(0);
  await expect(stage(page)).toHaveCSS("opacity", "1");
  await expect(stage(page)).toHaveCSS("transform", "none");
});

test("the story advances, pauses and goes back without changing the saved year", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-02T18:00:00+03:00") });
  await signIn(page, "vlad");
  await page.locator("#wrappedOpen").click();
  await page.clock.fastForward(10000);
  await expect(stage(page)).toContainText("months together");
  await page.keyboard.press("Space");
  await page.clock.fastForward(12000);
  await expect(stage(page).locator(".wrap-number")).toHaveText("14");
  await page.keyboard.press("ArrowLeft");
  await expect(stage(page)).toContainText("christmas 2026");
  await page.locator("#wrappedPause").click();
  await page.clock.fastForward(10000);
  await expect(stage(page)).toContainText("months together");
  await page.clock.fastForward(10000);
  await expect(stage(page)).toContainText("stories finished");
});
