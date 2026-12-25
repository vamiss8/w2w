import { openDialog } from "./dialogs.js";
import { cardsLoaded, onStoreChange } from "./store.js";
import { getActiveUser, onUserChange } from "./user.js";
import { wrappedScenes } from "./wrapped-scenes.js";
import { wrappedYear, YEAR } from "./wrapped-year.js";

const field = name => document.getElementById("wrapped" + name);
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const seenKey = () => "wrapped-" + YEAR + "-" + getActiveUser();
const DURATION = 9500;

function changeScene(stage, scene, backwards) {
  // Keep the current slide mounted so its text doesn't restart its entrance
  // while sliding out. A rapid reversal can bring back the same node.
  for (const slide of stage.children) {
    slide.getAnimations().forEach(animation => animation.cancel());
  }
  stage.querySelector(".wrap-outgoing")?.remove();
  const previous = stage.lastElementChild;
  scene.inert = false;
  scene.classList.remove("wrap-outgoing");
  stage.scrollTop = 0;
  if (!previous) {
    stage.replaceChildren(scene);
    return;
  }

  previous.inert = true;
  previous.classList.add("wrap-outgoing");
  stage.append(scene);
  const timing = { duration: 950, easing: "cubic-bezier(.45,0,.2,1)" };
  const direction = backwards ? -1 : 1;
  const offset = percent => "translateX(" + direction * percent + "%)";
  previous.animate([
    { transform: offset(0), opacity: 1 },
    { transform: offset(-35), opacity: .4 },
  ], timing);
  const entrance = scene.animate([
    { transform: offset(100) },
    { transform: offset(0) },
  ], timing);
  entrance.onfinish = () => {
    if (previous.inert) previous.remove();
  };
}

export function initializeWrapped(playlist) {
  const invite = field("Invite");
  const dialog = field("Dialog");
  const stage = field("Stage");
  const progress = field("Progress");
  const next = field("Next");
  const back = field("Back");
  const pause = field("Pause");
  let slides = [];
  let index = 0;
  let paused = false;
  let frame;
  let elapsed;
  let lastTime;
  let number;

  function offer() {
    const ready = getActiveUser() && cardsLoaded();
    field("Replay").hidden = !ready;
    field("Start").hidden = !ready;
    invite.hidden = !ready || !!localStorage.getItem(seenKey());
  }

  function dismiss() {
    localStorage.setItem(seenKey(), "seen");
    invite.hidden = true;
  }

  function schedule() {
    cancelAnimationFrame(frame);
    lastTime = performance.now();
    const playing = !paused && !document.hidden && dialog.open && !playlist.dialog.open;
    dialog.classList.toggle("wrap-still", !playing);
    pause.setAttribute("aria-label", paused ? "play" : "pause");
    pause.textContent = paused ? "▶" : "⏸";
    if (playing && index < slides.length - 1) frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    elapsed += Math.max(0, now - lastTime);
    lastTime = now;
    if (elapsed >= DURATION) {
      show(index + 1);
      return;
    }
    progress.children[index].style.setProperty("--fill", elapsed / DURATION);
    if (number && !motion.matches) {
      const t = Math.min(1, elapsed / 1150);
      const value = String(Math.round(Number(number.dataset.total) * (1 - (1 - t) ** 3)));
      if (number.textContent !== value) number.textContent = value;
      if (t === 1) number = null;
    }
    frame = requestAnimationFrame(tick);
  }

  function show(i) {
    const backwards = i < index && !(index === slides.length - 1 && i === 0);
    index = i;
    elapsed = 0;
    const final = i === slides.length - 1;
    const scene = slides[i];
    number = scene.querySelector(".wrap-number");
    if (number) number.textContent = number.dataset.total;
    changeScene(stage, scene, backwards);
    field("Position").textContent = [i + 1, slides.length].map(n => String(n).padStart(2, "0")).join(" / ");
    for (const [j, bar] of Array.from(progress.children).entries()) {
      bar.style.setProperty("--fill", j < i || final ? 1 : 0);
    }
    if ((final && document.activeElement === pause) || (!i && document.activeElement === back)) next.focus();
    back.disabled = i === 0;
    pause.hidden = final;
    next.setAttribute("aria-label", final ? "replay wrapped" : "next slide");
    next.textContent = final ? "↻" : "→";
    schedule();
  }

  function open() {
    if (!getActiveUser() || !cardsLoaded()) return;
    slides = wrappedScenes(wrappedYear());
    progress.replaceChildren(...slides.map(() => document.createElement("span")));
    paused = motion.matches;
    openDialog("wrappedDialog", "wrappedNext");
    dismiss();
    show(0);
    playlist.startWrapped();
  }

  field("Open").addEventListener("click", open);
  field("Replay").addEventListener("click", open);
  field("Start").addEventListener("click", open);
  field("Dismiss").addEventListener("click", dismiss);
  next.addEventListener("click", () => {
    if (index === slides.length - 1) playlist.startWrapped();
    show((index + 1) % slides.length);
  });
  back.addEventListener("click", () => show(index - 1));
  pause.addEventListener("click", () => {
    paused = !paused;
    if (number) number.textContent = number.dataset.total;
    number = null;
    schedule();
  });
  function syncPlayback() {
    if (dialog.open) schedule();
  }
  document.addEventListener("visibilitychange", syncPlayback);
  playlist.dialog.addEventListener("toggle", syncPlayback);
  dialog.addEventListener("keydown", e => {
    if (e.key === "ArrowRight") next.click();
    else if (e.key === "ArrowLeft") back.click();
    else if (e.key === " " && !pause.hidden) pause.click();
    else return;
    e.preventDefault();
  });

  let start;
  stage.addEventListener("touchstart", e => { start = e.touches[0]; }, { passive: true });
  stage.addEventListener("touchend", e => {
    if (!start) return;
    const end = e.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > Math.max(50, Math.abs(end.clientY - start.clientY))) {
      if (dx > 0) back.click();
      else if (index < slides.length - 1) next.click();
    }
    start = null;
  });

  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    cancelAnimationFrame(frame);
    slides = [];
    number = null;
    stage.replaceChildren();
    progress.replaceChildren();
  });
  onUserChange(() => {
    dialog.close();
    offer();
  });
  onStoreChange(offer);
  offer();
}
