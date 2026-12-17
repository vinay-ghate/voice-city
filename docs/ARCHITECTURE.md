# Architecture

- **packages/shared**: pure TypeScript used by both sides. Protocol and validation, avatar model, city layout and collisions, movement, interpolation, voice gain, Tag and Ludo rules.
- **packages/server**: Node. One HTTP server (static client, `/health`) and one WebSocket endpoint `/ws`. A single shared city. The server keeps no database; all state is in memory and lost on restart.
- **packages/client**: Vite + Three.js. Renders the city, avatars and vehicles, runs input, voice and UI. Profile is stored in `localStorage`.

## Key decisions
- Server relays state at 15 Hz as compact snapshot rows; clients interpolate 100 ms behind.
- The server validates every client message (`parseClientMsg`) and clamps positions to the world.
- Voice is WebRTC peer-to-peer audio. The server only relays signaling. A client connects only to players within voice range and sets each peer's volume from distance (`voiceGain`, linear fade to 0 at 20 units).
- Games (Tag, Ludo) are server-authoritative. Rules live in `packages/shared` so they are unit tested.
- The city is generated from a fixed seed on every client, so only player data crosses the network.
