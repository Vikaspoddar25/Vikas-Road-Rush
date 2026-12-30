export const length = 2800,
  lanes = [-6, -2, 2, 6];
export const bend = (d, track) => Math.sin(d * 0.014 + track * 2);
export function traffic(t) {
  return Array.from({ length: 36 }, (_, i) => ({
    id: i,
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
  r.field = r.players.length;
  r.finished = 0;
  r.shots = [];
  r.cleared = [];
  r.bursts = [];
  r.start = now + 3000;
  r.last = r.start;
  r.players.forEach((p, i) =>
    Object.assign(p, {
      id: i,
      x: lanes[i % 4],
      d: i < 4 ? 0 : -7,
      v: 0,
      n: 100,
      boost: false,
      hit: 0,
      finish: 0,
      ready: false,
      place: 0,
      hits: 0,
      cool: 0,
      damage: 0,
      fired: 0,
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
  if (Number.isInteger(m.keys) && m.keys >= 0 && m.keys <= 127) p.keys = m.keys;
}
function combat(r, t, dt, cars) {
  r.bursts = r.bursts.filter((b) => b.end > t);
  r.shots = r.shots.filter((s) => {
    const owner = r.players.find((p) => p.id === s.owner);
    if (!owner || t > s.until) return false;
    if (s.rocket) {
      const target = r.players
        .filter(
          (p) =>
            p !== owner &&
            !p.finish &&
            p.d > s.d &&
            p.d - s.d < 110 &&
            Math.abs(p.x - s.x) < 6,
        )
        .sort((a, b) => a.d - b.d)[0];
      if (target) s.x += Math.max(-dt * 18, Math.min(dt * 18, target.x - s.x));
    }
    const previous = s.d;
    s.d += dt * (s.rocket ? 146 : 198);
    const touches = (p) =>
      p.d >= previous - 1.7 &&
      p.d <= s.d + 1.7 &&
      Math.abs(s.x - p.x) < (s.rocket ? 1.6 : 1.15);
    const rival = r.players.find((p) => p !== owner && !p.finish && touches(p));
    const car = cars.find((c) => !r.cleared.includes(c.id) && touches(c));
    if (!rival && !car) return true;
    if (rival) {
      if (rival.damage > t) return false;
      rival.v *= s.rocket ? 0.52 : 0.78;
      rival.damage = t + 0.85;
    } else r.cleared.push(car.id);
    owner.hits++;
    r.bursts.push({ x: s.x, d: s.d, end: t + 0.38 });
    return false;
  });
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
    combat(r, t, dt, cars);
    for (const p of r.players) {
      if (p.finish) continue;
      const k = r.last - p.seen > 1000 ? 0 : p.keys;
      if (k & 96 && t >= p.cool) {
        const rocket = !!(k & 64);
        r.shots.push({
          x: p.x,
          d: p.d + 2.4,
          owner: p.id,
          rocket,
          until: t + (rocket ? 1.45 : 0.85),
        });
        p.cool = t + (rocket ? 3.5 : 0.55);
        p.fired = t;
      }
      // The outside force scales with the square of the speed.
      p.x += dt * bend(p.d, r.track) * p.v * p.v * 0.00024;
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
          (c) =>
            !r.cleared.includes(c.id) &&
            Math.abs(p.x - c.x) < 1.85 &&
            Math.abs(p.d - c.d) < 4.2,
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
    for (const p of r.players
      .filter((p) => p.finish && !p.place)
      .sort((a, b) => a.finish - b.finish))
      p.place = ++r.finished;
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
