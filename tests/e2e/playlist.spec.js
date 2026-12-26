import { expect, linkHash, openAsGuest, test } from "./site.js";

test.use({ withMusic: true });

test("the playlist is cached, starts with caramelldansen and switches to let it snow for wrapped", async ({ page }) => {
  const audio = page.locator("#musicAudio");
  await page.goto("https://w2w.test/" + linkHash("vika@test.dev"));
  await expect(page.locator("#musicTrack")).toContainText("caramelldansen");
  await expect(page.locator("#musicQueue li")).toHaveCount(9);
  await expect.poll(() => page.evaluate(async () => {
    const cache = await caches.open("w2w-christmas-2026");
    return (await cache.keys()).length;
  }), { timeout: 25000 }).toBe(9);

  const downloads = [];
  page.on("request", r => { if (r.url().includes("/music/")) downloads.push(r.url()); });
  await page.reload();
  await expect(page.locator("#musicTrack")).toContainText("caramelldansen");
  await expect.poll(() => audio.evaluate(a => a.src)).toMatch(/^blob:/);
  await page.locator("#wrappedStart").click();
  await expect(page.locator("#musicTrack")).toContainText("let it snow");
  await expect.poll(() => audio.evaluate(a => a.currentTime)).toBeGreaterThan(0);
  await page.locator("#wrappedDialog [data-music]").click();
  await expect(page.locator("#musicDialog")).toBeVisible();
  await page.locator("#musicNext").click();
  await expect(page.locator("#musicTrack")).toContainText("jingle bell rock");
  await page.locator("#musicPrevious").click();
  await expect(page.locator("#musicTrack")).toContainText("let it snow");
  await page.locator("#musicMute").click();
  await expect(audio).toHaveJSProperty("muted", true);
  await page.locator("#musicPlay").click();
  await expect(audio).toHaveJSProperty("paused", true);
  await page.locator("#musicPlay").click();
  await expect(audio).toHaveJSProperty("paused", false);
  await page.locator("#musicStop").click();
  await expect(audio).toHaveJSProperty("currentTime", 0);
  await expect(audio).toHaveJSProperty("paused", true);
  await page.locator("#musicQueue button").last().click();
  await audio.dispatchEvent("ended");
  await expect(page.locator("#musicTrack")).toContainText("caramelldansen");
  await expect(audio).toHaveJSProperty("muted", true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#wrappedDialog")).toBeVisible();
  expect(downloads).toEqual([]);
});

test("a blocked autoplay offers a single click to start the first song", async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      HTMLMediaElement.prototype.play = play;
      return Promise.reject(new DOMException("autoplay blocked", "NotAllowedError"));
    };
  });
  await openAsGuest(page);
  await page.locator("#musicStart").click();
  await expect(page.locator("#musicStart")).toBeHidden();
  await expect.poll(() => page.locator("audio").evaluate(a => a.currentTime)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "christmas playlist" }).click();
  await expect(page.locator("#musicTrack")).toContainText("caramelldansen");
});
