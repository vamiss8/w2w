// The Christmas edition stays on 2026 when we replay it next year.
import { STATE_WATCHED, STATUS_CODES } from "./cards.js";
import { parseISODate } from "./dates.js";
import { allCards } from "./store.js";

export const YEAR = 2026;

const score = row => row.vlad_score + row.vika_score;
const gap = row => Math.abs(row.vlad_score - row.vika_score);
const finish = row => parseISODate(row.end_date) || parseISODate(row.start_date);
const inYear = date => date?.getFullYear() === YEAR && date <= Date.now();

// Two illustrated memories from this edition. Match the release even after a rename.
const memories = new Map([["tt3895150", "spring"], ["tt1130884", "island"]]);

function ratings(rows, name) {
  const values = rows.map(r => r[name + "_score"]).filter(n => n > 0);
  if (!values.length) return null;
  return {
    average: (values.reduce((sum, n) => sum + n, 0) / values.length).toFixed(1),
    tens: values.filter(n => n === 10).length,
    count: values.length,
  };
}

export function wrappedYear() {
  const cards = allCards();
  const watched = cards.filter(r => r.state === STATE_WATCHED && inYear(finish(r)))
    .sort((a, b) => finish(a) - finish(b) || a.id - b.id);

  const months = Array(12).fill(0);
  const weekdays = Array(7).fill(0);
  const dates = new Map();
  for (const row of watched) {
    const date = finish(row);
    months[date.getMonth()]++;
    weekdays[date.getDay()]++;
    const day = date.getTime();
    dates.set(day, (dates.get(day) || 0) + 1);
  }

  const both = watched.filter(r => r.vika_score > 0 && r.vlad_score > 0).reverse();
  const record = Math.max(0, ...dates.values());
  return {
    total: watched.length,
    dates: dates.size,
    doubles: [...dates.values()].filter(n => n > 1).length,
    record,
    recordDays: [...dates.keys()].filter(day => dates.get(day) === record),
    first: watched[0], last: watched.at(-1),
    memories: watched.filter(row => memories.has(row.imdb_id))
      .map(row => ({ row, art: memories.get(row.imdb_id) })),
    months, weekdays,
    firsts: STATUS_CODES.map(code => watched.filter(r => r.status === code).length),
    vika: ratings(watched, "vika"), vlad: ratings(watched, "vlad"),
    top: [...both].sort((a, b) => score(b) - score(a)).slice(0, 3),
    paired: both.length,
    agreed: both.filter(r => gap(r) === 0).length,
    close: both.filter(r => gap(r) <= 1).length,
  };
}
