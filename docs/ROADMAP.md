# Roadmap

- [x] 1. Agents, skills, steering
- [x] 2. Workspace scaffold, CI
- [x] 3. Server: WebSocket join, state relay, /health
- [x] 4. Client: 3D town, movement, camera
- [x] 5. Avatar creator (name, age, gender, colors, clothes), localStorage
- [x] 6. Multiplayer sync with interpolation
- [x] 7. Vehicles: cycle, bike, car, skates
- [x] 8. Proximity voice (WebRTC), mute, mic button
- [x] 9. Minimap and People list
- [x] 10. Games: Tag, Ludo
- [x] 11. Docker, HTTPS profile, deploy docs
- [x] 12. Final pass: fresh-clone install, full unit and e2e run, CI green

## Added after the first release
- [x] Touch camera, vehicle wheels, classic Ludo board
- [x] Tic-Tac-Toe, Connect Four, Snakes & Ladders, Race
- [x] Lower voice delay
- [x] Shop names, windows and doors, animals with calls
- [x] Global chat

- [x] Weapons, health, respawn, kill counts, regeneration, safe zone, fence

- [x] Aim dot, gliding skaters, phone full screen and landscape, About section
- [x] Maintainer guide: AGENTS.md, CONTRIBUTING.md, Kiro steering, skills and agents, docs check test

## Next (scaling)
- Send snapshots only for nearby players (interest management) and shard the city across processes.
- Player cap and queueing per shard.
- TURN server in the default compose file.
- More games (board games, racing).
- Spatial (left/right) voice panning, speaking indicator over avatars.
- TURN relay for voice on strict networks (needs ports opened on the VM).
- Smaller first download (the 3D library is 480 KB).
- Real pull requests again (needs a GitHub token with pull-request write access).




