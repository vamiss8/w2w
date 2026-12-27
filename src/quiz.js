import { formatISOForUI, localISODate } from "./dates.js";
import { openDialog } from "./dialogs.js";
import { canPlay, deal, partnerOf, points } from "./rating-game.js";
import { allCards, onStoreChange } from "./store.js";
import { getActiveUser, onUserChange } from "./user.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, action, style = "btn") {
  const node = el("button", style, text);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function play(game) {
  const stage = document.getElementById("quizStage");
  const progress = document.getElementById("quizProgress");
  const header = document.getElementById("quizRound");
  const { partner, day, rounds } = game;
  let round = 0;
  let answers = [];

  function show(heading, ...children) {
    const body = el("div", "quiz-scene");
    const title = el("h2", "quiz-title", heading);
    title.tabIndex = -1;
    body.append(title, ...children);
    stage.replaceChildren(body);
    title.focus({ preventScroll: true });
    document.getElementById("quizDialog").scrollTop = 0;
  }

  function ask() {
    const cards = rounds[round];
    const current = cards[answers.length];
    const position = `${answers.length + 1} / ${cards.length}`;
    header.textContent = round ? `bonus ${round} · ${position}` : `daily game · ${position}`;
    progress.replaceChildren(...cards.map((_, i) => el("span",
      i < answers.length ? `earned-${answers[i].score}` : i === answers.length ? "current" : "")));

    const choices = el("div", "quiz-choices");
    for (let n = 1; n <= 10; n++) {
      choices.append(button(n, () => reveal(current, n), "quiz-choice"));
    }
    const date = current.watched ? `watched on ${formatISOForUI(current.watched)}` : "watched together";
    show(current.title,
      el("p", "quiz-date", date),
      el("p", "quiz-question", `how many hearts did ${partner} give it?`),
      choices, el("p", "quiz-rule", "exact match +2  ·  one away +1"));
  }

  function reveal(card, guess) {
    const score = points(guess, card.rating);
    progress.children[answers.length].className = `earned-${score}`;
    answers.push({ ...card, guess, score });
    const last = answers.length === rounds[round].length;
    const comparison = el("div", "quiz-comparison");
    for (const [label, value] of [["your guess", guess], [partner, card.rating]]) {
      const side = el("div", "");
      side.append(el("span", "", label), el("strong", "", `${value} ♥`));
      comparison.append(side);
    }
    show(card.title, comparison,
      el("p", "quiz-verdict", ["off by " + Math.abs(guess - card.rating), "so close! +1", "spot on! +2"][score]),
      button(last ? "see results" : "next title", last ? finish : ask, "btn love"));
  }

  function finish() {
    const total = answers.reduce((sum, a) => sum + a.score, 0);
    const score = `${total} / ${answers.length * 2}`;
    header.textContent = round ? `bonus ${round} · results` : "daily results";
    const recap = el("ol", "quiz-recap");
    for (const answer of answers) {
      const item = el("li", "");
      item.append(el("span", "", answer.title), el("span", "", `${answer.guess} → ${answer.rating}`),
        el("strong", `earned-${answer.score}`, `+${answer.score}`));
      recap.append(item);
    }

    const actions = el("div", "dialog-actions");
    const copy = button("copy result", async () => {
      const marks = answers.map(a => ["·", "♡", "♥"][a.score]).join(" ");
      const label = round ? `bonus ${round}` : "daily game";
      const result = `w2w · ${label} · ${formatISOForUI(day)}\nguessing ${partner}'s ratings · ${score}\n${marks}`;
      try {
        await navigator.clipboard.writeText(result);
        copy.textContent = "copied!";
      } catch {
        window.prompt("copy your result", result);
      }
    }, "btn ghost");
    actions.append(copy, button(round + 1 < rounds.length ? "bonus round" : "play again", () => {
      round = (round + 1) % rounds.length;
      answers = [];
      ask();
    }, "btn love"));
    show(score, el("p", "quiz-date", `your guess → ${partner}'s rating`), recap, actions);
  }

  ask();
}

export function initializeQuiz() {
  const start = document.getElementById("quizStart");
  const dialog = document.getElementById("quizDialog");
  function update() {
    const player = getActiveUser();
    start.hidden = !player || !allCards().some(canPlay);
    if (start.hidden) return;
    const partner = partnerOf(player);
    document.getElementById("quizLabel").textContent = `guess ${partner}'s rating`;
    dialog.dataset.partner = partner;
  }

  start.addEventListener("click", () => {
    const player = getActiveUser();
    if (!player) return;
    const game = deal(allCards(), player, localISODate());
    if (!game.rounds.length) return;
    openDialog("quizDialog");
    play(game);
  });
  dialog.addEventListener("close", () => document.getElementById("quizStage").replaceChildren());
  onStoreChange(update);
  onUserChange(() => {
    dialog.close();
    update();
  });
  update();
}
