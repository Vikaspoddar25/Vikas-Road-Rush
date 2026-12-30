// Run the built Worker unchanged against a SQLite implementation of D1's statement API.
import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "../dist/server/index.js";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("drizzle/0000_rooms.sql", "utf8"));
const DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    return {
      bind(...args) {
        return {
          first: () => statement.get(...args),
          run: () => ({ meta: statement.run(...args) }),
        };
      },
    };
  },
};
http
  .createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = new Request("http://" + req.headers.host + req.url, {
      method: req.method,
      headers: req.headers,
      body: chunks.length ? Buffer.concat(chunks) : undefined,
    });
    const response = await worker.fetch(request, { DB });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  })
  .listen(3000, "127.0.0.1");
