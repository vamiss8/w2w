import { STATE_WATCHED, titleOf } from "./cards.js";

const ROUND_SIZE = 5;

export const partnerOf = player => player === "vika" ? "vlad" : "vika";

export function canPlay(row) {
  return row.state === STATE_WATCHED && row.vlad_score > 0 && row.vika_score > 0;
}

// Both players get the same shuffle for a given day, even if the cards
// arrived in a different order. Take a snapshot before anyone starts guessing.
export function deal(cards, player, day) {
  const partner = partnerOf(player);
  const deck = cards.filter(canPlay).sort((a, b) => a.id - b.id).map(row => ({
    title: titleOf(row),
    watched: row.end_date || row.start_date,
    rating: row[`${partner}_score`],
  }));
  let seed = Number(day.replaceAll("-", ""));
  for (let i = deck.length - 1; i > 0; i--) {
    seed = seed * 16807 % 2147483647;
    const j = Math.floor(seed / 2147483647 * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  const rounds = [];
  for (let i = 0; i < deck.length; i += ROUND_SIZE) rounds.push(deck.slice(i, i + ROUND_SIZE));
  return { partner, day, rounds };
}

export function points(guess, rating) {
  return Math.max(0, 2 - Math.abs(guess - rating));
}
