import { build } from "esbuild";
import { mkdir, copyFile, readFile, writeFile, cp } from "node:fs/promises";
const dir = "dist/client/";
await mkdir(dir, { recursive: true });
await cp(".openai", "dist/.openai", { recursive: true });
await cp("drizzle", "dist/drizzle", { recursive: true });
for (const f of ["index.html", "main.css", "cover.webp"])
  await copyFile(f, dir + f);
for (const [font, w, out] of [
  ["anton", 400, "anton"],
  ["barlow-condensed", 700, "barlow"],
])
  await copyFile(
    "node_modules/@fontsource/" +
      font +
      "/files/" +
      font +
      "-latin-" +
      w +
      "-normal.woff2",
    dir + out + ".woff2",
  );
await build({
  entryPoints: ["main.js"],
  bundle: true,
  format: "esm",
  minify: true,
  outfile: dir + "main.js",
});
const assets = {};
for (const [f, type] of Object.entries({
  "main.js": "text/javascript",
  "main.css": "text/css",
  "cover.webp": "image/webp",
  "index.html": "text/html",
  "barlow.woff2": "font/woff2",
  "anton.woff2": "font/woff2",
})) {
  let bytes = await readFile(dir + f);
  if (f === "index.html")
    bytes = Buffer.from(
      bytes.toString().replace("<html ", '<html data-sites="true" '),
    );
  assets[f] = [type, bytes.toString("base64")];
}
await build({
  entryPoints: ["worker.js"],
  bundle: true,
  format: "esm",
  outfile: "dist/server/index.js",
  banner: { js: "const ASSETS=" + JSON.stringify(assets) + ";" },
});
