---
description: "Set up SnapRAID UI for development: demo sandbox, project layout, tests, translations, image and releases."
---

# Development

From a fresh clone to a running setup, tests, builds and releases. For how the pieces fit together, see [Architecture](architecture.md).

## Requirements

| Tool | Version | Needed for |
|---|---|---|
| [Bun](https://bun.com/) | as in `packageManager` of the root `package.json` (CI and the image use the same) | Everything JavaScript: backend and tests, installing, Vite, Vitest, Playwright's test runner (`bun --bun playwright test`), the standalone binary |
| `curl`, `tar`, `gcc`, `make` | | Building SnapRAID for the demo sandbox (`scripts/dev/setup.sh`) |
| SnapRAID | 14.0 or newer | Only for a real array without `--demo`; on your `PATH` or set via `SNAPRAID_BIN` |
| Docker or Podman | | Only for building the image |

## Getting started

```bash
git clone https://github.com/firsttris/snapraid-ui
cd snapraid-ui
bun install           # all packages of the workspace, from the one bun.lock
bun run demo          # sandbox with fake disks, no real array needed
```

Open **http://localhost:3000**. The frontend dev server runs on port 3000, the backend API and WebSocket on port 8080.

Two scripts in the root `package.json` start it:

| Command | Data directory | SnapRAID binary | Extra |
|---|---|---|---|
| `bun run dev` | `./snapraid/` (created on first start, ignored by git) | `snapraid` from your `PATH` | Works against your real configs |
| `bun run demo` | `scripts/dev/sandbox/` | `scripts/dev/bin/snapraid` | Runs `scripts/dev/setup.sh` first (stops if it fails), sets `SNAPRAID_EXTRA_ARGS=--test-skip-device` and `SNAPRAID_DEMO=1` |

Both run `dev:server` (`bun run dev` in `apps/server/`: `bun --watch`, restarts on changes) and `dev:web` (`bun run dev` in `apps/web/`: Vite with hot reload) with `bun run --parallel`:

- Each line gets the script's name as prefix; if one script fails, the other stops.
- In a terminal both set `FORCE_COLOR=1` to keep colours through the pipe.
- `Ctrl+C` stops both; `Ctrl+Z` suspends both, `fg` resumes them.

To use separate terminals, run `bun run dev:server` and `bun run dev:web`. Set `SNAPRAID_BASE_PATH` and friends first (see [Configuration](configuration.md)), else the backend uses `snapraid/` in the repository's root (`../../snapraid` from `apps/server/`).

> [!NOTE]
> Open the dev frontend as `http://localhost:3000`, not via a LAN IP: it calls the backend at `http://localhost:8080` (`apps/web/src/lib/api/constants.ts`), which only accepts credentials from the same hostname.

**Production build, as in the image:** `bun run build` in `apps/web/`, then `bun run start` in `apps/server/`. The backend finds `apps/web/.output/` and serves UI, API and WebSocket on port 8080; without a build, only the API.

<details>
<summary>Stopping leftover processes</summary>

```bash
pgrep -af "src/main.ts"                                   # show running backends
pkill -f "bun.*src/main.ts"
pkill -f "vite dev"
```

</details>

## Demo sandbox

`scripts/dev/setup.sh` (run by `bun run demo`, a no-op once everything exists):

- builds SnapRAID (`SNAPRAID_VERSION`, default 15.3) from the release tarball into `scripts/dev/bin/snapraid`, cached in `scripts/dev/.cache/`;
- installs the packages (`bun install --frozen-lockfile` in the root) if `apps/server/node_modules/` is missing;
- creates `scripts/dev/sandbox/` with the array "Media Array": four data "disks" (`disks/disk1`–`disk4`) and a parity disk (`disks/parity1`) with random files, `snapraid.conf` and `config.json`;
- fills every page: duplicate files, real sync, scrub, touch, `diff` and `status` runs, pending changes, and (`apps/server/scripts/seed-demo.ts`) a backdated history of logs, disk usage, schedules and automation.

The sandbox disks are directories on one filesystem (hence `--test-skip-device`) with a few KiB and no SMART data, so `SNAPRAID_DEMO=1` makes the backend answer like a real home server (`apps/server/src/system/demo.ts`):

| What | Demo answer |
|---|---|
| `smart`, `probe` | Generated, in the real log format: healthy HDD, SSD, HDD with growing reallocated sectors, sleeping 16 TB disk, 18 TB parity |
| `status` | The sandbox's log with those disks' sizes, file counts, fragmentation and a scrub that keeps up |
| Disk usage (`df`), parity file size | The same disks, not the host's filesystem |
| Docker | Three containers (immich, jellyfin, nextcloud) that can be paused and resumed |

```bash
scripts/dev/setup.sh --reset                         # recreate the sandbox from scratch
DISKS_DIR=/mnt scripts/dev/setup.sh --reset          # the disks at /mnt/disk1 … /mnt/parity1, as the screenshots show them
SNAPRAID_VERSION=15.3 scripts/dev/setup.sh --reset  # build another SnapRAID release
```

> [!WARNING]
> `--reset` deletes the sandbox disks. The script refuses a disk directory that has files but no `.snapraid-ui-sandbox` marker.

`scripts/dev/bin/`, `scripts/dev/.cache/` and `scripts/dev/sandbox/` are ignored by git.

## Project structure

```text
package.json           the Bun workspace (apps/*, packages/*, e2e) and packageManager; dev, demo
bun.lock               the one lockfile of all packages
bunfig.toml            linker = "isolated": each package sees only its own dependencies
tsconfig.base.json     shared compiler options
apps/server/           backend; src/ by domain, see the module map in architecture.md
apps/web/              frontend: src/, messages/ (UI texts), project.inlang/, scripts/, public/
packages/shared/       @snapraid-ui/shared: types and logic of backend and frontend (src/)
docker/                Dockerfile, Compose file, Quadlet units
scripts/build-binary.sh  the standalone binary
scripts/install.sh     installer of the binary with a systemd service, attached to each release
scripts/dev/setup.sh   demo sandbox
scripts/social-preview/  the social preview image
e2e/                   end-to-end tests (Playwright)
```

- Both apps import the shared package as `@shared/…`: `paths` in `apps/server/tsconfig.json` and `apps/web/tsconfig.json` map it to `node_modules/@snapraid-ui/shared/src/*` (Bun resolves it at runtime too).
- Keep `packages/shared/` free of Bun-, Node- or browser-specific APIs.
- Backend modules: [module map](architecture.md#backend).

## Scripts

Frontend: `bun run <script>` in `apps/web/` (`package.json`; Vite and Vitest run with `bun --bun`):

| Script | What it does |
|---|---|
| `dev` | Vite dev server on port 3000 |
| `build` | Production build into `.output/` |
| `serve` | `vite preview` of the build |
| `paraglide` | Compile `messages/*.json` into `src/paraglide/` |
| `typecheck` | `paraglide`, then `tsc --noEmit` |
| `test` | Vitest, single run |
| `check` / `lint` / `format` | Biome check (lint + format + import order) / lint only / format only |
| `generate-pwa-assets` | Regenerate `favicon.ico`, PWA and Apple icons from `public/favicon.svg` |
| `release` | Create and push a release tag, see [Releases](#ci-and-releases) |

Backend: `bun run <script>` in `apps/server/` (`package.json`):

| Script | What it does |
|---|---|
| `dev` | Run `src/main.ts` with `bun --watch` |
| `start` | Run `src/main.ts`, as the image does |
| `typecheck` | `tsc --noEmit` over `src/`, `scripts/` and `packages/shared/src/` |
| `test` | `bun test` |

Bun has no permission flags: the backend has the rights of the user that runs it, in the container as on the host.

## Tests

```bash
(cd apps/server && bun test)             # as in CI
(cd apps/web && bun run test)

# Also run the engine contract against the SnapRAID CLI, with the binary from scripts/dev/setup.sh
(cd apps/server && SNAPRAID_BIN=../../scripts/dev/bin/snapraid SNAPRAID_EXTRA_ARGS=--test-skip-device bun test)
```

**Engine contract against snapraid-daemon too:** build it (`./autogen.sh && ./configure && make` in a checkout of [snapraid-daemon](https://github.com/amadvance/snapraid-daemon), and SnapRAID 15 the same way), then start it in the foreground for a throwaway array:

```bash
snapraidd -f -c snapraidd.conf -C snapraid.conf -p snapraidd.pid
(cd apps/server && SNAPRAID_TEST_DAEMON_URL=http://127.0.0.1:7627 SNAPRAID_TEST_DAEMON_CONF=/path/to/snapraid.conf bun test)
```

> [!WARNING]
> The test adds files to the array's first data disk. Use a throwaway array.

- In `snapraidd.conf` set `net_port = 127.0.0.1:7627` and leave `maintenance_schedule` empty.
- The daemon runs only a real binary as `sys_engine`, no script. For disks sharing one filesystem, use a small compiled wrapper that adds `--test-skip-device`.

**Backend** tests use `bun:test`:

- `assertThrows` / `assertRejects` (`__tests__/assert-error.ts`) where a test needs the error.
- Parser tests run on real SnapRAID logs in `apps/server/src/parsers/__tests__/fixtures/`; when the log format changes, add or update a fixture from a real run.
- The [engine contract](architecture.md#snapraid-engine) runs against the CLI engine only with `SNAPRAID_BIN` and `--test-skip-device` set, else it shows as *skipped*.

**Frontend** tests use Vitest (`apps/web/src/lib/__tests__/`), including the [translation checks](#translations). Run them from `apps/web/`: they read `messages/` and `../server/src` by relative path.

### End-to-end tests

`e2e/` drives the whole application in Chromium (Playwright) against real SnapRAID and snapraid-daemon on throwaway arrays, checking backend, frontend and Docker image the way a user would notice.

| Test | What it covers |
|---|---|
| `array.spec.ts` | Dashboard; sync with preview; bit rot found by scrub and repaired; restoring deleted files; spin up and down |
| `schedules.spec.ts` | Nightly routine; syncs skipped for an unmounted disk or mass changes; *Skip next run* |
| `setup.spec.ts` | Setup wizard after a first start; setups without or with too small parity refused |
| `changes.spec.ts` | *Changes*: restoring deleted and encrypted files with their ownership; new and moved files; sync preview |
| `files.spec.ts` | *Duplicates* deletion (a changed copy stays); *Protected files* search and folders |
| `smart.spec.ts` | SMART self-tests, with a stand-in `smartctl` (`e2e/harness/bin/smartctl`) |
| `replace.spec.ts` | Replacing a failed data disk in the wizard |
| `home-assistant.spec.ts` | Discovery, state and buttons against an MQTT broker in the test |
| `monitoring.spec.ts` | Heartbeat and Prometheus metrics (refused without token) |
| `mcp.spec.ts` | MCP endpoint: token, read only until *Allow actions*, a sync by an agent |
| `notifications.spec.ts` | Webhook: test message, failed job, monthly report |
| `config.spec.ts` | Adding a data disk; managing and setting up arrays |
| `protection.spec.ts` | Dashboard checklist; restoring an earlier `snapraid.conf`; log retention |
| `docker.spec.ts` | Container paused during a sync; skipped without a Docker daemon |
| `daemon.spec.ts` | Daemon mode: *Test connection*, a sync as a snapraid-daemon task |
| `login.spec.ts` | Login: password change, passkeys; skipped against the image |
| `binary.spec.ts` | The binary ignores `.env` and `bunfig.toml` in its working directory; only with `E2E_BINARY` |

```bash
cd e2e
bun install                             # the whole workspace, from the root's bun.lock
bun --bun playwright install chromium   # once
bun run setup                           # builds the tools into e2e/.tools, needs autoconf, automake, zlib1g-dev
bun run test                            # builds the frontend, starts everything, runs the tests (about 2 min);
                                        # the backend runs with the packages of apps/server/
bun run test:image                      # the same tests against the Docker image built from docker/Dockerfile
E2E_BINARY=../dist/snapraid-ui-linux-x86_64 bun run test   # against the standalone binary, see below
```

- `bun run setup` builds SnapRAID 15.3 (the version of the image) from the release tarball for SnapRAID UI's own jobs, plus SnapRAID from git (`SNAPRAID15_REF`) and snapraid-daemon at `apps/server/src/engine/REVIEWED_DAEMON_VERSION`.
- The test disks share one filesystem, so SnapRAID runs with `--test-skip-device`: the backend via `SNAPRAID_EXTRA_ARGS`, the daemon via a compiled wrapper as `sys_engine`.
- `e2e/harness/global-setup.ts` recreates `e2e/.run/` each run (data directory, arrays, server logs) and starts snapraid-daemon and the backend (`PORT`, `SNAPRAID_BASE_PATH`, `SNAPRAID_BIN` point into `e2e/`), which serves the production frontend.
- Each test adds its own array through the API; the `app` fixture removes it and the schedules. Tests run one after the other.

| Variable | Effect |
|---|---|
| `E2E_IMAGE=<image>` | A container replaces the backend, as in `docker/docker-compose.yml`: data in `/app/snapraid`, arrays at the host's paths, Docker socket mounted, host network (UI on port 80, daemon and webhook receiver on `127.0.0.1`) |
| `E2E_BINARY=<path>` | The standalone binary replaces the backend's sources, same environment, nothing is built |
| `E2E_SKIP_BUILD=1` | Skips the frontend build of a local run |

A failed test leaves a trace (`bun --bun playwright show-trace e2e/test-results/…/trace.zip`) and server logs in `e2e/.run/*.log`; CI uploads both.

## Linting and type checking

| | Command | Where |
|---|---|---|
| Frontend lint + format | `bunx biome check` (add `--write` to fix) | `apps/web/` |
| Frontend types | `bun run typecheck` | `apps/web/` |
| Backend types | `bun run typecheck` | `apps/server/` |

- Biome (`apps/web/biome.json`): recommended rules, 2-space indentation, single quotes (double in JSX), no semicolons, organized imports. Covers `apps/web/src/` except `routeTree.gen.ts`, `src/paraglide/` and `styles.css`.
- The backend has no linter: follow the existing style (double quotes, semicolons).
- `bun run typecheck` in `apps/web/` compiles the Paraglide messages first, since components import the generated `src/paraglide/`.

## Translations

English, German and Italian, in `apps/web/messages/{en,de,it}.json` (inlang message format, `@inlang/plugin-message-format`); `en` is the base locale (`apps/web/project.inlang/settings.json`). Placeholders: `{name}`.

- **Frontend:** `import * as m from '../paraglide/messages'` (relative path), then `m.key({ … })`.
- **Backend:** for user-facing errors return `msg("server_error_…", { … })` from `@shared/i18n.ts` (`packages/shared/src/i18n.ts`); `localizeServer()` renders it in the UI language.
- **Notification texts** are not in the message files but in `apps/server/src/notifications/notification-events.ts` and `apps/server/src/routes/notifications.ts`, one block per language.

To add, change or remove a key in all three files at once, use the helper script from `apps/web/`:

```bash
python3 scripts/add-messages.py '{"dashboard_new_hint": {"en": "Hello {name}", "de": "Hallo {name}", "it": "Ciao {name}"}}'
python3 scripts/add-messages.py --remove dashboard_new_hint old_key
```

Every key needs all three languages, else the script exits with an error. Existing keys are overwritten. A file lock lets several editors (or agents) run it in parallel.

`apps/web/src/lib/__tests__/i18n.test.ts` fails when:

- a language is missing a key, has an empty text, or uses different placeholders than English;
- a key is not used anywhere in the frontend or backend code;
- the code uses a key (`m.key(` or `msg("key"`) that does not exist.

Adding a language also means changing:

- `locales` in `project.inlang/settings.json`;
- the locale list in `scripts/add-messages.py` and `i18n.test.ts`;
- the `language` type of `NotificationSettings` in `packages/shared/src/types.ts`;
- the backend's notification texts.

## UI components

[shadcn/ui](https://ui.shadcn.com/) on Radix UI and Tailwind CSS v4, icons from [lucide](https://lucide.dev/). `apps/web/components.json` sets the *new-york* style, base color *zinc*, CSS variables in `src/styles.css` and the aliases `@/components/ui`, `@/lib/utils` and `@/hooks`.

The primitives in `apps/web/src/components/ui/` are the project's own and can be edited. Add another with the shadcn CLI in `apps/web/`:

```bash
bunx shadcn@latest add popover
```

- Use the color tokens (`bg-background`, `text-muted-foreground`, …) from `src/styles.css`, not fixed colors, so light and dark theme work.
- Charts: Chart.js via `react-chartjs-2`; command palette: `cmdk`; toasts: `sonner`.

## Building the image

From the repository root:

```bash
docker build -f docker/Dockerfile -t snapraid-ui .
# pin another SnapRAID release
docker build -f docker/Dockerfile --build-arg SNAPRAID_VERSION=15.3 -t snapraid-ui .
# or build and start with Compose
docker compose -f docker/docker-compose.yml up --build
```

The build context is the whole repository; `.dockerignore` leaves out `node_modules`, test files, local `snapraid/` data, `scripts/dev/` and `e2e/` (except `e2e/package.json`, for the lockfile). See [Architecture](architecture.md#container-layout) for the stages and [Installation](installation.md) for running the image.

## Building the binary

`scripts/build-binary.sh` builds one executable with [`bun build --compile`](https://bun.com/docs/bundler/executables): backend, built frontend, `apps/web/package.json` (version) and the docs (for MCP). Only SnapRAID needs installing besides. It needs Bun and `bun install` in the root; Bun downloads another architecture's runtime on the first cross-compile:

```bash
scripts/build-binary.sh                              # the host's architecture: dist/snapraid-ui-linux-x86_64
scripts/build-binary.sh bun-linux-x64 bun-linux-arm64   # both, cross-compiled
SKIP_FRONTEND_BUILD=1 scripts/build-binary.sh        # with apps/web/.output as it is

dist/snapraid-ui-linux-x86_64 --version
PORT=8080 SNAPRAID_BASE_PATH=$PWD/snapraid dist/snapraid-ui-linux-x86_64
```

It reads the image's environment variables ([Configuration](configuration.md)); without `SNAPRAID_BASE_PATH` the data directory is `./snapraid`. Internals: [Architecture](architecture.md#standalone-binary).

### Dependency updates

[Renovate](https://github.com/apps/renovate) (`.github/renovate.json5`) opens a pull request per new release and lists open ones in the "Dependency Dashboard" issue.

| Pull request | What it moves | Merges itself? |
|---|---|---|
| SnapRAID | The pinned release, see [Updating SnapRAID](#updating-snapraid) | No |
| Bun | `packageManager` in the root `package.json` (the workflows' `bun-version-file`) and the image's `oven/bun` stages, the final one included | No |
| The rest (packages, actions, images; settings shared via [firsttris/workflows](https://github.com/firsttris/workflows#renovate-in-every-project)) | Minor and patch in one PR on the 1st of the month; majors only when ticked in the Dashboard; security fixes at once | Minor and patch, when CI is green |

### Updating SnapRAID

The image pins one SnapRAID release, which the parsers are tested against. [Renovate](#dependency-updates) opens a pull request for a newer stable one, changing the version everywhere: `docker/Dockerfile`, `docker/README.md`, `scripts/dev/setup.sh`, `e2e/scripts/setup-tools.sh` (with `SNAPRAID15_REF`), `scripts/install.sh`, the version check in `ci.yml` and these docs. Its end-to-end tests build and run the new release. Before merging:

1. Read SnapRAID's `HISTORY` for changes to the structured log (`--log`).
2. Run `SNAPRAID_VERSION=<new> scripts/dev/setup.sh --reset`, start `bun run demo` and run status, diff, sync, scrub, check, list, dup, touch and smart in the UI.
3. For a major version, compare the log tags with the fixtures in `apps/server/src/parsers/__tests__/fixtures/`.

### Watching snapraid-daemon

Jobs, status, diff, SMART and power state go through the [SnapRAID engine](architecture.md#snapraid-engine), which runs on the CLI or on snapraid-daemon. A weekly workflow (`upstream-release.yml`) opens an issue when the daemon has a tag newer than `apps/server/src/engine/REVIEWED_DAEMON_VERSION`. Then follow [Keeping the engine in line with snapraid-daemon](architecture.md#keeping-the-engine-in-line-with-snapraid-daemon); above all, extend the interface where the daemon gained an API for something CLI-only.

## CI and releases

GitHub Actions workflows in `.github/workflows/`:

| Workflow | Trigger | What it does |
|---|---|---|
| `ci.yml` | Push and pull request to `master`; called by the release workflow | See the jobs below |
| `release.yml` | Push of a `v*` tag; manual run | See below |
| `bump.yml` | Manual run | Raises the version in `apps/web/package.json` (patch, minor, major), commits, tags `vX.Y.Z`, starts `release.yml` (shared [`bump-version`](https://github.com/firsttris/workflows#bump-version)) |
| `upstream-release.yml` | Mondays 06:00 UTC; manual run | Issue with checklist for a newer snapraid-daemon tag, release candidates included |
| `docs.yml` | Pull request or push to `master` changing `docs/` or `website/`; manual run | Builds with [Astro Starlight](https://starlight.astro.build/) and [@speicherstadt/docs](https://github.com/Speicherstadt/bausteine), checks links, anchors and search data (`website/scripts/check-dist.ts`), publishes https://firsttris.github.io/snapraid-ui/ from `master` only. Locally in `website/`: `bun install`, `bun run dev` |

**CI jobs:**

- **Backend:** `bun install --frozen-lockfile` (in the root), `bun run typecheck`, `bun test`.
- **Frontend:** `bun install --frozen-lockfile`, `bunx biome check`, `bun run typecheck`, `bun run test`, `bun run build`.
- **[End-to-end](#end-to-end-tests):** against the local build, the Docker image (release's registry cache) and the standalone binary (x86_64 and arm64 built, x86_64 tested), each in two parallel shards. Built tools and apt packages are cached; failures upload traces and server logs.
- **Installer:** `shellcheck`, then `scripts/install.sh` with the built binary on a systemd runner (SnapRAID from source, login, update, uninstall).

**Release:**

- CI runs unless `master`'s CI already passed for the same code (a *Bump version* commit only changes the version), then the shared Docker release workflow of `firsttris/workflows`.
- A tag `vX.Y.Z` publishes `tristanteu/snapraid-ui:X.Y.Z`, `:X.Y` and `:latest`, updates the Docker Hub description, creates the GitHub release and attaches the x86_64 and arm64 binaries, `SHA256SUMS` and `scripts/install.sh` as `install.sh`.
- A manual run on `master` pushes `:edge`, without a release.

The version lives in `apps/web/package.json`; the tag is `v` + that version (checked by the release), and the sidebar shows it bottom left. To release, run *Bump version* in the Actions tab, or from `apps/web/`:

```bash
bun run release minor    # patch (default), minor, major or x.y.z: raises package.json, commits, tags vX.Y.Z and pushes
```

## Screenshots

The pictures in the README and docs (`docs/screenshot*.png`, `docs/screenshots/`) come from the demo sandbox: `e2e/screenshots/readme.spec.ts` (`e2e/playwright.screenshots.config.ts`) recreates it (`scripts/dev/setup.sh --reset`), builds the frontend, starts the backend in demo mode and takes them in English at 1280 × 900, device scale factor 2. Run as root with the disks at `/mnt`, or without `DISKS_DIR` with sandbox paths:

```bash
cd e2e
DISKS_DIR=/mnt bun run screenshots
```

After a change to the look, run **Update screenshots** (Actions → Run workflow, `.github/workflows/screenshots.yml`) on the branch: it takes them in the official Playwright image and commits changed ones. `docs/screenshots/daemon.png` (two snapraid-daemon instances) is still taken by hand.

## Social preview image

`docs/social-preview.png` (1280 × 640) is what GitHub shows when the repository is shared. It is rendered from `scripts/social-preview/social-preview.html` with the dark dashboard screenshot, also by the screenshots run. To render it alone, then upload it under *Settings → General → Social preview*:

```bash
sh scripts/social-preview/render.sh
```

## Contributing

Issues and pull requests are welcome at [github.com/firsttris/snapraid-ui](https://github.com/firsttris/snapraid-ui). Before opening a pull request, run what CI runs:

```bash
cd apps/web && bunx biome check && bun run typecheck && bun run test
cd apps/server && bun run typecheck && bun test
```

Conventions:

- Read SnapRAID's structured log, not console text, for data from a run. Add a fixture from a real run for new parsers.
- New user-facing texts go into all three message files (`add-messages.py`); backend errors use `msg()`.
- Types shared by backend and frontend belong in `packages/shared/src/types.ts`.
- When you add or change an endpoint, update the [API reference](architecture.md#api-reference).
