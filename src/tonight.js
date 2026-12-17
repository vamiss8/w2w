// "what do we watch tonight?", answered by the site: one card at random from
// the ones the list shows right now, so the filters and the search say what
// it may pick from. "another one" goes through the eligible cards before
// repeating, and "this one" goes to the pick in the list.

import { LIST_TO_WATCH, STATE_STARTED, STATUS_TEXT, normalizeStatusCode, stateOf, titleOf } from "./cards.js";
import { formatISOForUI } from "./dates.js";
import { closeDialog, openDialog } from "./dialogs.js";
import { latestStoppingPoint, spoken } from "./episodes.js";
import { visibleRows } from "./lists.js";
import { toast } from "./toast.js";
import { getActiveUser } from "./user.js";

let picked = null;
const seen = new Set();

function pick() {
  const rows = visibleRows(LIST_TO_WATCH);
  if (!rows.length) return null;

  let choices = rows.filter(row => !seen.has(row.id));
  if (!choices.length) {
    seen.clear();
    choices = rows.length > 1 ? rows.filter(row => row.id !== picked?.id) : rows;
  }
  return choices[Math.floor(Math.random() * choices.length)];
}

function show(row) {
  picked = row;
  seen.add(row.id);
  document.getElementById("tonightPick").textContent = titleOf(row);

  const started = stateOf(row) === STATE_STARTED;
  const date = started && row.start_date ? `started on ${formatISOForUI(row.start_date)}` : "started";
  const point = started && getActiveUser() ? latestStoppingPoint(row.id) : null;
  document.getElementById("tonightMeta").textContent = [
    started ? date : "not started yet",
    point ? `resume at ${spoken(point)}` : null,
    STATUS_TEXT[normalizeStatusCode(row.status)].replace(/\.$/, ""),
  ].filter(Boolean).join(" · ");
}

function offer() {
  const row = pick();
  if (!row) {
    toast("nothing to pick from: the filters hide every card");
    return;
  }

  show(row);
  openDialog("tonightDialog", "tonightOk");
}

// the card in the list, scrolled to and lit up for a moment
function goToPicked() {
  closeDialog("tonightDialog");
  const li = picked && document.querySelector(`ul.cards > li[data-id="${picked.id}"]`);
  if (!li) return;

  li.scrollIntoView({ behavior: "smooth", block: "center" });
  li.classList.remove("is-picked");
  void li.offsetWidth;
  li.classList.add("is-picked");
  li.addEventListener("animationend", () => li.classList.remove("is-picked"), { once: true });
}

export function initializeTonight() {
  document.addEventListener("click", e => {
    if (e.target.closest("[data-tonight]")) offer();
  });

  document.getElementById("tonightAgain")?.addEventListener("click", () => {
    const row = pick();
    if (row) show(row);
  });

  document.getElementById("tonightOk")?.addEventListener("click", goToPicked);
}
