export const length = 2800,
  lanes = [-6, -2, 2, 6];
export function traffic(t) {
  return Array.from({ length: 36 }, (_, i) => ({
    x: lanes[(i * 7 + Math.floor(i / 4)) % 4] + 0.45 * Math.sin(t + i),
    d: 100 + 76 * i + t * (19 + ((i * 13) % 15)),
  }));
}
export function room(mode, track, now) {
  return {
    mode,
    track,
    players: [],
    phase: "waiting",
    last: now,
    start: 0,
    round: 1,
  };
}
export function join(r, token, name, car, now) {
  if (
    r.phase !== "waiting" ||
    r.players.length >= 8 ||
    r.players.some((p) => p.token === token)
  )
    throw Error("Unavailable lobby");
  if (
    !/^[a-zA-Z0-9 _-]{1,16}$/.test(name) ||
    typeof name !== "string" ||
    !name.trim() ||
    ![0, 1, 2].includes(car)
  )
    throw Error("Check driver name and car");
  let id = 0;
  while (r.players.some((p) => p.id === id)) id++;
  r.players.push({ id, token, name, car, seen: now, keys: 0 });
  if (r.mode === "solo" || r.players.length === 8) start(r, now);
  else if (r.mode === "quick" && r.players.length === 2) r.auto = now + 5000;
}
function start(r, now) {
  r.phase = "race";
  r.start = now + 3000;
  r.last = r.start;
  r.players.forEach((p, i) =>
    Object.assign(p, {
      x: lanes[i % 4],
      d: i < 4 ? 0 : -7,
      v: 0,
      n: 100,
      boost: false,
      hit: 0,
      finish: 0,
      ready: false,
      keys: 0,
    }),
  );
}
export function act(r, token, m, now) {
  const p = r.players.find((p) => p.token === token);
  if (!p) throw Error("Session expired");
  p.seen = now;
  if (m.action === "leave") r.players.splice(r.players.indexOf(p), 1);
  if (
    m.action === "start" &&
    p === r.players[0] &&
    r.players.length >= 2 &&
    r.phase === "waiting"
  )
    start(r, now);
  if (m.action === "again" && r.phase === "results") {
    p.ready = true;
    if (
      r.players.every((q) => q.ready) &&
      (r.players.length >= 2 || r.mode === "solo")
    ) {
      r.round++;
      start(r, now);
    }
  }
  if (Number.isInteger(m.keys) && m.keys >= 0 && m.keys <= 31) p.keys = m.keys;
}
export function advance(r, now) {
  r.players = r.players.filter((p) => now - p.seen < 25000);
  if (r.players.length < 2) r.auto = 0;
  if (r.phase === "waiting" && r.auto && now >= r.auto) start(r, now);
  if (r.phase !== "race") return;
  r.last = Math.max(r.last, now - 2000);
  while (r.last < now) {
    let dt = Math.min(now - r.last, 25) / 1000;
    r.last += dt * 1000;
    const t = (r.last - r.start) / 1000,
      cars = traffic(t);
    for (const p of r.players) {
      if (p.finish) continue;
      const k = r.last - p.seen > 1000 ? 0 : p.keys;
      p.boost = !!(k & 16) && p.n > 1 && p.v > 5;
      p.n = Math.min(
        100,
        Math.max(0, p.n + dt * (p.boost ? -24 : k & 16 ? 0 : 5)),
      );
      p.v = Math.max(
        0,
        Math.min(
          107,
          p.v +
            dt *
              ((k & 2 ? -36 : k & 1 ? 21 : -9) +
                (p.boost ? 28 : 0) -
                p.v * 0.25),
        ),
      );
      p.x += dt * ((k & 8 ? 1 : 0) - (k & 4 ? 1 : 0)) * Math.min(9, p.v * 0.75);
      if (Math.abs(p.x) > 7.95) {
        p.x = Math.sign(p.x) * 7.95;
        p.v *= 1 - 1.3 * dt;
      }
      p.d += dt * p.v;
      if (p.d >= length) {
        p.finish = t - (p.d - length) / p.v;
        p.d = length;
        p.v = 0;
        p.boost = false;
        continue;
      }
      if (
        t > p.hit &&
        cars.some(
          (c) => Math.abs(p.x - c.x) < 1.85 && Math.abs(p.d - c.d) < 4.2,
        )
      ) {
        p.v *= 0.48;
        p.hit = t + 1.2;
      }
      for (const q of r.players)
        if (
          q.id < p.id &&
          !q.finish &&
          Math.abs(p.x - q.x) < 1.95 &&
          Math.abs(p.d - q.d) < 4.4 &&
          t > q.hit &&
          t > p.hit
        ) {
          const rear = p.d < q.d ? p : q;
          rear.v *= 0.65;
          q.hit = p.hit = t + 0.8;
        }
    }
    if (t >= 120 || r.players.every((p) => p.finish)) {
      r.phase = "results";
      break;
    }
  }
}
export function view(r, token, now) {
  const { players, ...data } = r;
  return {
    ...data,
    time: (now - r.start) / 1000,
    you: players.find((p) => p.token === token)?.id,
    players: players
      .map(({ token, keys, seen, ...p }) => ({
        ...p,
        online: now - seen < 2500,
      }))
      .sort(
        (a, b) =>
          (a.finish || Infinity) - (b.finish || Infinity) ||
          b.d - a.d ||
          a.id - b.id,
      ),
  };
}
