# ReelCraft Studio on one Linux host

This entry point serves the editor and the protected API on the same origin. Use one Node 24 process and a persistent local filesystem. It runs without installing npm packages. The separate `npm run studio` preview remains a private, single-creator tool. Do not publish the preview or Vite development servers.

## Run with Node

Use a dedicated unprivileged account in the repository root. Copy the example once and keep the real file private.

```sh
test -f .env || cp .env.example .env
chmod 600 .env
npm run user -- create editor
npm start
```

Save the generated sign-in key in a password manager. Give each person a separate key through a private channel. Open http://127.0.0.1:8080 and enter the key. The account menu displays usage and has a sign-out button. A new installation has no accounts, default keys or public registration.

Start the service from the same working directory used for account management. For a supervised process, run `node --env-file-if-exists=.env server/production/main.mjs` with that working directory. Set an absolute `DATA_DIR` outside the checkout for long-lived installations.

## Run with Docker

```sh
docker build -t reelcraft-studio:local .
docker volume create reelcraft-data
docker run -d --name reelcraft --restart unless-stopped --stop-timeout 135 \
  --env-file .env.example -p 127.0.0.1:8080:8080 \
  -v reelcraft-data:/var/lib/reelcraft reelcraft-studio:local
docker exec reelcraft node server/production/user.mjs create editor
```

This example uses loopback. For a customized deployment pass your private env file instead. Keep the in-container data directory at `/var/lib/reelcraft` and leave the container host binding at `0.0.0.0`. If you change the container port, change the port mapping too. The image uses the unprivileged Node user. A bind mount must be writable by that user. Never share the same database volume between replicas.

## Before public use

- Put a TLS reverse proxy in front of the loopback listener. Set `PUBLIC_ORIGIN` to the exact externally visible HTTPS origin, including any nonstandard port and no trailing slash. Preserve the original Host and Origin. Serve at the domain root. Keep the internal port private.
- Set the proxy upstream timeout above 120 seconds for generation requests. Do not cache the editor or API, log request bodies or cookies, or automatically retry generation POSTs. Use a proxy sign-in rate limit per client. The Node login cap counts the direct peer, so users behind one proxy share its 20-attempt window.
- Verify `GET /healthz` returns 200 and a signed-out `GET /api/me` returns 401. Test login, signed-in usage, logout, restart persistence and a restore from backup before onboarding users. Health checks indicate HTTP liveness only.
- Back up the SQLite directory privately while the application is stopped, including any journal files. The database contains hashed credentials, session digests and usage events. It does not store project files, raw prompts or generated answers. Data remains until the operator removes it. Monitor disk use.
- Projects and media stay in browser storage scoped to the account. They do not sync to other devices. Browser storage is not an encrypted user vault. Use separate browser profiles on shared computers. Old local preview drafts stay in their original origin and namespace.

## Account administration

```sh
npm run user -- rotate editor
npm run user -- disable editor
npm test
```

Rotation replaces the sign-in key, re-enables the account and revokes existing sessions. Disabling also revokes sessions. Already running requests can finish. For containers run the equivalent `docker exec reelcraft node server/production/user.mjs rotate editor` or replace `rotate` with `disable`. New credentials print only in the operator command. Keep them out of shell history, logs and screenshots.

## What gets counted

| Setting | Default | Scope |
| --- | ---: | --- |
| SESSION_HOURS | 12 | Absolute lifetime of a session |
| API_REQUESTS_PER_MINUTE | 120 | Per account, fixed window in memory, includes reads, excludes logout |
| REQUESTS_PER_MINUTE | 10 | Per account, rolling 60 seconds of accepted model calls |
| REQUESTS_PER_DAY | 100 | Per account, resets at midnight UTC |
| MAX_IN_FLIGHT | 4 | Total active model calls per process, at most one per account |

The last two request counters are reserved in SQLite before sending a model request. They survive restarts and include failures and interruptions. A process crash can leave an event marked pending. Rejected requests do not consume model quota. The API returns 429 with a Retry-After header when throttled. These are request caps, not currency limits.

`GET /api/usage` returns the current account's totals, today's requests, per-mode counts, successes, failures, pending calls and reported input/output tokens. The unmetered count identifies calls without complete token data. Offline editing and browser inference do not hit this endpoint for accounting.

## Director availability

The production process has no hosted AI credentials or paid image integration. By default server inference is disabled. The existing editor can still use manual tools and, where available, a preinstalled browser model.

Optional self-hosted text generation uses the installed model named by `LOCAL_MODEL` through a local Ollama-compatible chat service at `127.0.0.1:11434` in the same network namespace. The image contains no model runtime. Use only a local model with cloud features disabled. Model downloads and external inference are outside this setup. A configured model name enables the interface and does not verify model quality or readiness.

The editor uses session cookies. POST requests require a matching Origin. The Director accepts JSON `action: direct` requests with a session-bound account ID in `X-ReelCraft-User`, supplied by the editor. The session determines the actual user. The production process does not load private preview routes or hosted provider configuration.
