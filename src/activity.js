// the activity section: the log, a day at a time, newest first.
//
// the same thing done again and again in a row is one line with a count:
// saving a comment five times while typing it out, or a link opened twice,
// used to be five lines, or two "signed in" a third of a second apart. a
// line is folded into the one above it when the same person did the same
// thing to the same card, with nothing else in between, on the same day.
//
// nothing is fetched until the section is first opened. after that, a line
// written anywhere arrives over realtime and joins the top.

import { STATE_STARTED, STATE_WATCHED, STATUS_TEXT, normalizeStatusCode } from "./cards.js";
import { formatISOForUI } from "./dates.js";
import { remoteFetchLogs } from "./db.js";
import { onSectionChange } from "./router.js";
import { getActiveUser } from "./user.js";

const LIST_ID = "logsList";
const MORE_ID = "logsMore";

// a page is bigger than a screen: folding repeats makes it shorter
const PAGE_SIZE = 50;

const LS_WHO = "logWho";

// fetched and live rows share an id, even when both arrive during one fetch
const entries = new Map();
let cursor = null;
let hasMore = true;
let loading = false;
let loaded = false;
let failed = false;

// raised by every fresh start, so a page asked for before it is dropped when
// it arrives: a switch from vlad to vika must not land vlad's lines in hers
let generation = 0;

// everyone, vlad or vika
function who() {
  const el = document.querySelector('input[name="log-who"]:checked');
  return el ? el.id.replace("log-who-", "") : "all";
}

/* ---------------------------
   ONE LINE IN WORDS
---------------------------- */

const OWNERS = ["vlad", "vika"];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function userSpan(user) {
  const known = OWNERS.includes(user) ? user : "";
  return el("span", `log-user ${known}`, known ? known[0].toUpperCase() + known.slice(1) : "Someone");
}

const titleEm = text => el("em", "log-title", text || "unknown title");

function wishlist(owner) {
  return OWNERS.includes(owner) ? `${owner[0].toUpperCase() + owner.slice(1)}'s wishlist` : "the wishlist";
}

// a change of watch dates in words
function describeWatchDates(state, startIso, endIso) {
  const s = String(startIso || "").trim();
  const e = String(endIso || "").trim();

  if (!s && !e) return "removed watch dates";
  if (state === STATE_STARTED) return `set start date to ${formatISOForUI(s)}`;

  const word = state === STATE_WATCHED ? "watch date" : "date";
  if (s && e && s !== e) return `set ${word}s to ${formatISOForUI(s)} – ${formatISOForUI(e)}`;
  return `set ${word} to ${formatISOForUI(s || e)}`;
}

// built node by node: every title in here was typed by one of us
function describe(entry) {
  const user = String(entry.user_name || "").toLowerCase();
  const d = entry.details || {};
  const title = d.title;
  const parts = [userSpan(user)];
  const say = (...more) => parts.push(...more.map(m => (typeof m === "string" ? document.createTextNode(m) : m)));

  switch (entry.action) {
    case "login":
      say(" signed in.");
      break;
    case "wish_added":
      say(" added ", titleEm(title), ` to ${wishlist(d.owner)}`);
      break;
    case "wish_edited":
      say(" edited ", titleEm(title), ` on ${wishlist(d.owner)}`);
      break;
    case "wish_moved":
      say(" moved ", titleEm(title), ` to ${wishlist(d.owner)}`);
      break;
    case "wish_completed":
      say(" marked ", titleEm(title), ` as done on ${wishlist(d.owner)}`);
      break;
    case "wish_reopened":
      say(" reopened ", titleEm(title), ` on ${wishlist(d.owner)}`);
      break;
    case "wish_deleted":
      say(" deleted ", titleEm(title), ` from ${wishlist(d.owner)}`);
      break;
    case "rate":
      say(" rated ", titleEm(title), " ", el("span", `log-score ${OWNERS.includes(user) ? user : ""}`, `${d.score ?? "—"}/10`), " hearts!");
      break;
    case "comment":
      say(" left a comment on ", titleEm(title));
      break;
    case "episode":
      // The account identifies who marked our shared progress, not a viewer.
      say(" marked ", el("span", "log-episode", String(d.episode || "").replace(/^s(\d+)ep/, "s$1 ep")), " of ", titleEm(title), " as watched");
      break;
    case "set_episode":
      say(" set the stopping point for ", titleEm(title), " to ", el("span", "log-episode", String(d.episode || "").replace(/^s(\d+)ep/, "s$1 ep")), ` for ${formatISOForUI(d.date)}`);
      break;
    case "set_imdb":
      say(d.imdb_id ? " linked " : " unlinked ", titleEm(title), d.imdb_id ? " to its page on imdb" : " from imdb");
      break;
    case "add_card":
      say(" added ", titleEm(title));
      break;
    case "edit_title":
      say(" renamed ", titleEm(d.from || "unknown"), " to ", titleEm(d.to || "unknown"));
      break;
    case "set_state":
      say(" changed state of ", titleEm(title), ` from ${d.from || "—"} to ${d.to || "—"}.`);
      break;
    case "set_status":
      say(" marked ", titleEm(title), ` as ${STATUS_TEXT[normalizeStatusCode(d.to)]}.`);
      break;
    case "set_watch_dates":
      say(" ", describeWatchDates(d.state, d.to_start, d.to_end), " of ", titleEm(title));
      break;
    case "delete_card":
      say(" deleted ", titleEm(title));
      break;
    // no longer written, but the earliest lines still hold it
    case "edit_card":
      say(" saved changes on ", titleEm(title));
      break;
    default:
      say(` did ${entry.action}.`);
  }

  return parts;
}

/* ---------------------------
   DAYS AND RUNS
---------------------------- */

const dayKey = date => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric" });
const WEEKDAY_YEAR = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

// Date.parse rounds down to milliseconds, but Postgres keeps microseconds.
const fraction = ts => Number(ts.match(/\.\d+/)?.[0] ?? 0);
function newestFirst(a, b) {
  return Date.parse(b.ts) - Date.parse(a.ts) || fraction(b.ts) - fraction(a.ts) || b.id - a.id;
}

function dayTitle(date) {
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);

  if (dayKey(date) === dayKey(now)) return "today";
  if (dayKey(date) === dayKey(yesterday)) return "yesterday";
  return (date.getFullYear() === now.getFullYear() ? WEEKDAY : WEEKDAY_YEAR).format(date).toLowerCase();
}

// what makes two lines the same thing done again
const sameThing = (a, b) =>
  a.user_name === b.user_name &&
  a.action === b.action &&
  a.details?.wish_id === b.details?.wish_id &&
  (a.card_id ?? null) === (b.card_id ?? null) &&
  (a.card_id != null || a.details?.title === b.details?.title);

// the lines, newest first, as days of runs: [{ date, runs: [[newest, ...older]] }]
function group(lines) {
  const days = [];

  for (const entry of lines) {
    const date = new Date(entry.ts);
    let day = days.at(-1);
    if (!day || dayKey(day.date) !== dayKey(date)) {
      day = { date, runs: [] };
      days.push(day);
    }

    const run = day.runs.at(-1);
    if (run && sameThing(run[0], entry)) run.push(entry);
    else day.runs.push([entry]);
  }

  return days;
}

/* ---------------------------
   DRAWING
---------------------------- */

function runItem(run) {
  const newest = run[0];

  const li = el("li", "log-item");
  li.dataset.key = String(newest.id);
  li.dataset.count = String(run.length);

  const time = el("time", "log-time", TIME.format(new Date(newest.ts)));
  time.dateTime = newest.ts;

  const text = el("p", "log-text");
  text.append(...describe(newest));

  // the times of the others go in the tooltip of the count
  if (run.length > 1) {
    const count = el("span", "log-count", `×${run.length}`);
    count.title = run.map(r => TIME.format(new Date(r.ts))).join(", ");
    text.append(" ", count);
  }

  li.append(time, text);
  return li;
}

function note(text) {
  const li = el("li", "log-note", text);
  return li;
}

function draw() {
  const list = document.getElementById(LIST_ID);
  if (!list) return;

  const days = group([...entries.values()].sort(newestFirst));

  if (!entries.size && !hasMore) {
    list.replaceChildren(note(who() === "all" ? "no activity yet" : `nothing from ${who()} yet`));
  } else {
    list.replaceChildren(...days.map(day => {
      const li = el("li", "log-day");
      const head = el("h3", "log-day-title", dayTitle(day.date));
      const runs = el("ul", "log-runs");
      runs.append(...day.runs.map(runItem));
      li.append(head, runs);
      return li;
    }));
  }
  if (failed) list.append(note(cursor ? "could not load more activity" : "could not load the activity"));

  const more = document.getElementById(MORE_ID);
  if (more) {
    more.disabled = loading || !hasMore;
    more.textContent = loading ? "loading..." : failed ? "try again" : hasMore ? "load more" : "no more";
  }
}

/* ---------------------------
   FETCHING
---------------------------- */

async function loadPage({ reset = false } = {}) {
  if (reset) {
    generation += 1;
    entries.clear();
    cursor = null;
    hasMore = true;
    failed = false;
    loading = false;
  }
  if (loading || !hasMore) return;

  const gen = generation;
  loading = true;
  failed = false;
  draw();

  const filter = who();
  const { data, error } = await remoteFetchLogs(PAGE_SIZE, cursor, filter === "all" ? null : filter);
  if (gen !== generation) return;
  loading = false;

  if (error || !data) {
    failed = true;
    draw();
    return;
  }

  for (const row of data) entries.set(String(row.id), row);
  cursor = data.at(-1) ?? cursor;
  hasMore = data.length === PAGE_SIZE;
  draw();
}

// everything again, from the newest line: on sign-in or out, and after the
// socket was down and lines may have come and gone unseen
export function reloadActivity() {
  if (loaded) loadPage({ reset: true });
}

// a line written somewhere, just now
export function addLiveLogEntry(row) {
  if (!loaded || entries.has(String(row.id))) return;
  // a message from the old session can still arrive just after sign-out
  if (row.action.startsWith("wish_") && !getActiveUser()) return;

  const filter = who();
  if (filter !== "all" && row.user_name !== filter) return;

  entries.set(String(row.id), row);
  draw();
}

export function initializeActivity() {
  // the corner panel this section replaces remembered whether it was open
  localStorage.removeItem("logsOpen");

  const saved = document.getElementById(`log-who-${localStorage.getItem(LS_WHO)}`);
  if (saved) saved.checked = true;

  document.querySelectorAll('input[name="log-who"]').forEach(input => {
    input.addEventListener("change", () => {
      localStorage.setItem(LS_WHO, who());
      loadPage({ reset: true });
    });
  });

  document.getElementById(MORE_ID)?.addEventListener("click", () => loadPage());

  onSectionChange(section => {
    if (section !== "activity" || loaded) return;
    loaded = true;
    loadPage({ reset: true });
  });
}
