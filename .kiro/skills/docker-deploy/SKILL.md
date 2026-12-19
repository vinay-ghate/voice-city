---
name: docker-deploy
description: Build the Docker image, run it locally, and update or roll back the live site on the owner's VM.
---
# Docker and deploy

## Local

```bash
docker build -t voice-city:test .
PORT=8124 docker compose up -d          # http://localhost:8124
curl -s http://127.0.0.1:8124/health    # {"ok":true,...}
docker inspect --format '{{.State.Health.Status}}' $(docker compose ps -q app)   # healthy
docker compose down
```

On Windows, start Docker Desktop first if `docker info` fails.

## Live site (owner's Oracle Cloud VM)

Ask the owner before deploying and for SSH access; never write the key path or the VM address into the repo.
Deploy only a `main` commit whose CI run is green. The full commands, rollback and Caddy notes are in `docs/DEPLOY.md`
under "Production". In short:

1. `docker build --platform linux/amd64 -t voice-city:latest .` (the VM is x86_64 and too small to build).
2. `docker save`, `scp` to `/tmp` on the VM.
3. On the VM: tag the running image `voice-city:previous`, `docker load`, remove the tar, replace the `voice-city`
   container with the same `docker run` flags (127.0.0.1:8091, read-only, no capabilities, 192 MB).
4. Verify: `curl http://127.0.0.1:8091/health` on the VM, `https://v1nay.duckdns.org/voice-city/health` from outside,
   then the live smoke test `e2e/live.spec.ts`.
5. Tell the owner what changed and that `voice-city:previous` is there for rollback.

Restarting disconnects players briefly and clears chat and scores. Check `/health` for the player count first and
mention it.

## Do not

- Touch other sites or services on the VM (Caddy serves several), or change Caddy without a backup and `caddy validate`.
- Open firewall ports or change OCI network rules without the owner.
