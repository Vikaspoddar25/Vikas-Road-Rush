import {
  createIcons,
  Gamepad2,
  CarFront,
  Trophy,
  Settings,
  FlagTriangleRight,
  Users,
  Timer,
  Keyboard,
  ChevronLeft,
  ChevronRight,
  X,
  Volume2,
  VolumeX,
  MapPin,
} from "lucide";
import { render, stop } from "./world.js";
const icons = () =>
  createIcons({
    icons: {
      Gamepad2,
      CarFront,
      Trophy,
      Settings,
      FlagTriangleRight,
      Users,
      Timer,
      Keyboard,
      ChevronLeft,
      ChevronRight,
      X,
      Volume2,
      VolumeX,
      MapPin,
    },
  });
const $ = (id) => document.getElementById(id),
  dialog = document.querySelector("dialog"),
  article = document.querySelector("article");
const cfg = {
  name: "Driver " + Math.floor(100 + Math.random() * 900),
  track: 0,
  car: 0,
  sound: true,
  reduced: matchMedia("(prefers-reduced-motion:reduce)").matches,
  quality: "Auto",
  best: [],
  ...JSON.parse(localStorage.rush || "{}"),
};
const tracks = ["Sunset Coast", "Neon City", "Desert Pass"],
  cars = ["Vortex GT", "Apex RS", "Ion R"],
  colors = ["#ff671a", "#1ae4ff", "#c38cff"];
let lastShot = 0,
  state,
  connection,
  keys = 0,
  audio,
  gain,
  motor,
  noise,
  signature = "",
  screen = "",
  timer;
function save() {
  localStorage.rush = JSON.stringify(cfg);
  $("audio").innerHTML =
    '<i data-lucide="' + (cfg.sound ? "volume-2" : "volume-x") + '"></i>';
  $("track").innerHTML =
    '<i data-lucide="map-pin"></i>' +
    tracks[cfg.track] +
    "<small>2.8 km · " +
    ["Sunset", "Rain", "Day"][cfg.track] +
    "</small>";
  icons();
}
save();
function sound() {
  if (!audio) {
    audio = new AudioContext();
    gain = audio.createGain();
    gain.gain.value = 0;
    gain.connect(audio.destination);
    const filter = audio.createBiquadFilter();
    filter.frequency.value = 520;
    filter.connect(gain);
    motor = [1, 1.51, 2.01, 4].map((n) => {
      const o = audio.createOscillator();
      o.type = n > 2 ? "triangle" : "sawtooth";
      o.connect(filter);
      o.start();
      return o;
    });
    const buf = audio.createBuffer(1, audio.sampleRate, audio.sampleRate),
      samples = buf.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    noise = audio.createGain();
    noise.gain.value = 0;
    noise.connect(gain);
    const src = audio.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(noise);
    src.start();
  }
  audio.resume();
}
function engine(p) {
  if (!audio) return;
  const t = audio.currentTime;
  gain.gain.setTargetAtTime(p && cfg.sound && !p.finish ? 0.038 : 0, t, 0.06);
  if (!p) return;
  motor.forEach((o, i) =>
    o.frequency.setTargetAtTime(
      (34 + p.v * 0.7 + (p.v % 21) * 3.3) * [1, 1.51, 2.01, 4][i],
      t,
      0.07,
    ),
  );
  noise.gain.setTargetAtTime(p.boost ? 0.75 : p.v * 0.0015, t, 0.12);
}
function modal(title, html) {
  article.innerHTML = "<h2>" + title + "</h2>" + html;
  if (!dialog.open) dialog.showModal();
}
function notify(msg) {
  clearTimeout(timer);
  $("notice").textContent = msg;
  timer = setTimeout(() => ($("notice").textContent = ""), 4000);
}
function reset() {
  const c = connection;
  connection = null;
  c?.leave();
  state = null;
  signature = "";
  screen = "";
  keys = 0;
  sessionStorage.removeItem("race");
  dialog.close();
  article.replaceChildren();
  $("game").hidden = true;
  $("home").hidden = false;
  stop();
  engine();
}
$("close").onclick = $("exit").onclick = reset;
dialog.oncancel = reset;
$("play").onclick = () => $("quick").focus();
$("audio").onclick = () => {
  cfg.sound = !cfg.sound;
  save();
  if (cfg.sound) sound();
};
$("prev").onclick = () => {
  cfg.track = (cfg.track + 2) % 3;
  save();
};
$("next").onclick = $("track").onclick = () => {
  cfg.track = (cfg.track + 1) % 3;
  save();
};
$("garage").onclick = () => {
  modal(
    "Garage",
    cars
      .map(
        (c, i) =>
          '<button class="' +
          (cfg.car === i ? "selected" : "") +
          '"><em style="background:' +
          colors[i] +
          '"></em>' +
          c +
          (cfg.car === i ? " ✓" : "") +
          "</button>",
      )
      .join("") + "<p>Equal performance across all cars.</p>",
  );
  article.querySelectorAll("button").forEach(
    (b, i) =>
      (b.onclick = () => {
        cfg.car = i;
        save();
        $("garage").click();
      }),
  );
};
const hosted =
  location.origin === "https://vikas-road-rush.vikas-poddar-0987.chatgpt.site";
const http = !hosted && document.documentElement.dataset.sites;
const endpoint = hosted
  ? "wss://vikas-road-rush-production.up.railway.app/ws"
  : (location.protocol === "https:" ? "wss://" : "ws://") +
    location.host +
    "/ws";
localStorage.rushKey ??= crypto.randomUUID().replaceAll("-", "");
let currentTab = "Global",
  filterTrack = -1,
  byWins = false,
  page = 0,
  requestId = 0;
function account(action = "profile", key = localStorage.rushKey) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(endpoint);
    const timer = setTimeout(() => ws.close(), 9000);
    ws.onopen = () =>
      ws.send(
        JSON.stringify({
          action,
          key,
          confirm: action === "erase",
          name: cfg.name,
          track: filterTrack,
          byWins,
          page,
        }),
      );
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.error) reject(Error("Unable to load profile"));
      else resolve(m);
      ws.close();
    };
    ws.onclose = () => {
      clearTimeout(timer);
      reject(Error("Profile server unavailable"));
    };
  });
}
const formatTime = (t) => (t ? t.toFixed(3) + " s" : "—");
const stat = (label, value) =>
  "<div><strong>" + value + "</strong><small>" + label + "</small></div>";
const tabs = ["Global", "Profile", "History", "Sync"];
async function records(tab = "Global") {
  currentTab = tab;
  const id = ++requestId;
  modal(
    "Leaderboard",
    "<div class=tabs>" +
      tabs
        .map(
          (t) =>
            '<button data-tab="' +
            t +
            '" class="' +
            (t === tab ? "selected" : "") +
            '">' +
            t +
            "</button>",
        )
        .join("") +
      "</div><div id=panel role=status>Loading…</div>",
  );
  for (const b of article.querySelectorAll("[data-tab]"))
    b.onclick = () => {
      page = 0;
      records(b.dataset.tab);
    };
  const panel = $("panel");
  if (http) {
    panel.textContent = "Profiles require the Node service.";
    return;
  }
  try {
    let data = await account();
    if (data.missing) data = await account("save");
    if (!dialog.open || id !== requestId || !panel.isConnected) return;
    const { name, stats, best, history, board } = data;
    cfg.name = name;
    save();
    if (tab === "Global") {
      panel.innerHTML =
        '<div class=filters><select aria-label="Track" id=course>' +
        ["All tracks", ...tracks]
          .map((v, i) => '<option value="' + (i - 1) + '">' + v + "</option>")
          .join("") +
        '</select><select id=sort aria-label="Rank by"><option>Fastest</option><option>Most wins</option></select></div><div class="line heading"><span>#</span><span>Driver</span><span>Wins</span><span>Best</span></div>' +
        board
          .map(
            (p, i) =>
              '<div class="line ' +
              (p.mine ? "mine" : "") +
              '"><span>' +
              (i + 1) +
              "</span><span>" +
              p.name +
              (p.mine ? " · You" : "") +
              "</span><span>" +
              p.wins +
              "</span><span>" +
              formatTime(p.best) +
              "</span></div>",
          )
          .join("") +
        (board.length
          ? "<p>Top 25 drivers · Multiplayer wins only</p>"
          : "<p>No finishes yet. Set the first time!</p>");
      $("course").value = filterTrack;
      $("sort").selectedIndex = Number(byWins);
      $("course").onchange = () => {
        filterTrack = +$("course").value;
        records();
      };
      $("sort").onchange = () => {
        byWins = !!$("sort").selectedIndex;
        records();
      };
    } else if (tab === "Profile") {
      panel.innerHTML =
        "<h3 id=profileName>" +
        name +
        "</h3><div class=stats>" +
        stat("Races", stats.races) +
        stat("Wins", stats.wins) +
        stat("Hits", stats.hits) +
        "</div><small>Personal bests</small>" +
        tracks
          .map(
            (n, i) =>
              "<div class=row>" +
              n +
              "<span>" +
              formatTime(best.find((b) => b.track === i)?.best) +
              "</span></div>",
          )
          .join("") +
        "<p>Change your name in Settings. Use Sync to bring this profile to another device.</p>";
    } else if (tab === "History") {
      panel.innerHTML =
        history
          .map(
            (h) =>
              '<div class="row result"><div>' +
              tracks[h.track] +
              " · " +
              h.mode +
              "<br><small>" +
              new Date(h.stamp).toLocaleDateString() +
              " · " +
              cars[h.car] +
              " · " +
              h.hits +
              " hits</small></div><div>" +
              (h.win
                ? "WIN"
                : h.place
                  ? h.field === 1
                    ? "Solo"
                    : "#" + h.place + " / " + h.field
                  : "DNF") +
              "<br>" +
              formatTime(h.time) +
              "</div></div>",
          )
          .join("") +
        (history.length ? "" : "<p>Finish a race to see your history.</p>") +
        "<div class=tabs><button id=older " +
        ((page + 1) * 10 >= stats.races ? "disabled" : "") +
        ">Older</button><button id=newer " +
        (!page ? "disabled" : "") +
        ">Newer</button></div>";
      $("older").onclick = () => {
        page++;
        records(tab);
      };
      $("newer").onclick = () => {
        page--;
        records(tab);
      };
    } else {
      panel.innerHTML =
        '<h3>Play on another device</h3><p>Keep this key private. Anyone with it can use your profile. Save it before switching profiles or clearing browser data.</p><button id=reveal>Show my recovery key</button><div id=secret hidden><input id=myKey readonly aria-label="Your recovery key"><button id=copy>Copy key</button></div><label>Load another profile<input type=password autocomplete=off id=restoreKey placeholder="Paste recovery key"></label><p>Switching replaces the profile on this device. Race histories stay separate.</p><button id=restore class=primary>Load profile</button><p id=syncError></p><button id=erase>Delete current profile</button>';
      $("reveal").onclick = () => {
        $("secret").hidden = false;
        $("myKey").value = localStorage.rushKey;
        $("reveal").remove();
      };
      $("copy").onclick = async () => {
        try {
          await navigator.clipboard.writeText(localStorage.rushKey);
          $("copy").textContent = "Copied";
        } catch {
          $("myKey").select();
        }
      };
      $("erase").onclick = async () => {
        if (
          !confirm(
            "Permanently delete this profile, all race history and leaderboard entries? This cannot be undone.",
          )
        )
          return;
        try {
          if ((await account("erase")).deleted) {
            localStorage.rushKey = crypto.randomUUID().replaceAll("-", "");
            cfg.best = [];
            cfg.name = "Driver " + Math.floor(100 + Math.random() * 900);
            save();
            reset();
            notify("Profile deleted");
          }
        } catch {
          $("syncError").textContent =
            "Leave active races before deleting your profile.";
        }
      };
      $("restore").onclick = async () => {
        const key = $("restoreKey").value.trim().toLowerCase();
        try {
          if (!/^[a-f0-9]{32}$/.test(key)) throw Error("Enter a valid key.");
          const found = await account("profile", key);
          if (found.missing)
            throw Error("Unknown key. Check the original device.");
          if (!panel.isConnected || !dialog.open) return;
          localStorage.rushKey = key;
          cfg.name = found.name;
          cfg.best = [];
          save();
          records("Profile");
        } catch (e) {
          if ($("syncError")) $("syncError").textContent = e.message;
        }
      };
    }
  } catch (e) {
    panel.textContent = e.message;
  }
}
$("records").onclick = () => {
  page = 0;
  records();
};
$("controls").onclick = () =>
  modal(
    "Controls",
    [
      "Accelerate|W / ↑",
      "Steer|A D / ← →",
      "Brake|S / ↓",
      "Nitro|Space / Shift",
      "Pulse cannon|F",
      "Homing rocket|R",
      "Leave race|Esc",
    ]
      .map(
        (s) => "<div class=row>" + s.replace("|", "<span>") + "</span></div>",
      )
      .join("") +
      "<p>On touchscreens, hold Gas and steer with ◀ ▶. Steer into bends. Hold Pulse or Rocket to clear traffic and slow rivals ahead. Rockets track nearby rivals and take longer to reload. Nitro refills while released.</p>",
  );
$("settings").onclick = () => {
  modal(
    "Settings",
    '<label>Driver name<input id="driver" maxlength="16"></label><label>Graphics<select id="quality"><option>Auto</option><option>Low</option><option>High</option></select></label><label class=row>Reduced motion<input type=checkbox id="reduce"></label><label class=row>Engine audio<input type=checkbox id="music"></label><button id="apply" class=primary>Save</button>',
  );
  $("driver").value = cfg.name;
  $("quality").value = cfg.quality;
  $("reduce").checked = cfg.reduced;
  $("music").checked = cfg.sound;
  $("apply").onclick = () => {
    const name = $("driver").value.trim();
    if (!/^[a-zA-Z0-9 _-]{1,16}$/.test(name)) {
      $("driver").setCustomValidity("Use letters, numbers, spaces, - or _");
      $("driver").reportValidity();
      return;
    }
    Object.assign(cfg, {
      name,
      quality: $("quality").value,
      reduced: $("reduce").checked,
      sound: $("music").checked,
    });
    save();
    if (!http)
      account("save").catch(() =>
        notify("Profile sync failed. Try saving again."),
      );
    dialog.close();
  };
};
$("private").onclick = () => {
  modal(
    "Private lobby",
    "<small>" +
      tracks[cfg.track] +
      ' · 2–8 drivers</small><button id="create" class=primary>Create lobby</button><br><label>Invite code<input id="invite" autocomplete="off" maxlength="6" placeholder="Enter six characters"></label><button id="join">Join lobby</button>',
  );
  $("create").onclick = () => connect("private");
  $("join").onclick = () =>
    connect("join", $("invite").value.trim().toUpperCase());
};
$("quick").onclick = () => connect("quick");
$("solo").onclick = () => connect("solo");
function connect(mode, code, session) {
  if (connection) return;
  sound();
  modal("Connecting", "Contacting race server…");
  let initial = session || {
      mode,
      code,
      track: cfg.track,
      name: cfg.name,
      key: localStorage.rushKey,
      car: cfg.car,
    },
    ws,
    action = "",
    delay = 0;
  const c = (connection = {
    send(a) {
      if (a) action = a;
      send();
    },
    leave() {
      if (http && initial.token)
        post({ ...initial, action: "leave" }, true).catch(() => {});
      if (ws?.readyState === 1) ws.send(JSON.stringify({ action: "leave" }));
      ws?.close();
    },
  });
  function receive(m) {
    if (connection !== c || m.retry) return;
    if (m.error) {
      reset();
      notify(m.error);
      return;
    }
    if (m.token) {
      initial = { token: m.token, code: m.code, action: "resume" };
      sessionStorage.race = JSON.stringify(initial);
    }
    if (m.players) {
      delay = 0;
      $("notice").textContent = "";
      state = m;
      display();
    }
  }
  function send() {
    if (ws?.readyState === 1) {
      ws.send(JSON.stringify({ keys, action }));
      action = "";
    }
  }
  function retry() {
    if (connection !== c) return;
    notify("Reconnecting…");
    delay += 500;
    if (delay > 4500) {
      reset();
      notify("Race service unreachable");
    }
  }
  function open() {
    if (connection !== c) return;
    ws = new WebSocket(endpoint);
    ws.onopen = () => ws.send(JSON.stringify(initial));
    ws.onmessage = (e) => receive(JSON.parse(e.data));
    ws.onclose = () => {
      retry();
      setTimeout(open, Math.max(delay, 500));
    };
  }
  async function post(body, keepalive = false) {
    const res = await fetch("/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive,
      signal: AbortSignal.timeout(4500),
    });
    return res.json();
  }
  async function poll() {
    if (c !== connection) return;
    const a = action;
    action = "";
    try {
      const m = await post({ ...initial, keys, action: a || initial.action });
      if (m.retry) action = a;
      receive(m);
    } catch {
      retry();
    }
    setTimeout(poll, delay || (state?.phase === "race" ? 85 : 410));
  }
  if (http) poll();
  else open();
}
setInterval(() => connection?.send(""), 100);
function display() {
  const r = state,
    p = r.players.find((p) => p.id === r.you);
  if (!p) return;
  if (r.phase !== "race") {
    engine();
    stop();
    const waiting = r.phase === "waiting",
      quick = r.mode === "quick";
    const sig = JSON.stringify([
      r.phase,
      r.players.map((q) => [q.id, q.online, q.ready]),
      r.auto,
    ]);
    if (signature === sig) return;
    signature = sig;
    modal(
      waiting ? (quick ? "Matchmaking" : "Private lobby") : "Race results",
      "<small>" +
        tracks[r.track] +
        " · " +
        r.players.length +
        "/8 drivers</small>" +
        (waiting && !quick
          ? "<p>Invite code <strong>" + r.code + "</strong></p>"
          : "") +
        r.players
          .map(
            (q, i) =>
              "<div class=row>" +
              (waiting ? "" : i + 1 + ". ") +
              q.name +
              (q === p ? " (you)" : "") +
              "<span>" +
              (!q.online
                ? "Offline"
                : waiting
                  ? cars[q.car]
                  : q.ready
                    ? "Ready"
                    : q.finish
                      ? q.finish.toFixed(3) + " s"
                      : "DNF") +
              "</span></div>",
          )
          .join("") +
        (waiting
          ? quick
            ? "<p>" +
              (r.auto
                ? "Race starting shortly…"
                : "Searching for drivers on this track…") +
              "</p>"
            : r.players[0] === p
              ? "<button class=primary id=start " +
                (r.players.length < 2 ? "disabled" : "") +
                ">Start race</button>"
              : "<p>Waiting for host…</p>"
          : "<button class=primary id=again " +
            (p.ready ? "disabled" : "") +
            ">" +
            (p.ready ? "Waiting for drivers…" : "Rematch") +
            "</button>") +
        "<button id=back>Return to menu</button>",
    );
    $("back").onclick = reset;
    for (const a of ["start", "again"])
      if ($(a)) $(a).onclick = () => connection.send(a);
    return;
  }
  signature = "";
  dialog.close();
  $("home").hidden = true;
  $("game").hidden = false;
  if (p.finish && (!cfg.best[r.track] || cfg.best[r.track] > p.finish)) {
    cfg.best[r.track] = p.finish;
    save();
  }
  $("rank").innerHTML = r.players
    .map(
      (q, i) =>
        '<div style="color:' +
        (p === q ? "#ff802d" : "white") +
        '">' +
        (i + 1) +
        " · " +
        q.name +
        (q.finish ? " ✓" : "") +
        "</div>",
    )
    .join("");
  $("count").textContent = p.finish
    ? "FINISHED"
    : r.time < 0
      ? Math.ceil(-r.time)
      : r.time < 0.8
        ? "GO!"
        : "";
  $("distance").textContent = Math.max(0, Math.floor(p.d)) + " / 2800 M";
  $("speed").textContent = Math.round(p.v * 3.6);
  $("charge").style.setProperty("--n", p.n + "%");
  const delay = Math.max(0, p.cool - r.time);
  $("weapons").textContent =
    p.damage > r.time && r.time > 0
      ? "HIT!"
      : (delay > 0 && r.time > 0
          ? "Reload " + delay.toFixed(1) + "s"
          : "F · Pulse   /   R · Rocket") +
        "   ·   " +
        p.hits +
        " hits";
  $("game").classList.toggle(
    "damage",
    p.damage > r.time && r.time > 0 && !cfg.reduced,
  );
  if (p.fired && p.fired !== lastShot && cfg.sound && audio) {
    const osc = audio.createOscillator(),
      env = audio.createGain(),
      t = audio.currentTime;
    osc.frequency.setValueAtTime(780, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.17);
    env.gain.setValueAtTime(0.09, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(env);
    env.connect(audio.destination);
    osc.start();
    osc.stop(t + 0.2);
  }
  lastShot = p.fired;
  engine(p);
  try {
    render(r, p, cfg);
  } catch (e) {
    console.error(e);
    reset();
    notify("WebGL 2 required. Enable graphics acceleration.");
  }
}
const map = {
  ArrowUp: 1,
  KeyW: 1,
  KeyF: 32,
  KeyR: 64,
  ArrowDown: 2,
  KeyS: 2,
  ArrowLeft: 4,
  KeyA: 4,
  ArrowRight: 8,
  KeyD: 8,
  Space: 16,
  ShiftLeft: 16,
  ShiftRight: 16,
};
function input(k, down) {
  keys = down ? keys | k : keys & ~k;
  connection?.send("");
}
window.onkeydown = (e) => {
  if (state?.phase === "race") {
    if (e.code === "Escape") reset();
    else if (map[e.code]) {
      e.preventDefault();
      if (!e.repeat) input(map[e.code], true);
    }
  }
};
window.onkeyup = (e) => {
  if (map[e.code]) input(map[e.code], false);
};
window.onblur = () => (keys = 0);
for (const b of document.querySelectorAll("[data-key]")) {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId);
    input(+b.dataset.key, true);
  };
  b.onlostpointercapture = () => input(+b.dataset.key, false);
}
if (sessionStorage.race) connect(null, null, JSON.parse(sessionStorage.race));
