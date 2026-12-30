import test from "node:test";
import assert from "node:assert/strict";
import { room, join, act, advance, view, traffic } from "../race.js";
import { WebSocket } from "ws";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { requestRoom } from "../worker.js";

test("capacity, names, forged inputs, countdown, privacy and authoritative collisions", () => {
  const r = room("private", 0, 0);
  assert.throws(() => join(r, "id", "<img>", 1, 0));
  for (let i = 0; i < 8; i++) join(r, "secret" + i, "Driver", 0, 0);
  assert.throws(() => join(r, "9", "Excess", 0, 0));
  act(r, "secret1", { keys: 300, d: 2800, finish: 1 }, 1);
  advance(r, 2900);
  assert.equal(r.players[1].d, 0);
  assert.equal(r.players[1].keys, 0);
  assert(!JSON.stringify(view(r, "secret0", 3000)).includes("secret"));
  const p = r.players[0];
  p.v = 70;
  p.d = traffic(0)[0].d;
  advance(r, 3025);
  assert(p.v < 40);
});
test("Sites SQL matchmaking, token isolation and full race", async (t) => {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync("drizzle/0000_rooms.sql", "utf8"));
  const db = {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      return {
        bind(...args) {
          return {
            first: () => stmt.get(...args),
            run: () => ({ meta: stmt.run(...args) }),
          };
        },
      };
    },
  };
  const req = { mode: "quick", name: "One", track: 1, car: 2 };
  const a = await requestRoom(db, req),
    b = await requestRoom(db, { ...req, name: "Two" });
  assert.equal(a.code, b.code);
  assert.notEqual(a.token, b.token);
  await assert.rejects(
    requestRoom(db, { code: a.code, token: crypto.randomUUID() }),
  );
  const c = await requestRoom(db, {
    code: a.code,
    token: a.token,
    action: "start",
  });
  assert.equal(c.phase, "race");
  let x, y;
  for (let tick = 0; tick < 650; tick++) {
    now += 125;
    [x, y] = await Promise.all(
      [a, b].map((p) =>
        requestRoom(db, { code: p.code, token: p.token, keys: 1 }),
      ),
    );
    if (x.phase === "results" && y.phase === "results") break;
  }
  assert.equal(x.phase, "results");
  assert.deepEqual(x.players, y.players);
  assert(x.players.every((p) => p.finish && p.d === 2800));
  sqlite.close();
});
test(
  "two WebSocket clients join, reconnect, finish and rematch",
  { timeout: 125000 },
  async (t) => {
    const port = 31000 + Math.floor(Math.random() * 10000);
    const proc = spawn(process.execPath, ["server/index.js"], {
      env: { ...process.env, PORT: String(port) },
      stdio: "inherit",
    });
    t.after(() => proc.kill());
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        if ((await fetch("http://127.0.0.1:" + port + "/api/health")).ok) break;
      } catch {}
      await wait(100);
    }
    const url = "ws://127.0.0.1:" + port + "/ws";
    const bad = new WebSocket(url, { origin: "https://invalid.example" });
    await new Promise((resolve) => bad.on("error", resolve));
    const client = async (initial) => {
      const ws = new WebSocket(url, { origin: "http://127.0.0.1:" + port });
      const obj = { ws, send: (m) => ws.send(JSON.stringify(m)) };
      await new Promise((resolve, reject) => {
        ws.on("error", reject);
        ws.on("open", () => obj.send(initial));
        ws.on("message", (raw) => {
          const m = JSON.parse(raw);
          if (m.error) return reject(Error(m.error));
          if (m.token) obj.session = m;
          else {
            obj.state = m;
            resolve();
          }
        });
      });
      return obj;
    };
    const a = await client({ mode: "private", name: "A", track: 0, car: 0 });
    let b = await client({
      mode: "join",
      code: a.session.code,
      name: "B",
      track: 0,
      car: 1,
    });
    b.ws.close();
    b = await client({ ...b.session, action: "resume" });
    assert.equal(b.state.players.length, 2);
    b.send({ action: "start" });
    await wait(100);
    assert.equal(b.state.phase, "waiting");
    a.send({ action: "start" });
    while (a.state.phase !== "results" || b.state.phase !== "results") {
      a.send({ keys: 17 });
      b.send({ keys: 1 });
      await wait(150);
    }
    const results = (c) => c.state.players.map((p) => [p.name, p.finish]);
    assert.deepEqual(results(a), results(b));
    assert(a.state.players.every((p) => p.finish > 25 && p.d === 2800));
    console.log("Both clients report", results(a));
    for (const c of [a, b]) c.send({ action: "again" });
    await wait(200);
    assert.equal(b.state.round, 2);
    a.ws.close();
    b.ws.close();
  },
);
