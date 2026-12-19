# Protocol

JSON over WebSocket at `/ws`. Types are in `packages/shared/src/protocol.ts`.

Client to server: `join {avatar}`, `avatar {avatar}`, `state {state}`, `signal {to,data}`, `game {a}`, `chat {text}`, `horn`.
Server to client: `welcome` (includes recent chat), `joined`, `left`, `snap`, `avatar`, `signal`, `games`, `game`, `chat {msg}`, `horn {id, v}`, `error`.

`snap.p` rows: `[id, x, z, ry, vehicle, speed]`. Limits: message size 8 KB, about 60 messages per second per connection. Invalid messages are dropped.


## Chat

Text is cleaned on the server (control characters removed, whitespace collapsed, 200 characters max). One message per 600 ms per player; faster ones get an `error` reply. The last 50 messages are kept in memory and sent in `welcome`. Clients render chat as plain text only.

## Games

`game` actions: `create {kind}`, `join {id}`, `leave`, `start`, `roll` (Ludo, Snakes & Ladders), `move {token}` (Ludo), `play {n}` (Tic-Tac-Toe cell, Connect Four column). Kinds: `tag`, `ludo`, `tictactoe`, `connect4`, `snakes`, `race`. All rules run on the server.




## Combat

Client: `weapon {w}`, `shoot {yaw}`. Server: `weapon {id, w}`, `shot {id, w, x, z, yaw, d, hit}`, `hp {id, hp, by?, dmg?}`, `kill {killer, victim, w, streak}`, `respawn {id, x, z}`. `PlayerInfo.c` carries `hp, kills, deaths, streak, w, alive`.

The server decides every hit: it checks that the shooter is alive and outside the safe zone, the weapon's fire rate (15% tolerance), range, aim cone and walls (`resolveShot` in `packages/shared/src/combat.ts`). Spawn-protected players and players in the safe zone cannot be hit. Knocked-out players' movement is ignored until they respawn. Kills and deaths live on the connection, so they reset when the page closes or the server restarts.

