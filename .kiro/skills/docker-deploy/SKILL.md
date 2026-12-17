---
name: docker-deploy
description: Build and run the app in Docker on a VM.
---
Use the multi-stage Dockerfile: build client, run server serving static files and WebSocket on PORT (default 8080). Verify with docker build and docker compose up, then curl /health. Voice needs HTTPS on the VM (reverse proxy), documented in docs/DEPLOY.md.
