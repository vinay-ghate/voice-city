# Protocol

JSON over WebSocket at `/ws`. Types are in `packages/shared/src/protocol.ts`.

Client to server: `join {avatar}`, `avatar {avatar}`, `state {state}`, `signal {to,data}`, `game {a}`, `chat {text}`, `horn`.
Server to client: `welcome` (includes recent chat), `joined`, `left`, `snap`, `avatar`, `signal`, `games`, `game`, `chat {msg}`, `horn {id, v}`, `error`.

`snap.p` rows: `[id, x, z, ry, vehicle, speed]`. Limits: message size 8 KB, about 60 messages per second per connection. Invalid messages are dropped.


## Chat

Text is cleaned on the server (control characters removed, whitespace collapsed, 200 characters max). One message per 600 ms per player; faster ones get an `error` reply. The last 50 messages are kept in memory and sent in `welcome`. Clients render chat as plain text only.

## Games

`game` actions: `create {kind}`, `join {id}`, `leave`, `start`, `roll` (Ludo, Snakes & Ladders), `move {token}` (Ludo), `play {n}` (Tic-Tac-Toe cell, Connect Four column). Kinds: `tag`, `ludo`, `tictactoe`, `connect4`, `snakes`, `race`. All rules run on the server.


