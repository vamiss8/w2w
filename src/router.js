// the sections of the page, one on screen at a time, each with an address of
// its own: #/to-watch, #/watched, #/wishlists, #/activity, #/stats. a link to
// one opens it, the back button walks between them, and a visit comes back to
// the one it left. a card link follows the card to whichever list holds it.
//
// a magic link lands with the session in the address bar, #access_token=...,
// and that belongs to supabase-js until it has read it. so nothing here
// writes to the address bar on the way in: a hash that is not a section is
// left alone, and the last section shown is opened instead.

import { getCard, onStoreChange } from "./store.js";

export const SECTIONS = ["to-watch", "watched", "wishlists", "activity", "stats"];

const LS_SECTION = "section";
const listeners = [];
let current = null;

// called with the section on the way in, and with every change after that
export function onSectionChange(fn) {
  listeners.push(fn);
}

export function currentSection() {
  return current;
}

function fromHash() {
  const m = /^#\/([a-z-]+)$/.exec(location.hash);
  return m && SECTIONS.includes(m[1]) ? m[1] : null;
}

export function linkedCardId() {
  return /^#\/card\/([1-9]\d*)$/.exec(location.hash)?.[1] ?? null;
}

export function cardLink(id) {
  const url = new URL(location.pathname, location.origin);
  url.hash = `/card/${id}`;
  return url.href;
}

function linkedSection() {
  const id = linkedCardId();
  const row = id && getCard(id);
  return row ? (row.state === "watched" ? "watched" : "to-watch") : null;
}

// where the last visit was. the page before this one had two tabs, and
// remembered the open one by the id of its radio button
function remembered() {
  const legacy = localStorage.getItem("activeTab");
  if (legacy) {
    localStorage.removeItem("activeTab");
    localStorage.setItem(LS_SECTION, legacy === "tab-watched" ? "watched" : "to-watch");
  }

  const saved = localStorage.getItem(LS_SECTION);
  return SECTIONS.includes(saved) ? saved : null;
}

function show(section, { first = false } = {}) {
  current = section;
  localStorage.setItem(LS_SECTION, section);
  document.body.dataset.section = section;

  document.querySelectorAll(".view[data-section]").forEach(view => {
    view.hidden = view.dataset.section !== section;
  });

  document.querySelectorAll(".nav-item[data-section], .side-item[data-section]").forEach(item => {
    if (item.dataset.section === section) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });

  // a section opened from further down the page starts at its top
  if (!first && window.scrollY > 0) window.scrollTo({ top: 0 });

  listeners.forEach(fn => fn(section, { first }));
}

export function goTo(section) {
  if (!SECTIONS.includes(section)) return;
  if (location.hash === `#/${section}`) show(section);
  else location.hash = `#/${section}`;
}

export function initializeRouter() {
  let link = linkedCardId();
  show(fromHash() || linkedSection() || remembered() || "to-watch", { first: true });

  window.addEventListener("hashchange", () => {
    const previousLink = link;
    link = linkedCardId();
    const section = fromHash() || linkedSection();
    if (link !== previousLink || (section && section !== current)) show(section || current);
  });

  onStoreChange(() => {
    const section = linkedSection();
    if (section && section !== current) show(section);
  });
}
