import { room, join, advance, act, view } from "./race.js";
export async function requestRoom(db, m) {
  const create = ["private", "quick", "solo"].includes(m.mode);
  if (create && ![0, 1, 2].includes(m.track)) throw Error("Invalid track");
  const token = m.mode ? crypto.randomUUID() : m.token;
  if (typeof token !== "string" || token.length !== 36)
    throw Error("Invalid session");
  if (m.mode && !create && m.mode !== "join") throw Error("Invalid mode");
  if (create)
    await db
      .prepare("DELETE FROM rooms WHERE updated<?")
      .bind(Date.now() - 30000)
      .run();
  for (let i = 0; i < 10; i++) {
    const now = Date.now();
    const row =
      m.mode === "quick"
        ? await db
            .prepare("SELECT * FROM rooms WHERE queue=?")
            .bind(m.track)
            .first()
        : create
          ? null
          : await db
              .prepare("SELECT * FROM rooms WHERE code=?")
              .bind(m.code)
              .first();
    if (!row && !create) throw Error("Lobby unavailable");
    const r = row ? JSON.parse(row.state) : room(m.mode, m.track, now);
    if (!row) r.code = crypto.randomUUID().slice(0, 6).toUpperCase();
    advance(r, now);
    if (m.mode) join(r, token, m.name, m.car, now);
    else act(r, token, m, now);
    const queue = r.phase === "waiting" && r.mode === "quick" ? r.track : null;
    const result = !row
      ? await db
          .prepare("INSERT OR IGNORE INTO rooms VALUES(?,?,0,?,?)")
          .bind(r.code, JSON.stringify(r), now, queue)
          .run()
      : !r.players.length
        ? await db
            .prepare("DELETE FROM rooms WHERE code=? AND version=?")
            .bind(r.code, row.version)
            .run()
        : await db
            .prepare(
              "UPDATE rooms SET state=?,version=version+1,updated=?,queue=? WHERE code=? AND version=?",
            )
            .bind(JSON.stringify(r), now, queue, r.code, row.version)
            .run();
    if (result.meta.changes) return { ...view(r, token, now), token };
  }
  return { retry: true };
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (
      url.pathname === "/sync" &&
      req.method === "POST" &&
      url.hostname === "127.0.0.1"
    ) {
      if (
        req.headers.get("origin") !== url.origin ||
        req.headers.get("content-type") !== "application/json" ||
        Number(req.headers.get("content-length") || 1000) > 768
      )
        return new Response(null, { status: 403 });
      try {
        return Response.json(await requestRoom(env.DB, await req.json()));
      } catch (e) {
        return Response.json({
          error: /^(Invalid|Check|Lobby|Session|Unavailable)/.test(e.message)
            ? e.message
            : "Race service unavailable",
        });
      }
    }
    const asset =
      ASSETS[url.pathname === "/" ? "index.html" : url.pathname.slice(1)];
    if (!Array.isArray(asset)) return new Response("Missing", { status: 404 });
    return new Response(
      Uint8Array.from(atob(asset[1]), (c) => c.charCodeAt(0)),
      { headers: { "Content-Type": asset[0] } },
    );
  },
};
