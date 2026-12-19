# Deploy on a VM with Docker

Requirements: Docker with the compose plugin, port 8080 (or 80/443 with HTTPS).

## Plain HTTP (quick check, no microphone)

```bash
git clone https://github.com/vinay-ghate/voice-city.git && cd voice-city
docker compose up -d --build
curl http://localhost:8080/health      # {"ok":true,"players":0,...}
```

Change the host port with `PORT=9000 docker compose up -d`.

## HTTPS (needed for the microphone)

Browsers only allow `getUserMedia` on `https://` or `localhost`. Point a DNS name at the VM, open ports 80 and 443, then:

```bash
DOMAIN=city.example.com docker compose --profile https up -d --build
```

Caddy gets a certificate automatically and proxies WebSocket traffic to the app. The app container itself is still published on port 8080; block that port in the VM firewall if you want only HTTPS.

## Voice across networks

Voice is peer to peer. By default browsers use Google's public STUN server to find each other, which works for most home and office networks. Some networks (strict NAT, corporate firewalls) need a TURN relay. Run your own (for example coturn) and pass it to the app:

```bash
ICE_SERVERS='[{"urls":"stun:stun.l.google.com:19302"},{"urls":"turn:turn.example.com:3478","username":"user","credential":"secret"}]' \
  docker compose up -d
```

The browser receives this list when it joins. To avoid any third-party STUN server, list only your own.

## Operations

- Logs: `docker compose logs -f app`
- Health: `GET /health` returns player count and uptime. Docker reports the container healthy or unhealthy.
- Update: `git pull && docker compose up -d --build`
- State: the server keeps nothing on disk. Restarting disconnects players, who reconnect automatically.
- Container: non-root user, read-only filesystem, all capabilities dropped.

## Limits (by design for now)

One server process holds the whole city in memory. There is no player cap yet. Snapshots go to every player, so bandwidth grows with the square of the player count; sharding the city and sending only nearby players is the next scaling step.

## Serving under a path (for example /voice-city)

The client uses relative asset paths and a relative WebSocket address, so it works under any path. Strip the prefix in the reverse proxy and forward to the container. Caddy, inside an existing site block:

```
handle /voice-city {
	redir * /voice-city/ permanent
}
handle_path /voice-city/* {
	reverse_proxy 127.0.0.1:8091
}
```

Run the container on a free local port, for example `docker run -d --name voice-city --restart unless-stopped -p 127.0.0.1:8091:8080 voice-city:latest`. WebSocket upgrades work through `reverse_proxy` without extra settings. Smoke test the deployed site with `LIVE_URL=https://your.domain/voice-city/ npx playwright test e2e/live.spec.ts`.


## Production (the live site)

The live site, https://v1nay.duckdns.org/voice-city/, runs on the owner's Oracle Cloud VM (Ubuntu, 1 GB RAM):

- Caddy (system service, `/etc/caddy/Caddyfile`) serves several sites. The `v1nay.duckdns.org` block has the
  `/voice-city` route shown above, placed before its catch-all `handle`. Other routes on that VM are not ours: do not touch them.
- The app container is named `voice-city`, listens on `127.0.0.1:8091` only, and runs with
  `--restart unless-stopped --read-only --cap-drop ALL --security-opt no-new-privileges:true --memory 192m --memory-swap 192m --pids-limit 100`.
- The image is built on a developer machine (the VM is small) and copied over. The previous image is kept as
  `voice-city:previous` for rollback.
- SSH access is given by the owner. Never commit keys, key paths or the VM's address.

### Update the live site

Only after GitHub CI is green on `main`, and only when the owner wants it.

```bash
# on the developer machine, from an up-to-date main
docker build --platform linux/amd64 -t voice-city:latest .
docker save -o voice-city-image.tar voice-city:latest
scp -i <key> voice-city-image.tar ubuntu@<vm>:/tmp/voice-city-image.tar

# on the VM
sudo docker tag voice-city:latest voice-city:previous          # keep the running version for rollback
sudo docker load -i /tmp/voice-city-image.tar && rm /tmp/voice-city-image.tar
sudo docker rm -f voice-city
sudo docker run -d --name voice-city --restart unless-stopped -p 127.0.0.1:8091:8080 \
  --read-only --cap-drop ALL --security-opt no-new-privileges:true --memory 192m --memory-swap 192m --pids-limit 100 \
  voice-city:latest
curl -s http://127.0.0.1:8091/health
```

Then check from outside: `curl https://v1nay.duckdns.org/voice-city/health` and
`LIVE_URL=https://v1nay.duckdns.org/voice-city/ npx playwright test e2e/live.spec.ts`. A restart disconnects players
for a moment (they reconnect by themselves) and clears chat and scores; mention that to the owner if people are online
(`/health` shows the player count).

### Roll back

```bash
sudo docker rm -f voice-city
sudo docker tag voice-city:previous voice-city:latest
# then the same docker run command as above
```

### Change the Caddy route

Back up first (`sudo cp -p /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak-$(date +%Y%m%d%H%M%S)`), edit, then
`sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile` and only if valid `sudo systemctl reload caddy`.
Check every other site on the VM still answers afterwards.

### Voice relay (not set up yet)

Voice uses Google's public STUN server. Some mobile and office networks need a TURN relay; that needs extra ports
opened in the OCI network rules and the VM firewall (today only 22, 80 and 443 are open). Ask the owner before doing it.
