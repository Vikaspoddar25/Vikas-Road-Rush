# VIKAS ROAD RUSH

Run with Node 24, npm ci, npm run build and npm start. Visit http://localhost:3000 with WebGL 2 enabled. Open a private lobby, enter its code on a second device and have the host start. Quick Race groups drivers by track. A solo run uses the same rules. Records and preferences stay on this device.

Use WASD or arrows, Space or Shift for nitro, and Esc to leave. Hold the on-screen buttons on mobile. Reduced motion disables camera shake, streaks and speed zoom. The adaptive resolution controller targets 60 fps. Actual frame rate depends on the device.

## Multiplayer

The Node server runs 20 snapshots per second and integrates in steps of up to 25 ms. Clients submit a seven-bit control mask. The server decides movement, traffic and player collisions, countdowns, results and unanimous rematches. Inputs expire after one second. A tab-scoped bearer token allows reconnect for 25 seconds. The two-minute limit marks incomplete runs DNF.

Run npm test for simulation, SQLite adapter and real-time two-client WebSocket tests. Run npx playwright install chromium then npx playwright test for desktop and mobile browser contexts. The GitHub workflow runs both suites and uploads screenshots.

## Hosting

Use the included Dockerfile for a single persistent Node service with TLS termination, forwarded original Host, WebSocket upgrade at /ws and GET /api/health. Set PORT as needed. Rooms live in memory and reset on restart. Do not scale across independent processes without shared room ownership. Apply edge rate limits before opening public access. To activate Actions deployment configure the production secret NODE_DEPLOY_HOOK with an HTTPS deployment hook for this repository and set the repository variable NODE_DEPLOY_ENABLED to true. Verify the resulting rollout at the host.

The public [ChatGPT Site](https://vikas-road-rush.vikas-poddar-0987.chatgpt.site) serves the game assets. Its browser clients use the same secure Railway WebSocket service as the [Node deployment](https://vikas-road-rush-production.up.railway.app). Railway tracks main. Set SITE_ORIGIN to the exact Sites origin. GitHub Actions tests both transports and performs an additional hosted private race on main. To run just the hosted test use HOSTED_URL=https://vikas-road-rush.vikas-poddar-0987.chatgpt.site npx playwright test.

The alternate D1 polling adapter is restricted to local simulation in the Worker and uses optimistic concurrency. The public site does not write race sessions to D1. No third-party analytics.

Artwork generated for this project. Models, environment, engine synthesis and effects are procedural. Fontsource Anton and Barlow Condensed use the SIL Open Font License.

## Profiles, bends and weapons

The public leaderboard lists the 25 fastest drivers or top multiplayer winners. Filter by course. Solo finishes set personal records, while wins require a multiplayer first place. Completed results, hits and DNFs live in SQLite under the Railway volume mount at /data. A running race still lives in memory. Keep one replica and back up the volume. Local development uses ./data.

Use Leaderboard → Sync to reveal a private recovery key on the original device. Paste it into Load profile on another device. Possession of that key grants access including deletion. The server stores only its SHA-256 digest. Never share your key publicly. Each device starts with its own identity. Names are public and may repeat. Old device-only times cannot be authenticated and are excluded from the server standings.

Steer into turns to counter drift at speed. Hold F for rapid pulses or R for slower homing rockets. On touch displays use Pulse and Rocket. Shots follow the road, clear traffic and temporarily slow rivals. Weapons share a server-controlled cooldown.
