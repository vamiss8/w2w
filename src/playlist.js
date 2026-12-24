import { openDialog } from "./dialogs.js";

const songs = [
  ["caramelldansen", "caramella girls", "caramelldansen.mp3"],
  ["let it snow", "dean martin", "let-it-snow.mp3"],
  ["jingle bell rock", "bobby helms", "jingle-bell-rock.mp3"],
  ["last christmas", "wham!", "last-christmas.mp3"],
  ["rockin’ around the christmas tree", "brenda lee", "rockin-around-the-christmas-tree.mp3"],
  ["merry christmas everyone", "shakin’ stevens", "merry-christmas-everyone.mp3"],
  ["underneath the tree", "kelly clarkson", "underneath-the-tree.mp3"],
  ["snowman", "sia", "snowman.mp3"],
  ["all i want for christmas is you", "mariah carey", "all-i-want-for-christmas-is-you.mp3"],
];

const music = name => document.getElementById("music" + name);

function clock(seconds) {
  const whole = Math.floor(seconds || 0);
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

// Keep full files for repeat visits. A media element may otherwise fetch
// only byte ranges and discard them as soon as the track changes.
async function preload(tracks, start) {
  if (location.protocol === "file:") {
    start();
    return;
  }
  let cache;
  try {
    cache = await caches.open("w2w-christmas-2026");
    const first = await cache.match(tracks[0].src);
    if (first) tracks[0].ready = URL.createObjectURL(await first.blob());
  } catch {
    // Private browsing may only allow the normal HTTP cache.
  }
  start();
  for (const track of [...tracks.slice(1), tracks[0]]) {
    if (track.ready) continue;
    try {
      const saved = await cache?.match(track.src);
      const response = saved || await fetch(track.src, { cache: "force-cache", priority: "low" });
      if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("audio/")) continue;
      if (!saved && cache) await cache.put(track.src, response.clone()).catch(() => {});
      track.ready = URL.createObjectURL(await response.blob());
    } catch {
      // A missed download can still be streamed when the song is selected.
    }
  }
}

export function initializePlaylist() {
  const tracks = songs.map(([title, artist, file]) => ({ title, artist, src: "music/" + file }));
  const audio = music("Audio");
  const dialog = music("Dialog");
  const seek = music("Seek");
  const play = music("Play");
  const mute = music("Mute");
  const start = music("Start");
  const volume = music("Volume");
  const status = music("Status");
  const queue = music("Queue");
  let current = 0;
  let request = 0;

  function updateTime() {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    seek.disabled = !duration;
    seek.max = duration;
    seek.value = audio.currentTime;
    music("Elapsed").textContent = clock(audio.currentTime);
    music("Length").textContent = clock(duration);
  }

  function updateControls() {
    const playing = !audio.paused && !audio.ended;
    dialog.classList.toggle("playing", playing);
    play.textContent = playing ? "⏸" : "▶";
    play.setAttribute("aria-label", playing ? "pause" : "play");
    mute.textContent = audio.muted ? "unmute" : "mute";
    mute.setAttribute("aria-label", mute.textContent);
    mute.setAttribute("aria-pressed", String(audio.muted));
    document.querySelectorAll("[data-music]").forEach(button => {
      button.classList.toggle("playing", playing && !audio.muted);
    });
  }

  async function resume() {
    const id = ++request;
    start.hidden = true;
    status.textContent = "";
    try {
      await audio.play();
    } catch (error) {
      if (request !== id || error.name === "AbortError") return;
      start.hidden = false;
      status.textContent = error.name === "NotAllowedError"
        ? "press play to start the music"
        : "couldn’t play this track. try another song.";
    }
    updateControls();
  }

  function select(index) {
    current = (index + tracks.length) % tracks.length;
    const track = tracks[current];
    audio.src = track.ready || track.src;
    music("Track").textContent = track.title + " · " + track.artist;
    start.title = "play " + track.title;
    queue.querySelectorAll("button").forEach((button, i) => {
      button.setAttribute("aria-current", String(i === current));
    });
    updateTime();
    resume();
  }

  function addRow(track, index) {
    const row = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    const title = document.createElement("strong");
    title.textContent = track.title;
    const artist = document.createElement("span");
    artist.textContent = track.artist;
    button.append(title, artist);
    button.addEventListener("click", () => select(index));
    row.append(button);
    queue.append(row);
  }

  tracks.forEach(addRow);
  document.querySelectorAll("[data-music]").forEach(button => {
    button.addEventListener("click", () => {
      openDialog("musicDialog", "musicPlay");
      queue.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
    });
  });

  start.addEventListener("click", resume);
  play.addEventListener("click", () => {
    if (!audio.src) select(0);
    else if (audio.paused) resume();
    else audio.pause();
  });
  music("Next").addEventListener("click", () => select(current + 1));
  music("Previous").addEventListener("click", () => select(current - 1));
  music("Stop").addEventListener("click", () => {
    request++;
    audio.pause();
    audio.currentTime = 0;
    start.hidden = true;
    status.textContent = "";
    updateTime();
  });
  mute.addEventListener("click", () => {
    audio.muted = !audio.muted;
    localStorage.setItem("musicMuted", String(audio.muted));
    updateControls();
  });
  volume.value = localStorage.getItem("musicVolume") ?? volume.value;
  audio.volume = Number(volume.value);
  audio.muted = localStorage.getItem("musicMuted") === "true";
  volume.addEventListener("input", () => {
    audio.volume = Number(volume.value);
    localStorage.setItem("musicVolume", volume.value);
  });
  seek.addEventListener("input", () => { audio.currentTime = Number(seek.value); });
  audio.addEventListener("ended", () => select(current + 1));
  audio.addEventListener("timeupdate", updateTime);
  audio.addEventListener("durationchange", updateTime);
  audio.addEventListener("play", updateControls);
  audio.addEventListener("pause", updateControls);

  const files = music("Files");
  music("Add").addEventListener("click", () => files.click());
  files.addEventListener("change", () => {
    for (const file of files.files) {
      const track = { title: file.name.replace(/\.[^.]+$/, ""), artist: "local file", src: URL.createObjectURL(file) };
      addRow(track, tracks.length);
      tracks.push(track);
    }
    files.value = "";
    queue.scrollTop = queue.scrollHeight;
  });

  preload([...tracks], () => {
    if (!request) select(0);
  });
  return { dialog, startWrapped: () => select(1) };
}
