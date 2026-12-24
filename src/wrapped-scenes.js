import { YEAR } from "./wrapped-year.js";
import { parseISODate } from "./dates.js";

const MONTHS = "january february march april may june july august september october november december".split(" ");
const DAYS = "sunday monday tuesday wednesday thursday friday saturday".split(" ");
const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const count = (n, word) => n + " " + word + (n === 1 ? "" : "s");

function el(tag, name, ...children) {
  const node = document.createElement(tag);
  node.className = name;
  node.append(...children);
  return node;
}

const label = text => el("p", "wrap-label", text);
const heading = (...text) => el("h2", "wrap-head", ...text);
const note = text => el("p", "wrap-note", text);
const accent = text => el("em", "", text);
const scene = (name, ...parts) => el("section", "wrap-scene " + name, ...parts);

function figure(n, unit = "") {
  const number = el("span", "wrap-number", n);
  number.dataset.total = n;
  const box = el("div", "wrap-figure", number, unit);
  box.setAttribute("aria-label", n + unit);
  number.setAttribute("aria-hidden", "true");
  return box;
}

function ticket(title, row) {
  const date = dateLabel.format(parseISODate(row.end_date || row.start_date)).toLowerCase();
  return el("div", "wrap-ticket",
    el("div", "", label(title), el("strong", "", row.title)),
    el("div", "wrap-stub", date, el("span", "", "admit two")));
}

function chart(values) {
  const max = Math.max(...values);
  const bars = el("div", "wrap-bars");
  values.forEach((value, i) => {
    const bar = el("div", value === max ? "peak" : "",
      el("span", "", value || ""), el("i", ""), MONTHS[i][0]);
    bar.setAttribute("aria-label", MONTHS[i] + " · " + value);
    bar.style.setProperty("--height", (100 * value / max) + "%");
    bar.style.setProperty("--order", i);
    bars.append(bar);
  });
  return bars;
}

function scoreboard(name, stats) {
  return el("div", "wrap-score " + name, label(name), el("strong", "", stats.average),
    el("span", "", count(stats.count, "rating")), el("span", "", stats.tens + " × 10/10"));
}

function ranking(rows) {
  return el("ol", "wrap-ranking", ...rows.map((row, i) =>
    el("li", "", el("i", "", "0" + (i + 1)), el("strong", "", row.title),
      el("span", "", ((row.vika_score + row.vlad_score) / 2).toFixed(1)))));
}

function monthScene({ months, weekdays }) {
  const most = Math.max(...months);
  const peak = months.indexOf(most);
  const day = DAYS[weekdays.indexOf(Math.max(...weekdays))];
  return scene("calendar", label("the rhythm of our year"),
    heading("remember ", accent(MONTHS[peak] + "?")),
    note("we finished " + count(most, "title") + " that month."),
    chart(months), note(day + " was " + (weekdays.filter(n => n === Math.max(...weekdays)).length > 1
      ? "one of our busiest days." : "our busiest day of the week.")));
}

function firstTimes([both, vika, vlad, again]) {
  const row = (n, text) => el("div", "", el("strong", "", n), text);
  return scene("discoveries", label("first times & old favourites"),
    heading("through ", accent("your eyes.")),
    el("div", "wrap-firsts", row(both, "new to both of us"), row(vika, "new to vika"),
      row(vlad, "new to vlad"), row(again, "rewatches for both")),
    note("i love getting to see a story i know through your eyes."));
}

function postcard({ row, art }) {
  const date = dateLabel.format(parseISODate(row.end_date || row.start_date)).toLowerCase();
  return el("div", "wrap-postcard", el("div", "wrap-still-frame " + art),
    el("div", "wrap-caption", el("strong", "", row.title), label(date)));
}

function anniversary() {
  const hearts = el("div", "wrap-hearts");
  hearts.setAttribute("aria-hidden", "true");
  for (let month = 0; month < 14; month++) {
    const heart = el("span", "", "♥");
    heart.style.setProperty("--month", month);
    hearts.append(heart);
  }
  return scene("anniversary", label("december 25  ✦  " + YEAR),
    figure(14), heading("months ", accent("together.")),
    hearts, label("1 year and 2 months"),
    note("i love that christmas falls on our little anniversary. every 25th is special to me because of you, vikunya."));
}

function finale() {
  const art = el("img", "wrap-art");
  art.alt = "the two of us in the snow";
  art.src = "april25.webp";
  return scene("ending", art, label("after the credits"),
    heading("my favourite part", el("br", ""), "was ", accent("you.")),
    note("i still get excited when we pick something to watch. it means i get another evening with you."),
    el("p", "wrap-sign", "i love you, vika.  ♥  vlad"));
}

export function wrappedScenes(data) {
  const slides = [
    scene("premiere", label("vika & vlad  ✦  christmas " + YEAR),
      heading("merry christmas,", el("br", ""), accent("my love.")),
      note("you didn’t get a youtube wrapped this year, and i didn’t want you to feel left out. so i made us our very own w2w wrapped.")),
    anniversary(),
  ];
  if (data.total) {
    slides.push(scene("count", label(YEAR + "  /  the big picture"),
      figure(data.total), heading(data.total === 1 ? "story finished" : "stories finished", el("br", ""), accent("together.")),
      note("we reached the credits on " + count(data.dates, "different day") + " this year.")));
    const dates = scene("tickets", label("two seats, please"),
      heading("it started with", el("br", ""), accent("one pick.")),
      ticket("first finish", data.first));
    if (data.total > 1) dates.append(ticket("latest finish", data.last));
    slides.push(dates, monthScene(data), firstTimes(data.firsts));
  }
  if (data.doubles) {
    const days = data.recordDays.slice(0, 3).map(day => dateLabel.format(day).toLowerCase());
    if (data.recordDays.length > 3) days.push("+" + (data.recordDays.length - 3) + " more");
    slides.push(scene("marathon", label("double features"),
      heading("“one more", el("br", ""), accent("before bed?”")),
      figure(data.doubles), note(count(data.doubles, "day") + " when we finished at least two titles."),
      el("div", "wrap-feature", label("our record in a day"), el("strong", "", count(data.record, "title")),
        note(days.join("  ·  ")))));
  }
  if (data.vika && data.vlad) {
    slides.push(scene("critics", label("our average scores"),
      heading("a jury ", accent("of two.")),
      el("div", "wrap-pair", scoreboard("vika", data.vika), scoreboard("vlad", data.vlad)),
      note("only ratings for titles we finished in " + YEAR + ". older favourites don’t count here.")));
  }
  if (data.paired) {
    slides.push(scene("match", label("within one heart"),
      figure(Math.round(100 * data.close / data.paired), "%"), heading("in ", accent("sync.")),
      note("our scores were at most one heart apart on " + data.close + " of " + data.paired + " titles we both rated."),
      label(data.agreed + " exact " + (data.agreed === 1 ? "match" : "matches"))));
    slides.push(scene("awards", label("the w2w awards  ✦  " + YEAR),
      heading("our ", accent("favourites.")), ranking(data.top),
      note("our two scores averaged out of ten. the latest finish wins a tie.")));
  }
  if (data.memories.length) {
    slides.push(scene("memories", label("a little souvenir"),
      heading("do you ", accent("remember?")), ...data.memories.map(postcard)));
  }
  slides.push(finale());
  return slides;
}
