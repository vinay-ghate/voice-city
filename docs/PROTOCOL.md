# Protocol

JSON over WebSocket at `/ws`. Types are in `packages/shared/src/protocol.ts`.

Client to server: `join {avatar}`, `avatar {avatar}`, `state {state}`, `signal {to,data}`, `game {a}`.
Server to client: `welcome`, `joined`, `left`, `snap`, `avatar`, `signal`, `games`, `game`, `error`.

`snap.p` rows: `[id, x, z, ry, vehicle, speed]`. Limits: message size 8 KB, about 60 messages per second per connection. Invalid messages are dropped.
