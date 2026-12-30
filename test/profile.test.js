import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as path } from "node:path";
import { identity, profiles } from "../server/profiles.js";
import { join, room, act, advance, view } from "../race.js";
test("profiles survive restart, protect private history and count wins once", (t) => {
  const dir = mkdtempSync(path(tmpdir(), "rush-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = path(dir, "profiles.sqlite");
  let db = profiles(file);
  const key = crypto.randomUUID().replaceAll("-", ""),
    id = identity(key);
  assert.throws(() => identity("invalid"));
  db.save(id, "First");
  assert.throws(() => db.save(id, "<img>"));
  const p = { finish: 44.3, hits: 3, car: 1 };
  const r = { track: 0, mode: "private", field: 2 };
  for (let i = 0; i < 2; i++) db.record(id, "a", r, p, 1);
  db.record(
    id,
    "b",
    { ...r, field: 1, mode: "solo", track: 1 },
    { ...p, finish: 40 },
    1,
  );
  db.record(id, "c", r, { ...p, finish: 0 }, 0);
  db.close();
  db = profiles(file);
  const result = db.read({ key });
  assert.deepEqual(
    { ...result.stats },
    { wins: 1, races: 3, hits: 9, best: 40 },
  );
  assert.equal(result.history.length, 3);
  assert.equal(result.board[0].wins, 1);
  const other = crypto.randomUUID().replaceAll("-", "");
  assert.equal(db.read({ key: other }).missing, true);
  const second = db.read({
    action: "save",
    key: other,
    name: "Second",
    track: 0,
  });
  assert.equal(second.board[0].best, 44.3);
  assert.equal(second.history.length, 0);
  assert(!JSON.stringify(second).includes(id));
  db.close();
});
test("turns, cooldown, rocket targeting and pulse clearing traffic", () => {
  const r = room("private", 0, 0);
  join(r, "a", "A", 0, 0);
  join(r, "b", "B", 1, 0);
  act(r, "a", { action: "start" }, 0);
  const [p, q] = r.players;
  q.d = 25;
  q.x = -4;
  q.v = 65;
  act(r, "a", { keys: 65 }, 3000);
  advance(r, 3520);
  assert.equal(p.hits, 1);
  assert(q.v < 40);
  assert.equal(r.shots.length, 0);
  assert.equal(p.cool, 3.525);
  p.d = 100;
  p.v = 70;
  p.x = 0;
  act(r, "a", { keys: 1 }, 3520);
  advance(r, 3700);
  assert(p.x > 0);
  const s = room("solo", 0, 0);
  join(s, "player", "Pulse", 0, 0);
  act(s, "player", { keys: 32 }, 3000);
  advance(s, 3700);
  assert(s.cleared.includes(0));
  assert(!JSON.stringify(view(s, "player", 3700)).includes('"token"'));
});
