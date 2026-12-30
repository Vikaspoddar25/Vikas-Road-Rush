# VIKAS ROAD RUSH

Run with Node 24, npm ci, npm run build and npm start. Visit http://localhost:3000 with WebGL 2 enabled. Open a private lobby, enter its code on a second device and have the host start. Quick Race groups drivers by track. A solo run uses the same rules. Records and preferences stay on this device.

Use WASD or arrows, Space or Shift for nitro, and Esc to leave. Hold the on-screen buttons on mobile. Reduced motion disables camera shake, streaks and speed zoom. The adaptive resolution controller targets 60 fps. Actual frame rate depends on the device.

## Multiplayer

The Node server runs 20 snapshots per second and integrates in steps of up to 25 ms. Clients submit a five-bit control mask. The server decides movement, traffic and player collisions, countdowns, results and unanimous rematches. Inputs expire after one second. A tab-scoped bearer token allows reconnect for 25 seconds. The two-minute limit marks incomplete runs DNF.

Run npm test for simulation, SQLite adapter and real-time two-client WebSocket tests. Run npx playwright install chromium then npx playwright test for desktop and mobile browser contexts. The GitHub workflow runs both suites and uploads screenshots.

## Hosting

Use the included Dockerfile for a single persistent Node service with TLS termination, forwarded original Host, WebSocket upgrade at /ws and GET /api/health. Set PORT as needed. Rooms live in memory and reset on restart. Do not scale across independent processes without shared room ownership. Apply edge rate limits before opening public access. To activate Actions deployment configure the production secret NODE_DEPLOY_HOOK with an HTTPS deployment hook for this repository and set the repository variable NODE_DEPLOY_ENABLED to true. Verify the resulting rollout at the host.

ChatGPT Sites runs a separate Cloudflare Worker build, embedding assets and using the D1 DB binding and drizzle migration. This version uses same-origin HTTP polling with optimistic concurrency and the same authoritative race module. It has higher potential input latency and database cost than the Node version. These deployments do not share rooms. D1 stores temporary room and reconnect data. Expired rows are pruned on room creation. No third-party analytics.

Artwork generated for this project. Models, environment, engine synthesis and effects are procedural. Fontsource Anton and Barlow Condensed use the SIL Open Font License.
