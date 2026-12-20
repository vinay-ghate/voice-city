# Protocol

JSON messages over one WebSocket at `ws(s)://<page path>/ws` (relative to the page, so `/voice-city/ws` in
production). Types live in `packages/shared/src/protocol.ts`. Every client message goes through `parseClientMsg`;
anything invalid is dropped. Limits: 8 KB per message (`parseClientMsg`; the socket itself refuses frames over 16 KB), about 60 messages per second per connection (token bucket in
`hub.ts`).

## Client to server

| `t` | Fields | Meaning | Server checks |
|---|---|---|---|
| `join` | `avatar, room?` | Enter a room. Sent on every (re)connect, and again to switch rooms. `room` is `{k:'public'}` (default), `{k:'create'}`, `{k:'code', code}` or `{k:'practice'}`. | Avatar sanitised; name made unique per room; code normalised (5 characters from `ROOM_ALPHABET`), a bad `room` drops the message. One switch per 800 ms (the first join does not count). At most 8 wrong codes a minute per connection, then every code is refused for the rest of that minute. A wrong code or a full room sends `error`: on the first join you land in the public city, later you stay where you are. |
| `avatar` | `avatar` | Avatar changed. | Sanitised, broadcast. |
| `state` | `state {x, z, ry, v, s}` | My position, heading, vehicle, speed. | Numbers clamped to the city; ignored while knocked out. |
| `signal` | `to, data` | WebRTC voice signalling for one player. | Relayed only to a joined player; size-limited. |
| `game` | `a` (see below) | Game action. | Validated per action; turn order enforced. |
| `chat` | `text` | Global chat line. | Cleaned (control characters, whitespace), 200 chars, one per 600 ms. |
| `horn` | | Honk. | At most one per 400 ms. |
| `weapon` | `w` | Equip a weapon. | Must be a known weapon. |
| `shoot` | `yaw` | Fire toward a heading. | Alive, outside the safe zone, weapon fire rate (15% tolerance); hit decided by `resolveShot`. |

Game actions (`game.a.k`): `create {kind}`, `join {id}`, `leave`, `start`, `roll` (Ludo, Snakes & Ladders),
`move {token}` (Ludo), `play {n}` (Tic-Tac-Toe cell, Connect Four column). Kinds: `tag`, `ludo`, `tictactoe`,
`connect4`, `snakes`, `race`.

## Server to client

| `t` | Fields | When |
|---|---|---|
| `welcome` | `id, room, players, ice, games, chat` | After `join`: your id, the room you are in (`{kind, code?}`), everyone present (with avatar, state and combat info `c`), STUN/TURN servers, open games, recent chat. |
| `joined` | `player` | Someone joined. In practice rooms bots arrive this way, with `player.bot = true` (no voice). |
| `practice` | `level, bots, kills, next` | Practice room only: on arrival and after each of your knock-outs. `level` 1-10 (one per 10 knock-outs), `bots` out at once, `kills` your knock-outs, `next` knock-outs needed for the next level (0 at the top). |
| `left` | `id` | Someone left. |
| `snap` | `p: [id, x, z, ry, vehicle, speed][]` | 15 Hz: players that moved; everyone every 2 s. |
| `avatar` | `id, avatar` | Someone changed their avatar. |
| `signal` | `from, data` | Voice signalling for you. |
| `games` | `list` | The list of games changed. |
| `game` | `game` | A game you are in changed. |
| `chat` | `msg {id, from, name, text, ts}` | A chat line. |
| `horn` | `id, v` | Someone honked; `v` is their vehicle (horn, bell or whistle). |
| `weapon` | `id, w` | Someone changed weapon. |
| `shot` | `id, w, x, z, yaw, d, hit` | Someone fired: from `(x, z)` toward `yaw`, the bullet travels `d`, `hit` is the player hit or `null`. |
| `hp` | `id, hp, by?, dmg?` | Health changed. `by` and `dmg` are set for damage, absent for regeneration and respawn. |
| `kill` | `killer, victim, w, streak` | A knock-out. `streak` is the killer's knock-outs in a row. |
| `respawn` | `id, x, z` | A knocked-out player is back at a random point. |
| `gone` | `id` | Reserved. |
| `error` | `msg` | Something you asked for was refused (shown as a toast). |

`PlayerInfo.c` (combat) is `{ hp, kills, deaths, streak, w, alive }`. Kills and deaths live on the connection, so
they reset when the page closes or the server restarts.

## Timing rules (combat)

Health 100. Knocked out at 0, respawn after 3 s at a random road point, 2.5 s of spawn protection. Health comes back
at 8 per second after 6 s without being hit. Nobody can shoot or be hurt within 13 units of the fountain. All numbers
are in `packages/shared/src/combat.ts`.
