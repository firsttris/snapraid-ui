---
description: "How SnapRAID UI is built: processes, backend modules, job handling, storage, and the REST and WebSocket API."
---

# Architecture

How SnapRAID UI works inside, for contributors and for scripting against the backend ([REST API](#api-reference), [WebSocket](#websocket)). To set up a development environment, see [Development](development.md).

## Overview

| Part | Technology | Location |
|---|---|---|
| Backend | [Bun](https://bun.sh/) + [Hono](https://hono.dev/): REST API, WebSocket and the built frontend on one port | `apps/server/src/` |
| Frontend | React 19, TanStack Start / Router / Query, Tailwind CSS, shadcn/ui, Paraglide JS; server-rendered by Nitro | `apps/web/src/` |
| Shared code | Workspace package `@snapraid-ui/shared`: types, i18n markers, SMART assessment, fill-up forecast, `--force-*` detection | `packages/shared/src/` |

- No database: state is JSON and log files in the data directory (`SNAPRAID_BASE_PATH`), next to your `snapraid.conf` files.
- `snapraid` runs as a child process. The backend reads its **structured log** (since SnapRAID 14.0), not the console output.

## Container layout

The Docker image (`docker/Dockerfile`) is a multi-stage build:

| Stage | What it does |
|---|---|
| `snapraid-builder` (Debian bookworm-slim) | Downloads and compiles the pinned SnapRAID release (`ARG SNAPRAID_VERSION=15.3`) |
| `workspace` (`oven/bun` slim) | The workspace's `package.json` files, `bun.lock`, `bunfig.toml` and `tsconfig.base.json` for the next two stages |
| `backend-builder` | `bun install --frozen-lockfile --production --filter ./apps/server` |
| `frontend-builder` | `bun install --frozen-lockfile --filter ./apps/web`, then `bun run build` in `apps/web/`, producing `apps/web/.output/` |
| final (`oven/bun` slim) | Adds `curl`, `smartmontools` (SnapRAID calls `smartctl`) and `tini`; copies SnapRAID, `/app/apps/server`, `/app/node_modules`, `packages/shared/` and the built frontend |

The container runs one process, `bun src/main.ts` in `/app/apps/server`, under [tini](https://github.com/krallin/tini) as PID 1, which passes on `docker stop`'s `SIGTERM` and reaps child processes.

On `SIGTERM` the backend:

1. starts no more jobs;
2. stops a running SnapRAID like the abort button (`SIGINT`: it stops at the next block and saves its state). A snapraid-daemon task keeps running;
3. resumes paused containers and exits.

> [!IMPORTANT]
> Docker waits only 10 seconds by default, so the examples set `stop_grace_period: 2m` (`--stop-timeout 120`).

The backend listens on port 80 (`PORT=80`) and answers `/api` and `/ws` itself. Every other path goes to the frontend: Nitro (`standard` preset) builds server-side rendering and static files into one fetch handler, `apps/web/.output/server/index.mjs`, loaded by `apps/server/src/http/frontend.ts`.

```mermaid
flowchart LR
  B[Browser] -->|":80"| A["backend (Bun + Hono)"]
  A -->|"/api, /ws"| R[routes]
  A -->|"everything else"| F["frontend (SSR, static files)"]
  R -->|child process| S[snapraid]
  S -->|smartctl| D[(disks)]
  R <--> V[("/app/snapraid<br/>data directory")]
```

- The login lockout tells clients apart by the address of the connection.
- The session cookie gets `Secure` when the request came over HTTPS or with `X-Forwarded-Proto: https` (see [Security](security.md)).

The image sets `SNAPRAID_BASE_PATH=/app/snapraid` (a volume), `SNAPRAID_BIN=/usr/local/bin/snapraid` and `PORT=80`; its health check requests `http://localhost/api/health`. To run it, see [Installation](installation.md) and [Configuration](configuration.md).

## Standalone binary

`scripts/build-binary.sh` compiles `apps/server/src/bin.ts` with `bun build --compile` into `snapraid-ui-linux-x86_64` and `snapraid-ui-linux-aarch64`, attached to each GitHub release.

- **Inside:** the Bun runtime, the backend with its packages and, via `--asset`, the files below.
- **Not inside:** SnapRAID and `smartctl`; the host's are used.

The files lie under `/$bunfs/root/` at their repository paths; `apps/server/src/system/app-files.ts` finds them there, and in the repository and the image:

| File | Read by | For |
|---|---|---|
| `apps/web/.output/server/index.mjs` (with all of `apps/web/.output/`) | `apps/server/src/http/frontend.ts` | The UI |
| `apps/web/package.json` | `apps/server/src/system/version.ts` | The version (`--version`, Home Assistant, MCP); `SNAPRAID_UI_VERSION` overrides it |
| `docs/*.md` | `apps/server/src/integrations/mcp.ts` | The documentation the MCP endpoint offers |

`bin.ts` imports `bin-cli.ts` (`--version`, `--help`, data directory `./snapraid` unless `SNAPRAID_BASE_PATH` is set), then `main.ts`.

## Backend

`apps/server/src/main.ts` wires the modules and starts `Bun.serve` (with the `websocket` handler for `/ws`) on `SNAPRAID_UI_HOST` (default `0.0.0.0`) at `PORT` (default 8080, 80 in the image). On start it loads `config.json` (creating it if missing) and the schedules, creates the log directory, rotates the logs and resumes containers left paused.

Middleware, in order:

1. **CORS**: credentials only from an origin with the request's hostname (dev frontend `localhost:3000` → `localhost:8080`).
2. **Request guard** (`http/request-guard.ts`, login or not): a changing request from another website gets `403`, unless it has a JSON body (CORS stops those). `/ws` refuses foreign origins too.
3. **Auth** (only with both `SNAPRAID_UI_USERNAME` and `SNAPRAID_UI_PASSWORD`): guards `/api/*` and `/ws`, returning `401 {"error":"Unauthorized"}`. Exempt: `/api/auth/*`, `/api/health`, and `/api/metrics` and `/api/mcp`, which check their own token. Sessions are HS256 JWTs in an HTTP-only `snapraid_session` cookie, see [Security](security.md).

Module map: `main.ts`, `bin.ts` and `bin-cli.ts` sit in `src/`, everything else in a folder per domain, with unit tests in its `__tests__/`.

| Module | Responsibility |
|---|---|
| `main.ts` | Middleware, routes, wiring, startup |
| `auth/auth.ts` | Login, logout, password change, passkey routes, session cookie and secret, lockout |
| `auth/credentials.ts` | `auth.json`: password changed in the UI (PBKDF2) and passkeys, dropped when the environment credentials change |
| `auth/passkeys.ts` | WebAuthn (`@simplewebauthn/server`): relying party from the Origin, one-time challenges |
| `config/config.ts` | `SNAPRAID_BASE_PATH`, `SNAPRAID_BIN`, `SNAPRAID_EXTRA_ARGS`, `resolveFromBase()`, `snapraidCommand()` |
| `config/config-parser.ts` | Parses `snapraid.conf` (incl. split parity); loads and saves `config.json` |
| `config/config-file.ts`, `config/config-versions.ts` | Writes a `snapraid.conf` in one step, keeps the last 20 versions per file |
| `config/setup.ts` | Mount candidates and the `snapraid.conf` of a new array |
| `config/backup.ts` | Export and restore of settings, histories and SnapRAID configs |
| `config/maintenance-settings.ts` | Docker pause, spindown, metrics and MCP settings |
| `disks/parity-usage.ts` | Size and free space of data and parity disks |
| `disks/disk-replacement.ts`, `disks/disk-removal.ts` | The replace-disk and remove-data-disk wizards |
| `disks/disk-check.ts` | Disks missing, empty or on another filesystem than recorded (`status` log) |
| `disks/spindown.ts` | Spins idle disks (`/proc/diskstats`) down with `snapraid down` |
| `engine/engine.ts`, `engine/cli-engine.ts` | [SnapRAID engine](#snapraid-engine) interface and CLI implementation |
| `executors/command-executor.ts` | Long-running jobs: spawn, stream, progress, abort |
| `executors/log-tail.ts` | New lines of a running process's log |
| `http/websocket.ts` | Clients, `broadcast()`, replay on connect |
| `integrations/*` | Prometheus metrics, MCP server, Home Assistant over MQTT |
| `notifications/notifications.ts` | Settings, secret masking, delivery via SMTP ([Nodemailer](https://nodemailer.com/)), ntfy and webhook |
| `notifications/notification-events.ts` | Messages for runs, skipped schedules and SMART changes |
| `notifications/monthly-report.ts`, `notifications/send-report.ts` | Monthly report |
| `parsers/*` | Structured log: `status`, `diff`, `check`, `list`, `dup`, `smart`, `probe`, `devices`, progress (`run:pos`) |
| `schedule/scheduler.ts` | [Scheduler](#scheduler), using [Croner](https://github.com/hexagon/croner) |
| `smart/smart-baseline.ts`, `smart/smart-history.ts` | CRC error baseline and daily SMART history |
| `smart/smart-selftest.ts` | Self-tests via `smartctl -j` (ATA, NVMe); keeps spindown off disks under test |
| `snapraid/snapraid-runner.ts` | CLI-only reports: `devices`, `list`, `dup` |
| `snapraid/run-report.ts` | Summary of a finished run from its log |
| `snapraid/log-manager.ts` | Log names, listing, outcome, last runs, rotation, deletion |
| `snapraid/usage-history.ts`, `snapraid/run-history.ts` | Daily usage; job outcomes for the monthly report |
| `snapraid/recovery.ts`, `snapraid/restore-ownership.ts` | Restore with one `fix` per disk; after every `fix`, recreated files and folders take their folder's owner and permissions |
| `snapraid/protected-files.ts` | Protected files by folder or search, from one `list` cached in memory |
| `snapraid/duplicates.ts` | Deletes a duplicate only while it and the kept copy are unchanged since the last sync |
| `system/docker.ts`, `system/container-pause.ts` | Docker API over the unix socket; pause containers during jobs, resume leftovers |
| `system/demo.ts` | Demo mode (`SNAPRAID_DEMO=1`): fake device data, disk sizes and containers |
| `routes/*` | HTTP routes, see the [API reference](#api-reference) |

## Running SnapRAID

Every call goes through `snapraidCommand()` in `config.ts`: `SNAPRAID_BIN` (default `snapraid`, in the image `/usr/local/bin/snapraid`) with `SNAPRAID_EXTRA_ARGS` prepended.

| | Jobs | Reports |
|---|---|---|
| What | `POST /api/snapraid/execute`, wizards, scheduler | `status`, `diff`, `list`, `dup`, `smart`, `probe`, `devices`, `validate` |
| How | The engine's `runJob`; only one at a time, a second start returns `409` | Run directly, result in the HTTP response |

**Jobs** on the CLI engine run `snapraid <command> -c <config> -l <logs>/<command>-YYYYMMDD-HHMMSS.log [--gui] [args…]` (UTC). `--gui`, for `sync`, `scrub`, `check` and `fix`, puts progress (`run:pos` tags) into the log instead of a console progress bar.

**Reports** (all but `devices` and `validate`) add `--log ">&2"`: structured log on stderr, readable report on stdout. `GET /api/snapraid/status` returns `409` while a job runs (SnapRAID's lock) or another SnapRAID process, e.g. a host cron job, holds the lock.

- **Abort** sends `SIGINT`, like Ctrl+C: SnapRAID stops at the next block and saves its state. The job stays current until the process exits.
- **Force options:** when a failed job's output suggests `'snapraid --force-zero|empty|uuid …'` (`packages/shared/src/force-option.ts`), it is reported as `forceOption`, so the UI can offer a confirmed retry (see [Usage](usage.md)).

## SnapRAID engine

Everything [snapraid-daemon](https://github.com/amadvance/snapraid-daemon)'s REST API could deliver instead of the CLI sits behind one interface, `SnapRaidEngine` (`apps/server/src/engine/engine.ts`). Routes, WebSocket and `main.ts` call `getEngine()`; scheduler and spindown keep `activeEngine`, which forwards to the current one, so engines switch at runtime.

- `createCliEngine()` (`engine/cli-engine.ts`) wraps the command executor and the parsers.
- `createDaemonEngine()` (`engine/daemon-engine.ts`) talks to one snapraid-daemon (tested with 2.3); jobs it has no task for fall back to the CLI engine.
- `buildEngine()` (`engine/engine-settings.ts`) combines them from `engine.json`: in daemon mode each listed config runs on its daemon (one array per daemon, several run as `snapraidd@<name>`), the others on the CLI. One job runs at a time across all.
- `GET`/`PUT /api/engine` read and switch it (not while a job runs); `POST /api/engine/test` checks a daemon.

| Engine method | CLI engine | Daemon engine |
|---|---|---|
| `runJob` | `snapraid <command> -l <log>` via the executor | `POST /snapraid/v1/schedule` with `{tasks: [{command, args}]}` for `sync`, `scrub`, `check`, `fix`, `diff`, `smart`, `probe`; polls `/v1/tasks` and `/v1/activity` every second. `touch` and `status` use the CLI. Report from the task's log if the daemon is on the same machine, else from its figures |
| `abortJob` | `SIGINT` | `POST /snapraid/v1/stop` |
| `currentJob`, `currentOutput`, `lastJob`, `onProgress` | Executor state, `run:pos` tags | The task followed by `runJob` |
| `readStatus` | `snapraid status` plus `disk-check.ts` | `GET /snapraid/v1/array` and `/v2/disks`; a `degraded` disk becomes a `missing` issue |
| `readDiff` | `snapraid diff` | `diff` task, then `GET /snapraid/v1/array?limit_diffs=…` |
| `readSmart` | `snapraid smart` | `GET /snapraid/v2/disks`, attribute names mapped to SMART ids |
| `readPowerStates` | `snapraid probe` | `GET /snapraid/v2/disks` |
| `readLastRuns` | `null`: the log manager reads the UI's logs | Newest finished `sync` and `scrub` in `/v1/tasks` |

Always done by SnapRAID UI, as the daemon has no API for it or it is the UI's own feature:

- Editing and validating `snapraid.conf`, the disk wizards and `pool` (the daemon's config API covers only `snapraidd.conf`).
- `dup`, `list` and `devices` (`snapraid-runner.ts`).
- Schedules, notifications, Docker pause and spindown.

> [!WARNING]
> Turn off the daemon's own `maintenance_schedule`, notifications, `hook_docker_pause` and spindown; `POST /api/engine/test` warns when they are set.

Known gaps of the daemon engine:

- No file count per disk (`DiskStatusInfo.files`).
- Its runs are not in the UI's logs: `LastRun.logFile` is empty and the Logs page does not list them.
- SMART attributes come by name only; unknown names get id `0`.
- `touch`, `dup`, `list` and validation run the CLI next to the daemon. Jobs the daemon starts itself (its web UI, another client) are invisible to the UI.

### Keeping the engine in line with snapraid-daemon

The API was last compared with snapraid-daemon **`v2.3`** (`apps/server/src/engine/REVIEWED_DAEMON_VERSION`). A weekly workflow (job `snapraid-daemon` in `upstream-release.yml`) opens an issue for newer tags. Then:

1. Compare `snapraidd.yaml` (the OpenAPI spec) between the two tags.
2. New endpoint for something done by SnapRAID UI (e.g. `dup` or `list`)? Add a method to `SnapRaidEngine`, implement it in the CLI engine, move the callers and add a contract test step.
3. Update the tables above.
4. Put the new version into `REVIEWED_DAEMON_VERSION`.

### Tests

| Test (`apps/server/src/`) | Covers |
|---|---|
| `engine/__tests__/engine-contract.ts` | What every engine must do (e.g. `afterRun` runs while the job is still current). `engine-contract.test.ts` runs it on the fake engine (`__tests__/fake-engine.ts`), and on a real SnapRAID and a running snapraid-daemon when set up ([Development](development.md#tests)) |
| `daemon-engine.test.ts` | The daemon engine against a stand-in daemon |
| `engine-settings.test.ts` | Settings and which engine runs which config |
| `scheduler.test.ts` | The scheduler on the fake engine |

The [end-to-end tests](development.md#end-to-end-tests) also run in CI against a real snapraid-daemon at `REVIEWED_DAEMON_VERSION`.

## Structured log parsing

SnapRAID's log (since version 14) has one tag per line, `name:value:value…`; colons, newlines and backslashes in paths are escaped (`\d`, `\n`, `\r`, `\\`). Format: `doc/snapraid_log.txt` in the SnapRAID sources. `parsers/structured-log.ts` splits output into tag and text lines, unescapes values and collects `summary:key:value` tags.

`packages/shared/src/run-result.ts` derives a run's `RunResult`:

| Log | Result |
|---|---|
| `sigint:` tag | `aborted` |
| `summary:exit:` `ok`, `equal`, `diff`, `nodup`, `dup`, `recovered` | `ok` |
| `summary:exit:` `warning`, `recoverable` | `warning` |
| Any other `summary:exit` | `error` |
| No `summary:exit`, but `msg:fatal:` | `error` |
| Neither | `incomplete` (running or killed); finished `touch` and `smart` runs, which write no `summary:exit`, are `ok` |

A log's `conf:file` tag links it to a config, so the dashboard finds its last sync and scrub. The log viewer has its own reader (`apps/web/src/lib/log-parse.ts`). Parser tests use real output in `apps/server/src/parsers/__tests__/fixtures/`.

## Job runner and live output

```mermaid
sequenceDiagram
  participant UI
  participant API as Backend
  participant S as snapraid
  UI->>API: POST /api/snapraid/execute
  API-->>UI: {"success": true}
  API->>S: spawn with -l <log> [--gui]
  loop while running
    S-->>API: stdout / stderr
    API-->>UI: WS output
    API->>API: poll log every 1 s for run:pos
    API-->>UI: WS progress
  end
  S-->>API: exit
  API-->>UI: WS complete
```

- **Output:** stdout and stderr go to all WebSocket clients as `output`. The last 64 KiB are buffered; a client connecting mid-job first gets them as `replay`.
- **Progress:** the executor reads the job's log every second and broadcasts the newest `run:pos` as `progress`; `GET /api/snapraid/current-job` carries it too.
- **End:** `complete` is broadcast (`error` if the process could not run). Clients that missed it ask `GET /api/snapraid/last-job`.
- **`afterRun`:** a follow-up step before the job is released, so nothing starts in between, e.g. dropping a data disk from the config after a successful `sync -E`.
- **After manual jobs:** `sync`, `scrub`, `fix` and `check` notify if the settings ask; `status` and `diff` via `/execute` broadcast a `status` message.

The frontend (`apps/web/src/hooks/useJob.tsx`) also polls `current-job` every 5 seconds, catching jobs started elsewhere and ones that ended while disconnected; `apps/web/src/lib/job-tracker.ts` handles each end once. The WebSocket reconnects after 3 seconds.

## Scheduler

`scheduler.ts` keeps one Croner job per enabled schedule (stored in `schedules.json`). Due schedules run one after the other. A run that fires:

1. waits for a running job, up to 6 hours;
2. is **skipped**, stored as last outcome and possibly notified, when:

    | Reason | Condition |
    |---|---|
    | `job_running` | The wait ran out |
    | `recovery_in_progress` | A disk replacement is in progress for its config |
    | `disk_missing` | A disk is missing or empty (runs that touch disk files) |
    | `diff_failed` | A sync with a file limit, and `diff` fails |
    | `too_many_deleted`, `too_many_updated` | A sync exceeding its *maximum deleted* or *updated files* |
    | `skipped_once` | *Skip next run* was set (no notification) |

3. runs `touch` (if `touchBefore`), the command, then `scrub` with `scrubAfter` (the extras for syncs only). A step not ending in `ok` or `warning`, or a manual job in between, stops the routine;
4. for `smart`, updates the SMART history and may notify;
5. writes the outcome (first failure, else `warning` if any step warned) and step results to `schedules.json` and notifies if configured.

A schedule with `catchUp` whose run was missed while the backend was off runs 5 minutes after start, unless it is due again within an hour.

Scheduled jobs use the same executor, so the UI sees them; their `output` has `command: "scheduled"` and a `[Schedule: <id>]` prefix. User side: [Scheduling](scheduling.md).

## Storage

Everything lives in `SNAPRAID_BASE_PATH`: `/app/snapraid` in the image; unset, `../../snapraid` from the backend's working directory (`snapraid/` in the repository's root). Relative paths in API requests (e.g. `configPath: "snapraid.conf"`) resolve against it, absolute ones stay.

| File | Content |
|---|---|
| `config.json` | Known SnapRAID configs, log settings |
| `schedules.json` | Schedules and last outcomes |
| `notifications.json`, `notifications-state.json` | Notification settings; SMART problems already reported |
| `monthly-report.json`, `run-history.json` | Monthly report state; job outcomes |
| `maintenance.json` | Docker pause, spindown, metrics, MCP |
| `engine.json`, `home-assistant.json` | Engine and Home Assistant settings |
| `paused-containers.json` | Containers paused for a job, resumed after a crash |
| `smart-baseline.json`, `smart-history.json` | CRC baseline; daily SMART values (up to 365 per disk) |
| `usage-history.json` | Daily array usage (up to 730 points per config) |
| `diff-checks.json` | When a diff last found nothing to sync |
| `replacements.json` | Disk replacements in progress |
| `config-versions/` | Earlier `snapraid.conf` versions |
| `.session-secret`, `auth.json` | Session signing key; changed password (hash) and passkeys (login only) |
| `logs/*.log` | One structured log per job (directory set in `config.json`) |

- State files are written with `writeTextFileAtomic` (`apps/server/src/system/atomic-write.ts`: temporary file, then rename).
- Config edits use `writeConfigFile` (`config/config-file.ts`): the previous version is kept and the file replaced atomically, or overwritten in place where it can't be replaced (e.g. mounted on its own).
- Most files are re-read when needed. Only at startup: the log directory, and the cron timers from `schedules.json` (also rebuilt on API changes and restores).

Details per file: [Configuration](configuration.md).

## Frontend

A [TanStack Start](https://tanstack.com/start) app with file-based routing, built by Nitro into `apps/web/.output/` (see [Container layout](#container-layout)).

| Path | Content |
|---|---|
| `src/routes/` | One file per page (`index.tsx` is the dashboard); `__root.tsx`: shell, providers |
| `src/components/` | Feature components; `components/ui/`: shadcn/ui primitives |
| `src/hooks/` | `queries/` (TanStack Query hooks), `useJob.tsx` (running job), `useSelectedConfig.tsx`, `useAppShell.tsx` |
| `src/lib/api/` | `fetch` wrappers, WebSocket client, error localization |
| `src/lib/` | Commands, log parsing, progress, theme, i18n, navigation |
| `src/server.ts` | Server entry; Paraglide middleware for SSR in the user's language |

- **API address:** `/api` and `/ws` in production; `http://localhost:8080/api` and `ws://localhost:8080/ws` in development (`src/lib/api/constants.ts`).
- **Auth:** requests use `credentials: 'include'`; a `401` fires `snapraid:unauthorized`, which shows the login page.
- **State:** TanStack Query. Of it only the array status is persisted to `localStorage`, shown right after a reload.
- **Theme:** from `localStorage`; an inline script applies it and *reduce motion* before the first paint.
- **PWA** (`vite-plugin-pwa`): installable; pages and API data are deliberately not cached.

## Internationalization

UI texts in `apps/web/messages/{en,de,it}.json` are compiled by [Paraglide JS](https://inlang.com/m/gerre34r/library-inlang-paraglideJs) into `apps/web/src/paraglide/` (generated, not committed); components call `m.key()`. Language: explicit choice (cookie), else browser language, else English.

The backend does not know the viewer's language:

- User-facing errors are marked keys: `msg("server_error_job_running")` (`packages/shared/src/i18n.ts`) produces `\u0002["server_error_job_running",{}]\u0003`, which `localizeServer()` (`apps/web/src/lib/i18n.ts`) translates.
- Plain text, such as SnapRAID's output and some validation errors for malformed requests, passes through.
- Notifications leave the server in the language from their settings (`apps/server/src/notifications/notification-events.ts`).

To add or change texts, see [Development](development.md#translations).

## API reference

All endpoints are under `/api` and use JSON unless noted. With login enabled they need the session cookie (exceptions: [Backend](#backend)). Errors are `{"error": "…"}` with a 4xx or 5xx status, possibly a marked [i18n key](#internationalization).

A SnapRAID config is addressed by its path as stored in `config.json` (relative to the data directory, or absolute): query `path` for `GET`/`DELETE`, body `configPath` for `POST`. Response types are in `packages/shared/src/types.ts`.

> [!NOTE]
> This is the internal interface of the frontend, not a versioned public API. It can change between releases.

### General and auth

| Method | Path | Purpose | Key params / response |
|---|---|---|---|
| GET | `/api/health` | Health check (image `HEALTHCHECK`), open with login | `{status: "ok", service: "SnapRAID Backend"}` |
| GET | `/api/auth/session` | Login state | `AuthSession`: `{enabled, authenticated, username?, passkeys?}`. Login off: `{enabled: false, authenticated: true}` |
| POST | `/api/auth/login` | Log in, set the cookie | Body `{username, password}`. `401` if wrong; `429` with `Retry-After` and `{retryAfter}` after 5 failures in 15 minutes. Only with login |
| POST | `/api/auth/logout` | Clear the cookie | Only with login |
| POST | `/api/auth/password` | Change the password, ending other sessions | Body `{current, next}` (at least 12 characters). Only with login |
| GET, POST | `/api/auth/passkeys` | List or register passkeys (challenge: `POST …/passkeys/options` with `{password}`) | `PATCH`, `DELETE …/passkeys/:id` rename, remove. Only with login |
| POST | `/api/auth/passkey/options`, `/api/auth/passkey/login` | Sign in with a passkey | Only with login |

### App configuration and backup

| Method | Path | Purpose | Key params / response |
|---|---|---|---|
| GET | `/api/config` | Load `config.json` | `AppConfig` |
| POST | `/api/config` | Overwrite `config.json` | Body: `AppConfig` |
| POST | `/api/config/add` | Add an existing config file | Body `{name, path, enabled?}`. `400` if missing or already added. Returns `{success, config}` |
| POST | `/api/config/create` | Create a config from a template in the data directory | Body `{name, fileName}` (letters, digits, `_`, `.`, `-`; `.conf` appended if missing). `409` if it exists. Returns `{success, config, path}` |
| POST | `/api/config/update` | Rename or enable/disable a config | Body `{path, name?, enabled?}` |
| POST | `/api/config/remove` | Remove a config from the UI; the file is kept | Body `{path}` |
| GET | `/api/config/check` | Which config files exist and what they contain | `ConfigFileCheck[]`: `{path, exists, dataDisks, parityLevels, contentFiles, error?}` |
| GET | `/api/config/base-path` | The data directory | `{basePath}` |
| GET | `/api/config/backup` | Settings, histories and configs as one file | `SettingsBackup`, attachment `snapraid-ui-backup-YYYY-MM-DD.json` |
| POST | `/api/config/restore` | Restore a backup, reload schedules | Body `SettingsBackup`. Returns `{restored, skipped}`. Configs outside the data directory are not restored |

### Filesystem

| Method | Path | Purpose | Key params / response |
|---|---|---|---|
| GET | `/api/filesystem/browse` | List a directory (pickers) | Query `path` (default: data directory), `filter` = `conf` (directories and `.conf` files, default) or `directories`. Returns `{path, entries: [{name, isDirectory, path}]}` |
| GET | `/api/filesystem/read` | Read a SnapRAID config of the UI (`403` for other files) | Query `path`. Returns `{content}` |
| GET | `/api/filesystem/versions` | Earlier versions of such a config | Query `path`. Returns `ConfigVersion[]`, newest first |
| POST | `/api/filesystem/write` | Write such a config (text editor) | Body `{path, content}` |

### Jobs

| Method | Path | Purpose | Key params / response |
|---|---|---|---|
| POST | `/api/snapraid/execute` | Start a job | Body `{command, configPath, args?}`: `command` is a `SnapRaidCommand` (`sync`, `scrub`, `check`, `fix`, `touch`, `status`, `diff`, …), `args` extra SnapRAID arguments, e.g. `["-p", "new"]`, `["-h"]` or `["--force-empty"]`. `409` if a job runs, or for `sync` while a disk is being replaced. Output via [WebSocket](#websocket) |
| GET | `/api/snapraid/current-job` | Running job or `null` | `RunningJob`: `{command, configPath, startTime, processId, aborting?, logFile?, progress?}` |
| GET | `/api/snapraid/last-job` | Last finished job or `null` | `FinishedJob`: `{command, processId, exitCode, aborted, error?, forceOption?, finishedAt}` |
| POST | `/api/snapraid/abort` | Abort the job (SIGINT) | `404` if none. Returns `{success}` |
| POST | `/api/snapraid/restore` | Restore files as at the last sync (`fix -d <disk> -f /<path>`), one job per disk | Body `{configPath, files: [{disk, path}]}`, paths from `diff`, at most 1000. `202`; `409` if a job runs. Stops after a failed fix |
| POST | `/api/snapraid/heal` | Repair bad blocks (`fix -e`), then `scrub -p bad` | Body `{configPath}`. `202`; `409` if a job runs. Scrubs only after a successful fix and if no other job started |
| GET | `/api/snapraid/history` | Last 50 jobs from `/execute` and wizards since start (in memory) | `CommandOutput[]` |

### Status and reports

| Method | Path | Purpose | Key params / response |
|---|---|---|---|
| GET | `/api/snapraid/status` | Run and parse `snapraid status`; records daily usage | Query `path`. Returns `{status: SnapRaidStatus, timestamp, exitCode}`. `409` with `busy: true` if a job or another process holds the lock. Without `path`: last status in the history |
| GET | `/api/snapraid/last-runs` | Last sync, scrub and fix, from the logs; in daemon mode sync, scrub and check, from the daemon's history | Query `path`. Returns `LastRuns` |
| GET | `/api/snapraid/diff` | `snapraid diff` (Changes page) | Query `path`. Returns `DiffReport`; new and changed files carry `size` (up to 50,000) |
| GET | `/api/snapraid/list` | `snapraid list` | Query `path`. Returns `ListReport` |
| GET | `/api/snapraid/protected-files` | Folder or search of the protected files | Query `path` and `folder` (empty: top) or `search`. Returns `ProtectedFolder` or `ProtectedSearch`, at most 200 files. Cached 10 minutes, re-read after a sync |
| GET | `/api/snapraid/dup` | Duplicates by content hash | Query `path`. Returns `DupReport`; vanished copies or originals are marked `gone` / `originalGone` |
| POST | `/api/snapraid/duplicates/delete` | Delete duplicates, only if both copies are unchanged since the last sync | Body `{configPath, files: [{disk, path, keepDisk, keepPath, size}]}`, at most 5000. Runs `diff` first; returns `{deleted, skipped: [{disk, path, reason}]}`, `reason`: `changed_since_sync`, `missing`, `size_differs`, `kept_copy_deleted`, `outside_disk`, `unknown_disk` or `failed`. `409` if a job runs |
| GET | `/api/snapraid/devices` | `snapraid devices` | Query `path`. Returns `DevicesReport` |
| GET | `/api/snapraid/check-report` | Findings of the last `check`, from its log | Query `path`. Returns `CheckReport`; `404` if none yet |
| GET | `/api/snapraid/usage-history` | Daily array usage | Query `path`. Returns `UsagePoint[]` |
| GET | `/api/snapraid/parity-usage` | Parity disk size and free space | Query `path`. Returns `ParityLevelUsage[]` |
| GET | `/api/snapraid/data-disk-usage` | Data disk size and free space | Query `path`. Returns `DataDiskUsage[]` |

### SMART and power state

| Method | Path | Purpose | Key params / response |
|---|---|---|---|
| GET | `/api/snapraid/smart` | `snapraid smart`, with CRC baseline; records daily history | Query `path`. Returns `SmartReport`: `{disks, arrayFailureProbability, timestamp, rawOutput}` |
| GET | `/api/snapraid/smart-history` | Daily SMART values per disk | Query `path` |
| GET | `/api/snapraid/smart-selftest` | Self-test status and log; does not wake disks | Query `path`. Returns `DiskSelfTest[]` |
| POST | `/api/snapraid/smart-selftest` | Start or stop self-tests | Body `{configPath, disks, action}`, `action`: `short`, `long`, `abort`. `409` while a job runs (not for `abort`). Returns `{failed: [{disk, error}]}` |
| GET | `/api/snapraid/probe` | Power state (`snapraid probe`) | Query `path`. Returns `ProbeReport`. `400` with `unsupported: true` if unsupported |
| POST | `/api/snapraid/power` | Spin up or down (`snapraid up` / `down`, always CLI) | Body `{configPath, action: "up" \| "down", disks?}`; no `disks` = whole array. `409` while a job runs; `500` with SnapRAID's last line on failure |

In demo mode (`SNAPRAID_DEMO=1`), `smart` and `probe` return generated values, and `status` shows the demo disks' sizes and scrub state.

### SnapRAID config editing

The editing calls (`add-*`, `remove-*`, `set-*`, `smartignore`) take `configPath` in the body, edit `snapraid.conf` line by line and return `{success, config: ParsedSnapRaidConfig}`.

| Method | Path | Purpose | Key params |
|---|---|---|---|
| GET | `/api/snapraid/parse` | Parse a config file | Query `path`. Returns `ParsedSnapRaidConfig` (no wrapper) |
| POST | `/api/snapraid/validate` | Check a config with `snapraid status` | Body `{configPath}`. Returns `{valid, exitCode, output}` |
| POST | `/api/snapraid/add-data-disk` | Add a `data` line, plus a `content` line in the disk's root | `diskName`, `diskPath` |
| POST | `/api/snapraid/add-parity-disk` | Add the next parity level (`parity`, `2-parity` … up to 6) | `parityPath` (must end in `.parity`) |
| POST | `/api/snapraid/remove-disk` | Remove the highest parity level | `diskType: "parity"`, `level?`. Data disks use `remove-data-disk` |
| POST | `/api/snapraid/add-exclude` | Add an `exclude` pattern | `pattern` |
| POST | `/api/snapraid/remove-exclude` | Remove an `exclude` pattern | `pattern` |
| POST | `/api/snapraid/add-content` | Add a `content` file | `contentPath` |
| POST | `/api/snapraid/remove-content` | Remove a `content` file | `contentPath` |
| POST | `/api/snapraid/set-pool` | Set or remove (empty value) the `pool` directory | `poolPath` |
| POST | `/api/snapraid/set-option` | Set or remove (`value: null`) `autosave` or `blocksize` | `option`, `value` (positive integer or `null`) |
| POST | `/api/snapraid/smartignore` | Ignore a SMART attribute, or stop ignoring it | `disk` (`*`: all), `attribute`, `ignore` |

### Disk wizards

| Method | Path | Purpose | Key params / response |
|---|---|---|---|
| POST | `/api/snapraid/remove-data-disk` | Point the disk at an empty directory, start `sync -E`, remove it from the config on success | Body `{configPath, diskName}`. `409` if a job runs or a disk is being replaced |
| GET | `/api/snapraid/replace-disk` | Replacement in progress or `null` | Query `path`. Returns `DiskReplacement` |
| POST | `/api/snapraid/replace-disk` | Point the disk at its new location, start `fix -d <disk>` | Body `{configPath, diskName, newPath}`; the directory must exist. `409` if a job or another replacement runs |
| POST | `/api/snapraid/replace-disk/step` | Run a step again or the next one | Body `{configPath, step, confirmed?}`: `fix`, `check` (`check -a -d`, data disks only) or `sync`; `fix` first. `409` for a `sync` without `confirmed` if `fix` did not restore everything or `check` found errors or failed (an aborted one does not count) |
| DELETE | `/api/snapraid/replace-disk` | Close or give up; the config keeps the new path | Query `path` |

### Logs

| Method | Path | Purpose | Key params / response |
|---|---|---|---|
| GET | `/api/logs` | List log files, newest first | `LogFile[]`: `{filename, path, command, timestamp, size, modified?, result?, configPath?}` |
| GET | `/api/logs/:filename` | Content of a log file | Returns `text/plain`; `404` if missing |
| DELETE | `/api/logs/:filename` | Delete a log file | |
| POST | `/api/logs/rotate` | Apply the retention from `config.json` now | Returns `{success, deleted}` |
| PUT | `/api/logs/retention` | Change the retention | Body `{maxFiles, maxAge}`: whole numbers up to 100000, `0` = no limit |

### Schedules

| Method | Path | Purpose | Key params / response |
|---|---|---|---|
| GET | `/api/schedules` | All schedules | `Schedule[]` |
| GET | `/api/schedules/:id` | One schedule | `404` if unknown |
| POST | `/api/schedules` | Create | Body: `name`, `command`, `configPath`, `cronExpression` (required); `args`, `maxDeletedFiles`, `maxUpdatedFiles`, `catchUp`, `touchBefore`, `scrubAfter`, `enabled` (optional). `201` with the `Schedule`; `400` on invalid cron |
| PUT | `/api/schedules/:id` | Update fields | Partial `Schedule`, e.g. `{skipNext: true}` skips the next timed run |
| POST | `/api/schedules/:id/run` | Run now with routine and checks, even if disabled | `202`; `404` if unknown, `409` if a job runs |
| DELETE | `/api/schedules/:id` | Delete a schedule | |
| POST | `/api/schedules/:id/toggle` | Enable or disable a schedule | Returns the updated `Schedule` |
| GET | `/api/schedules/next-runs` | Next run per active schedule | `{[id]: ISO string \| null}`. Registered after `/:id`, so requests resolve to `GET /api/schedules/:id`; use each schedule's `nextRun` |

### Notifications

| Method | Path | Purpose | Key params / response |
|---|---|---|---|
| GET | `/api/notifications` | Settings, SMTP password and ntfy token masked | `NotificationSettings` |
| PUT | `/api/notifications` | Save; a masked secret keeps the stored value | Body `NotificationSettings`. `400` if invalid |
| POST | `/api/notifications/test` | Test message with given, possibly unsaved settings | Body `{settings, channel?}`: `email`, `ntfy` or `webhook` (default: all enabled). Returns `NotificationTestResult[]` |
| POST | `/api/notifications/report` | Send the last 30 days' report (saved settings) | Result per channel |
| POST | `/api/notifications/heartbeat` | Ping the heartbeat URL (possibly unsaved) | Body `{settings}`. Returns `{ok, error?}` |

### Automation

| Method | Path | Description | Notes |
|---|---|---|---|
| GET | `/api/maintenance` | Docker pause, spindown, metrics and MCP settings | `MaintenanceSettings` |
| PUT | `/api/maintenance` | Save settings | Body: `MaintenanceSettings`. `400` if invalid |
| GET | `/api/maintenance/containers` | Containers on the Docker socket | Query `socket` (default: saved). Returns `DockerContainersReport`; `available: false` with the error if unreachable |
| GET | `/api/maintenance/spindown` | Watched disks, last activity, spin-down time | `SpindownStatus` |
| GET | `/api/setup/mounts` | Filesystems the setup wizard offers as disks | `MountCandidate[]`: `{path, device, fstype, totalBytes, usedBytes, freeBytes, empty, snapraidFiles}` from `df`, without virtual filesystems, system directories and files |
| POST | `/api/setup/create` | Write a new array's `snapraid.conf` into the data directory and add it | Body `{name, fileName, setup: {dataDisks: [{name, path}], parityPaths}}`. `400` with `problems` if incomplete or a path is no directory, `409` if the file exists. `201` with `{success, path}` |
| GET | `/api/home-assistant` | Settings (no broker password) and connection | `{settings: HomeAssistantSettings, status: {connected, error?, publishedAt?}}` |
| PUT | `/api/home-assistant` | Save and reconnect | Body `HomeAssistantSettings`; a masked password keeps the stored one. `400` if invalid |
| POST | `/api/home-assistant/test` | Connect with given, possibly unsaved settings | `{ok, error?}` |
| GET | `/api/metrics` | Prometheus metrics, see [Automation](automation.md#prometheus-metrics) | Text exposition format. No login; `Authorization: Bearer <token>` if a token is set (`401` otherwise), `404` while off |
| POST | `/api/mcp` | MCP over Streamable HTTP for AI agents, see [Automation](automation.md#ai-agents-mcp) | Stateless, JSON responses. No login; always `Authorization: Bearer <token>` (`401` otherwise), `404` while off |

See [Notifications](notifications.md) for the settings and the webhook payload.

## WebSocket

Connect to `/ws` on the UI's address; with login enabled, the upgrade needs the session cookie, and foreign origins get `403`. Server-to-client only: client messages are ignored. Every message is JSON with a `type`:

| `type` | When | Fields |
|---|---|---|
| `replay` | Right after connecting, if a job is running | `command`, `processId`, `output` (the last 64 KiB of output so far) |
| `output` | A chunk of stdout/stderr from the running job | `command` (`"scheduled"` for scheduled jobs, whose chunks start with `[Schedule: <id>]`), `chunk`, `timestamp` |
| `progress` | New progress of `sync`, `scrub`, `check` or `fix`, at most once per second | `command`, `processId`, `progress`: `{percent, processedMB, speedMBs?, etaMinutes?, temperature?}` |
| `complete` | A job finished (also aborted or failed runs) | `command`, `processId`, `exitCode`, `aborted`, `forceOption?` (`zero`, `empty` or `uuid`), `timestamp` |
| `error` | A job could not be run at all (e.g. the binary is missing) | `command`, `processId?`, `error`, `timestamp` |
| `status` | After a `status` or `diff` started through `/api/snapraid/execute` | `status` (`SnapRaidStatus`). The current UI does not use it |

Example:

```json
{"type":"progress","command":"sync","processId":"sync-1759651200000","progress":{"percent":42,"processedMB":12873,"speedMBs":180,"etaMinutes":7}}
```
