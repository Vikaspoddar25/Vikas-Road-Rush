import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";

export function identity(key) {
  if (typeof key !== "string" || !/^[a-f0-9]{32}$/.test(key))
    throw Error("Invalid profile key");
  return createHash("sha256").update(key).digest("hex");
}
export function profiles(path) {
  if (!path) {
    const dir =
      process.env.RAILWAY_VOLUME_MOUNT_PATH ||
      process.env.RUSH_DATA ||
      "./data";
    if (
      process.env.RAILWAY_SERVICE_ID &&
      !process.env.RAILWAY_VOLUME_MOUNT_PATH
    )
      throw Error("Persistent volume required");
    mkdirSync(dir, { recursive: true });
    path = dir + "/race.sqlite";
  }
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON;PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS driver(id TEXT PRIMARY KEY,name TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS result(
 race TEXT,driver TEXT REFERENCES driver(id) ON DELETE CASCADE,stamp INTEGER,track INTEGER,mode TEXT,car INTEGER,place INTEGER,field INTEGER,time REAL,hits INTEGER,win INTEGER,PRIMARY KEY(race,driver));
 CREATE INDEX IF NOT EXISTS recent ON result(driver,stamp DESC);
 CREATE INDEX IF NOT EXISTS times ON result(track,time);`);
  const query = (sql, ...args) => db.prepare(sql).all(...args);
  const save = (id, name) => {
    if (
      typeof name !== "string" ||
      !/^[a-zA-Z0-9 _-]{1,16}$/.test(name) ||
      !name.trim()
    )
      throw Error("Invalid name");
    db.prepare(
      "INSERT INTO driver VALUES (?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name",
    ).run(id, name);
  };
  return {
    save,
    close: () => db.close(),
    record(id, race, room, p, place) {
      db.prepare(
        "INSERT OR IGNORE INTO result VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      ).run(
        race,
        id,
        Date.now(),
        room.track,
        room.mode,
        p.car,
        p.finish ? place : null,
        room.field,
        p.finish || null,
        p.hits,
        Number(!!p.finish && place === 1 && room.field > 1),
      );
    },
    read(m) {
      const id = identity(m.key);
      if (m.action === "erase" && m.confirm === true) {
        db.prepare("DELETE FROM driver WHERE id=?").run(id);
        return { deleted: true };
      }
      if (m.action === "save") save(id, m.name);
      const driver = query("SELECT name FROM driver WHERE id=?", id)[0];
      if (!driver) return { missing: true };
      const track = [0, 1, 2].includes(m.track) ? m.track : -1;
      const page =
        Number.isInteger(m.page) && m.page >= 0 && m.page < 1e6 ? m.page : 0;
      const board = query(
        `SELECT name,driver=? AS mine,sum(win) wins,min(time) best,count(*) races FROM result JOIN driver ON driver.id=result.driver
 WHERE time IS NOT NULL AND (?=-1 OR track=?) GROUP BY result.driver ORDER BY ${m.byWins ? "wins DESC,best" : "best,wins DESC"},name,result.driver LIMIT 25`,
        id,
        track,
        track,
      );
      const history = query(
        "SELECT stamp,track,mode,car,place,field,time,hits,win FROM result WHERE driver=? ORDER BY stamp DESC LIMIT 10 OFFSET ?",
        id,
        page * 10,
      );
      const best = query(
        "SELECT track,min(time) best FROM result WHERE driver=? GROUP BY track",
        id,
      );
      const stats = query(
        "SELECT count(*) races,coalesce(sum(win),0) wins,min(time) best,coalesce(sum(hits),0) hits FROM result WHERE driver=?",
        id,
      )[0];
      return { ...driver, stats, best, history, board };
    },
  };
}
