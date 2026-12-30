# VIKAS ROAD RUSH

A responsive, cinematic 3D browser highway race with **real-time multiplayer rooms** (up to eight racers), steering, nitro, synchronized position updates, finish distance, live standings, and mobile controls. Three.js WebGL frontend + Node WebSocket server.

## Run

```bash
npm install
npm run build
npm start
```
Open http://localhost:3000. Race with two browsers using the shared six-character room code.

## Publish

Deploy this as a **Node Web Service**, not a static site. Build command: `npm install && npm run build`. Start command: `npm start`. The host must support persistent WebSocket connections at `/ws` and must supply `PORT`; HTTPS hosts need WSS. You can check `/api/health`.

GitHub Pages alone cannot run the multiplayer backend. ChatGPT Sites require external WebSocket hosting unless the site runtime itself supports a persistent Node server.

## Controls

W/Up accelerate; A/D or arrows steer; S/Down brake; Space/Shift nitro. Mobile has touch buttons.

## Scope

This is a browser racing MVP, not AAA photorealistic production. It uses stylized procedural 3D graphics, server-authoritative speed and distance, in-memory rooms, and a 2.8 km race. Traffic is visual scenery and currently has no authoritative collision penalties. Add anti-cheat, persistent matchmaking, physics, sounds, road hazards and richer GLTF vehicle assets for a commercial release.
