// how far into a series we are, kept the way it was already being kept: in a
// comment, an entry per evening, the month first. "9.25.2026 - ep2;" for a
// show with one season, "8.20.2026 - s2ep10;" for one with several.
//
// a started card and the latest entry either of us wrote down show the same
// stopping point: the episode to resume from, or ep1 when there are no entries.
// +1 marks the displayed episode as watched and saves the next stopping point
// in the comment of whoever pressed it. an evening has one entry: a second +1
// on the same day moves that day's entry on; a new day adds a new entry. it all
// stays plain text. a manual correction can override either person's earlier
// entry on the same day without changing the other person's comment.

import { localISODate, parseISODate } from "./dates.js";
import { remoteInsertLog, remoteSaveComment } from "./db.js";
import { closeDialog, openDialog, whileSaving } from "./dialogs.js";
import { getCard, getComment, putComment } from "./store.js";
import { toast } from "./toast.js";
import { getActiveUser } from "./user.js";

// an entry, wherever it sits in the comment: "10.1.2026 - s3ep2;", with or
// without the season, the spaces or the semicolon
const ENTRY = /(?<![\w.])(\d{1,2})\.(\d{1,2})\.(\d{4})\s*-\s*(?:s(\d+)\s*)?ep\s*(\d+)(?![\w.])(?:[ \t]+@(\d{13})(?![\w.]))?(?:[ \t]*;)?/gi;

export function parseEntries(text) {
  return [...String(text || "").matchAll(ENTRY)].map(m => ({
    date: new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2])),
    season: m[4] ? Number(m[4]) : null,
    episode: Number(m[5]),
    revision: Number(m[6] || 0),
    index: m.index,
    length: m[0].length,
  })).filter(e => {
    const original = String(text).slice(e.index, e.index + e.length).match(/^(\d+)\.(\d+)\.(\d+)/);
    return e.date.getFullYear() === Number(original[3]) && e.date.getMonth() + 1 === Number(original[1]) &&
      e.date.getDate() === Number(original[2]) && Number.isSafeInteger(e.episode) && e.episode > 0 &&
      (e.season === null || (Number.isSafeInteger(e.season) && e.season > 0));
  });
}

// A realtime echo may redraw the button before the request finishes.
const pending = new Set();
let editingId = null;
const field = id => document.getElementById(id);

// A correction takes priority within its day, even when it lowers the episode.
// Older unmarked entries still use the season and episode as their tie-breaker.
function later(a, b) {
  return (a.date - b.date) || (a.revision - b.revision) || ((a.season ?? 0) - (b.season ?? 0)) || (a.episode - b.episode);
}

const sameDay = (a, b) => a.toDateString() === b.toDateString();

export function furthest(texts, date = null) {
  const all = texts.flatMap(parseEntries).filter(entry => !date || sameDay(entry.date, date));
  return all.length ? all.reduce((best, e) => (later(e, best) > 0 ? e : best)) : null;
}

export const codeOf = ({ season, episode }) => (season ? `s${season}ep${episode}` : `ep${episode}`);
export const spoken = ({ season, episode }) => (season ? `s${season} ep${episode}` : `ep${episode}`);

const commentsFor = id => [getComment(id, "vlad"), getComment(id, "vika")];
const firstEpisode = { season: null, episode: 1 };

export const latestStoppingPoint = id => furthest(commentsFor(id));

// the comment with the next episode written into it: today's entry moved on
// when there is one, a new entry at the end when there is not
export function withEpisode(comment, next, day, revision) {
  const date = `${day.getMonth() + 1}.${day.getDate()}.${day.getFullYear()}`;
  const entry = `${date} - ${codeOf(next)}${revision ? ` @${revision}` : ""};`;
  const text = String(comment || "");

  const previous = parseEntries(text).filter(e => sameDay(e.date, day)).at(-1);
  if (previous) return text.slice(0, previous.index) + entry + text.slice(previous.index + previous.length);

  return text.trim() ? `${text.trimEnd()} ${entry}` : entry;
}

export function nextAfter(latest) {
  return latest ? { season: latest.season, episode: latest.episode + 1 } : { season: null, episode: 1 };
}

// the line on a started card: our saved stopping point, and the button to move on
export function progressLine(row) {
  const latest = latestStoppingPoint(row.id);
  const current = latest || firstEpisode;

  const box = document.createElement("div");
  box.className = "progress";

  const now = document.createElement("span");
  now.className = "progress-now";
  now.textContent = spoken(current);
  now.dataset.hint = "the episode where we stopped";
  box.appendChild(now);

  if (latest) {
    const when = document.createElement("span");
    when.className = "progress-when";
    when.textContent = `stopped ${latest.date.getMonth() + 1}/${latest.date.getDate()}`;
    box.appendChild(when);
  }

  const button = document.createElement("button");
  button.className = "ep-next";
  button.type = "button";
  button.disabled = pending.has(String(row.id));
  button.textContent = "+1 ep";
  button.setAttribute("aria-label", `we watched ${spoken(current)}`);
  button.dataset.hint = `we watched ${spoken(current)}: save ${spoken(nextAfter(current))} as today's stopping point`;
  box.appendChild(button);

  const edit = document.createElement("button");
  edit.className = "ep-edit";
  edit.type = "button";
  edit.disabled = button.disabled;
  edit.textContent = "set episode";
  box.appendChild(edit);

  return box;
}

function progressButtons(id, disabled) {
  const card = document.querySelector(`.cards > li[data-id="${id}"]`);
  card?.querySelectorAll(".ep-next, .ep-edit").forEach(button => { button.disabled = disabled; });
}

function revisionAfter(previous) {
  return Math.max(Date.now(), (previous?.revision || 0) + 1);
}

async function saveProgress({ id, me, point, day, revision, action, details }) {
  pending.add(id);
  progressButtons(id, true);
  try {
    const text = withEpisode(getComment(id, me), point, day, revision);
    if (!await remoteSaveComment(id, me, text)) return false;
    if (getActiveUser() === me) {
      putComment(id, me, text);
      await remoteInsertLog(action, details, id);
    }
    return true;
  } finally {
    pending.delete(id);
    progressButtons(id, false);
  }
}

async function nextEpisode(button) {
  const me = getActiveUser();
  const id = button.closest("li")?.dataset.id;
  const row = id && getCard(id);
  if (!me || row?.state !== "started" || pending.has(id)) return;

  const latest = latestStoppingPoint(id);
  const current = latest || firstEpisode;
  const next = nextAfter(current);
  if (!Number.isSafeInteger(next.episode)) return;
  const day = new Date();
  const revision = latest?.revision && sameDay(latest.date, day) ? revisionAfter(latest) : 0;
  const hadFocus = document.activeElement === button;

  const saved = await saveProgress({
    id, me, point: next, day, revision,
    action: "episode", details: { title: row.title, episode: codeOf(current) },
  });
  if (!saved) toast(`could not write down ${spoken(next)}, try again`);
  if (hadFocus && document.activeElement === document.body) {
    document.querySelector(`.cards > li[data-id="${id}"] .ep-next`)?.focus({ preventScroll: true });
  }
}

function fillProgressFor(day) {
  const comments = commentsFor(editingId);
  const point = furthest(comments, day) || furthest(comments) || firstEpisode;
  field("episodeSeason").value = point.season ?? "";
  field("episodeNumber").value = point.episode;
}

function editProgress(id) {
  const row = getCard(id);
  if (row?.state !== "started" || !getActiveUser() || pending.has(id)) return;
  editingId = id;
  const today = localISODate();
  field("episodeDate").max = today;
  field("episodeDate").value = today;
  field("episodeDescription").textContent = row.title;
  field("episodeError").textContent = "";
  fillProgressFor(parseISODate(today));
  openDialog("episodeDialog", "episodeNumber");
}

async function saveEditedProgress() {
  const id = editingId;
  const row = getCard(id);
  const me = getActiveUser();
  if (!me || pending.has(id)) return;
  const error = field("episodeError");
  if (row?.state !== "started") {
    error.textContent = "this card is no longer started";
    return;
  }

  const date = field("episodeDate").value;
  const day = parseISODate(date);
  const season = field("episodeSeason").value ? field("episodeSeason").valueAsNumber : null;
  const episode = field("episodeNumber").valueAsNumber;
  if (!day || date > localISODate() || !Number.isSafeInteger(episode) || episode < 1 ||
      (season !== null && (!Number.isSafeInteger(season) || season < 1))) {
    error.textContent = "enter a valid date and episode number";
    return;
  }
  const point = { season, episode };
  const previous = furthest(commentsFor(id), day);
  const saved = await saveProgress({
    id, me, point, day, revision: revisionAfter(previous),
    action: "set_episode", details: { title: row.title, episode: codeOf(point), date },
  });
  if (editingId === id && field("episodeDialog").open) {
    if (saved) {
      closeDialog("episodeDialog");
      document.querySelector(`.cards > li[data-id="${id}"] .ep-edit`)?.focus({ preventScroll: true });
    } else error.textContent = "could not save the episode, try again";
  }
}

export function initializeEpisodes() {
  document.addEventListener("click", e => {
    const button = e.target.closest(".ep-next");
    if (button && !button.disabled) nextEpisode(button);
    const edit = e.target.closest(".ep-edit");
    if (edit && !edit.disabled) editProgress(edit.closest("li")?.dataset.id);
  });
  field("episodeDate").addEventListener("change", () => {
    const day = parseISODate(field("episodeDate").value);
    if (day) fillProgressFor(day);
  });
  field("episodeForm").addEventListener("submit", e => {
    e.preventDefault();
    whileSaving(field("episodeSave"), saveEditedProgress);
  });
}
