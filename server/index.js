import http from "node:http";
import { readFile } from "node:fs/promises";
import { WebSocketServer } from "ws";
import { room, join, act, advance, view } from "../race.js";
const rooms = new Map(),
  sockets = new Map();
const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  const path = req.url.split("?")[0];
  if (path === "/api/health")
    return res
      .writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify({ ok: true, rooms: rooms.size }));
  const file = path === "/" ? "index.html" : path.slice(1);
  if (!/^[\w.-]+\.(js|css|html|webp|woff2)$/.test(file))
    return res.writeHead(404).end();
  try {
    const data = await readFile("dist/client/" + file);
    res
      .writeHead(200, {
        "Content-Type": {
          js: "text/javascript",
          css: "text/css",
          html: "text/html",
          webp: "image/webp",
          woff2: "font/woff2",
        }[file.split(".").pop()],
      })
      .end(data);
  } catch {
    res.writeHead(404).end();
  }
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 768 });
server.on("upgrade", (req, s, h) => {
  if (
    req.url != "/ws" ||
    wss.clients.size >= 800 ||
    ![
      "https://" + req.headers.host,
      "http://" + req.headers.host,
      process.env.SITE_ORIGIN || "-",
    ].includes(req.headers.origin)
  )
    return s.destroy();
  wss.handleUpgrade(req, s, h, (ws) => wss.emit("connection", ws));
});
wss.on("connection", (ws) => {
  let r,
    token,
    count = 0,
    last = Date.now(),
    seen = last;
  const timer = setInterval(() => {
    if (Date.now() - seen > 8000) ws.terminate();
  }, 3000);
  ws.on("error", () => ws.terminate());
  ws.on("close", () => {
    clearInterval(timer);
    if (sockets.get(token) === ws) sockets.delete(token);
  });
  ws.on("message", (raw) => {
    const now = (seen = Date.now());
    if (now - last > 1000) {
      last = now;
      count = 0;
    }
    if (++count > 60) return ws.close(1008);
    try {
      const m = JSON.parse(raw);
      if (!r) {
        if (m.action === "resume") {
          r = rooms.get(m.code);
          token = m.token;
          if (!r?.players.some((p) => p.token === token)) throw Error();
        } else {
          if (
            !["quick", "private", "join", "solo"].includes(m.mode) ||
            ![0, 1, 2].includes(m.track)
          )
            throw Error();
          r =
            m.mode === "join"
              ? rooms.get(m.code)
              : m.mode === "quick"
                ? [...rooms.values()].find(
                    (a) =>
                      a.mode === "quick" &&
                      a.phase === "waiting" &&
                      a.track === m.track,
                  )
                : null;
          if (!r) {
            if (m.mode === "join" || rooms.size >= 300) throw Error();
            r = room(m.mode, m.track, now);
            do {
              r.code = crypto.randomUUID().slice(0, 6).toUpperCase();
            } while (rooms.has(r.code));
            rooms.set(r.code, r);
          }
          token = crypto.randomUUID();
          join(r, token, m.name, m.car, now);
        }
        sockets.get(token)?.terminate();
        sockets.set(token, ws);
        ws.send(JSON.stringify({ token, code: r.code }));
      }
      if (sockets.get(token) !== ws) return;
      act(r, token, m, now);
      if (m.action === "leave") ws.close();
    } catch {
      ws.send(
        JSON.stringify({
          error: "Invalid request, full lobby or expired code",
        }),
      );
      ws.close(1008);
    }
  });
});
setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    advance(r, now);
    if (!r.players.length) rooms.delete(code);
    for (const p of r.players) {
      const ws = sockets.get(p.token);
      if (ws?.readyState === 1 && ws.bufferedAmount < 16384)
        ws.send(JSON.stringify(view(r, p.token, now)));
    }
  }
}, 50);
server.listen(
  Number(
    process.argv.includes("--port")
      ? process.argv[process.argv.indexOf("--port") + 1]
      : process.env.PORT || 3000,
  ),
  process.argv.includes("--host")
    ? process.argv[process.argv.indexOf("--host") + 1]
    : "0.0.0.0",
);
