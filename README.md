<div align="center">

<h1>Your SnapRAID array at a glance, not in a log file.</h1>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot.png" alt="SnapRAID UI dashboard: array health, last sync and scrub, scrub coverage, next job and usage per disk" width="900">
</picture>

**A modern, self-hosted web interface for [SnapRAID](https://www.snapraid.it/): for your home server or NAS.**

Sync, scrub and schedule, watch your disks and their SMART health, restore files and replace a failed disk, all from
any browser. One Docker image with SnapRAID 15 included, or one installer, without touching the command line.

[![CI](https://github.com/firsttris/snapraid-ui/actions/workflows/ci.yml/badge.svg)](https://github.com/firsttris/snapraid-ui/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/firsttris/snapraid-ui?logo=github&label=release)](https://github.com/firsttris/snapraid-ui/releases/latest)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)
[![Docs](https://img.shields.io/badge/docs-firsttris.github.io%2Fsnapraid--ui-4f46e5?logo=astro&logoColor=white)](https://firsttris.github.io/snapraid-ui/)
[![Docker Pulls](https://img.shields.io/docker/pulls/tristanteu/snapraid-ui?logo=docker&logoColor=white)](https://hub.docker.com/r/tristanteu/snapraid-ui)

[Why?](#why-snapraid-ui) •
[Features](#features) •
[Quick start](#quick-start) •
[FAQ](#faq) •
[Documentation](https://firsttris.github.io/snapraid-ui/) •
[Development](#development)

🖼️ **[Tour in pictures](https://firsttris.github.io/snapraid-ui/)**: dashboard, integrity, SMART, schedules and restoring files, without installing anything

🤖 **Let an agent set it up**: give Claude Code or another coding agent this repository and SSH access to your server, see [Quick start](#quick-start)

<sub>Deutsch: SnapRAID UI ist eine selbst gehostete Weboberfläche für SnapRAID: Sync, Scrub und Zeitpläne, SMART-Werte, Benachrichtigungen, Dateien wiederherstellen und Platten tauschen, im Browser statt per Cron und Logdatei. Die Oberfläche gibt es auf Deutsch, Englisch und Italienisch, die [Dokumentation](https://firsttris.github.io/snapraid-ui/) auf Englisch. **Want SnapRAID UI in your language? [Open an issue](https://github.com/firsttris/snapraid-ui/issues/new)**; the texts live in `apps/web/messages/`.</sub>

</div>

> [!NOTE]
> **Independent project:** SnapRAID UI is not part of SnapRAID. It runs the unchanged `snapraid` binary on your
> existing `snapraid.conf`, parity and content files, so you can go back to the command line anytime. It needs
> SnapRAID 14 or newer, which the image and the installer bring along, see [Quick start](#quick-start).

## Why SnapRAID UI?

**Your disks deserve more than a cron job and a log file nobody reads.** 💾

SnapRAID is a great way to protect a home server's disks, but day to day it means cron jobs, log files and remembering
the right flags. SnapRAID UI puts all of it in one place: a web app you run on the same server as your array.

**For whom?** Anyone with a home server or NAS whose disks SnapRAID protects, or should: media libraries, photo
collections, backups. Whether you set up a new array or already have one, with one array or several.

- **See the state of your array at a glance** instead of reading `snapraid status` output
- **Run and schedule jobs with a click**, with live output and a log of every run
- **Hear about problems right away** through push, e-mail or webhook, before a second disk fails
- **Get guided through the hard parts**, like replacing a failed disk or a run SnapRAID stopped for safety

## Features

In short per area; the details are on the linked page of the [documentation](https://firsttris.github.io/snapraid-ui/).

| Area | What SnapRAID UI does |
|---|---|
| 📊 [Array overview](https://firsttris.github.io/snapraid-ui/usage.html) | Health, last sync and scrub, scrub coverage, next job; usage, files and parity headroom per disk; usage history and a forecast of when each disk is full |
| ⚡ [Commands](https://firsttris.github.io/snapraid-ui/usage.html) | Sync with preview, scrub plans, check, fix; live output while a job runs; clear explanations when SnapRAID stops a run for safety |
| 🔍 [Integrity](https://firsttris.github.io/snapraid-ui/usage.html) | What needs attention, scrub coverage and how old the checked blocks are; changes since the last sync (new with folder sizes, deleted, changed, moved); repair and verify bad blocks with one click |
| ♻️ [Restore](https://firsttris.github.io/snapraid-ui/usage.html) | Deleted and changed files back from parity to their state of the last sync, picked from a list, with the owner and permissions of their folder |
| 🗂️ [Protected files](https://firsttris.github.io/snapraid-ui/usage.html) | "Is my file protected?": search the protected files, see which disk they are on and sizes per folder; duplicates: choose the copy that stays, the others are deleted safely |
| 🗓️ [Scheduling](https://firsttris.github.io/snapraid-ui/scheduling.html) | Cron schedules without editing a crontab, nightly routine (touch, sync, then scrub), sync guard against mass deletions, skip the next run or run it right now |
| 🔔 [Notifications](https://firsttris.github.io/snapraid-ui/notifications.html) | ntfy, e-mail or webhook, and a heartbeat for healthchecks.io or Uptime Kuma |
| 🩺 [SMART](https://firsttris.github.io/snapraid-ui/smart.html) | Health, temperature and failure probability, attributes explained in plain words, short and long self-tests in the browser, warns about a disk that is not mounted before a sync drops its files |
| 🧰 [Disks](https://firsttris.github.io/snapraid-ui/disks.html) | Setup wizard that writes `snapraid.conf` and runs the first sync, visual and text editor for `snapraid.conf`, wizards to replace or remove a disk, backup and restore of all settings |
| 🤖 [Automation](https://firsttris.github.io/snapraid-ui/automation.html) | Pauses Docker containers during sync and scrub, spins idle disks down, Prometheus metrics, Home Assistant via MQTT discovery, [snapraid-daemon](#snapraid-ui-and-the-alternatives) |
| 📜 [Logs](https://firsttris.github.io/snapraid-ui/logs.html) | Every run with result, figures and raw output, searchable and filterable, with retention |

Also: light and dark theme, works on the phone and installs as an [app](https://firsttris.github.io/snapraid-ui/installation.html#install-as-an-app),
[command palette](https://firsttris.github.io/snapraid-ui/usage.html) (<kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>K</kbd>),
optional [login with passkeys](https://firsttris.github.io/snapraid-ui/security.html#passkeys) or behind an
[authentication proxy](https://firsttris.github.io/snapraid-ui/security.html#using-an-authentication-proxy-instead),
a [REST API and WebSocket](https://firsttris.github.io/snapraid-ui/architecture.html#api-reference),
English, German and Italian.

### Ask Claude about your array

SnapRAID UI has an [MCP](https://modelcontextprotocol.io) endpoint, so Claude and other AI agents can answer questions
from the real state of your server and from this documentation, and, if you allow it, start a sync when you ask.
Open **Automation → AI agent (MCP)**, switch it on, and run the command from the card on your computer:

```bash
claude mcp add -s user --transport http snapraid http://<your-server>:3000/api/mcp --header "Authorization: Bearer <token>"
```

Then ask *"How is my array doing?"* or *"Why did last night's sync fail?"*. It only reads until you tick
*Allow actions*. Claude Desktop, Cursor and what to keep in mind:
[AI agents (MCP)](https://firsttris.github.io/snapraid-ui/automation.html#ai-agents-mcp).

## Screenshots

<table>
  <tr>
    <td colspan="2"><a href="docs/screenshots/integrity.png?raw=true"><img src="docs/screenshots/integrity.png" alt="Integrity page: what needs attention, scrub coverage and the age of the checked blocks"></a><br><sub><b>Integrity</b>: what needs attention, scrub coverage and how old the checked blocks are</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/smart.png?raw=true"><img src="docs/screenshots/smart.png" alt="SMART monitoring with per-disk health and attributes"></a><br><sub><b>SMART</b>: health, temperature and failure probability per disk</sub></td>
    <td width="50%"><a href="docs/screenshots/logs.png?raw=true"><img src="docs/screenshots/logs.png" alt="Log history with run overview"></a><br><sub><b>Logs</b>: every run with result, figures and raw output</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/schedules.png?raw=true"><img src="docs/screenshots/schedules.png" alt="Scheduled jobs"></a><br><sub><b>Schedules</b>: nightly sync with touch and scrub, weekly scrub, SMART check</sub></td>
    <td width="50%"><a href="docs/screenshots/notifications.png?raw=true"><img src="docs/screenshots/notifications.png" alt="Notification channels and events"></a><br><sub><b>Notifications</b>: ntfy, e-mail or webhook</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/command-palette.png?raw=true"><img src="docs/screenshots/command-palette.png" alt="Command palette"></a><br><sub><b>Command palette</b>: run commands and jump to pages</sub></td>
    <td width="50%" align="center"><a href="docs/screenshots/mobile.png?raw=true"><img src="docs/screenshots/mobile.png" alt="Dashboard on a phone" width="45%"></a><br><sub><b>On the phone</b></sub></td>
  </tr>
</table>

## SnapRAID UI and the alternatives

SnapRAID UI works on your existing `snapraid.conf`, parity and content files: nothing is converted, and switching
back is just as easy. What changes is who runs SnapRAID; make sure only one scheduler does.

| | What it is | Switching to SnapRAID UI |
|---|---|---|
| Command line and cron | `snapraid sync` and `scrub` by hand or from a crontab | Add your `snapraid.conf` under *Manage arrays*, move the cron jobs to the [scheduler](https://firsttris.github.io/snapraid-ui/scheduling.html) |
| snapraid-runner and similar scripts | Scripts that run sync and scrub from cron and send a mail | Same as above; the nightly routine, [sync guard](https://firsttris.github.io/snapraid-ui/scheduling.html#sync-guard) and [notifications](https://firsttris.github.io/snapraid-ui/notifications.html) replace the script |
| [snapraid-daemon](https://github.com/amadvance/snapraid-daemon) | The SnapRAID author's lean background service with a REST API, a scheduler and a web interface | No switch needed: SnapRAID UI can [hand its jobs to the daemon](https://firsttris.github.io/snapraid-ui/automation.html#snapraid-daemon-experimental) and keeps schedules, notifications, Docker pause and spindown |
| SnapRAID 12.x from your distribution | The version most distributions still ship | Use the bundled SnapRAID 15: it reads the same parity and content files and adds the structured log SnapRAID UI needs |

## Quick start

SnapRAID UI runs as a single container (`tristanteu/snapraid-ui`, amd64 and arm64) with SnapRAID 15 and `smartctl`
included, or as a systemd service on the host. You need a Linux server with your data and parity disks mounted.

Pick the way that suits your server:

- **Docker run:** one command, below. Mount your disks at the same paths as on the host, so the paths in
  `snapraid.conf` stay valid; `--privileged` is only needed for SMART data and the disk power state.
- **Docker Compose or Podman Quadlet:** the files and steps are under
  [Installation](https://firsttris.github.io/snapraid-ui/installation.html#docker-compose).
- **Without Docker:** the [installer](https://firsttris.github.io/snapraid-ui/installation.html#without-docker) sets
  up a systemd service (amd64, arm64) and builds SnapRAID 15 too, if the host has no 14+. It prints the address and a
  generated login; run it again to update.
  `curl -fsSL https://github.com/firsttris/snapraid-ui/releases/latest/download/install.sh | sudo sh`
- **From an agent:** Give Claude Code or another coding agent this repository and SSH access to your server and say:
  "Set up SnapRAID UI on my server, following the [installation guide](https://firsttris.github.io/snapraid-ui/installation.html)."

```bash
docker run -d --name snapraid-ui \
  --stop-timeout 120 \
  --privileged \
  -p 3000:80 \
  -e TZ=Europe/Berlin \
  -e SNAPRAID_UI_USERNAME=admin \
  -e SNAPRAID_UI_PASSWORD=change-me \
  -v ./snapraid:/app/snapraid \
  -v /mnt/disk1:/mnt/disk1 \
  -v /mnt/disk2:/mnt/disk2 \
  -v /mnt/parity:/mnt/parity \
  tristanteu/snapraid-ui:latest
```

Then open **http://localhost:3000**, and put your `snapraid.conf` into `./snapraid/` or add one or set up a new array
under *Manage arrays*, as described in [First start](https://firsttris.github.io/snapraid-ui/installation.html#first-start).
`TZ` sets the time zone your schedules run in, all environment variables are in
[Configuration](https://firsttris.github.io/snapraid-ui/configuration.html), HTTPS in
[Reverse proxy](https://firsttris.github.io/snapraid-ui/installation.html#reverse-proxy-and-https) and updates in
[Updating](https://firsttris.github.io/snapraid-ui/installation.html#updating).

> [!IMPORTANT]
> Use the bundled SnapRAID rather than your distribution's. The UI reads SnapRAID's structured log, which
> exists only since version 14.0, and most distributions still ship 12.x. If cron jobs on the host run
> SnapRAID for the same array, move them to the UI's scheduler.

## FAQ

<details>
<summary><b>I already use SnapRAID. Can I keep my setup?</b></summary>

Yes. Copy your `snapraid.conf` into the data directory and SnapRAID UI picks it up. Parity and content files stay as
they are, and you can go back to the command line anytime. Turn off cron jobs or scripts like snapraid-runner, so only
one scheduler runs SnapRAID.
</details>

<details>
<summary><b>Do I need Docker?</b></summary>

No. Run the image (amd64 and arm64) with Docker or Podman, or install SnapRAID UI on the host with the
[installer](https://firsttris.github.io/snapraid-ui/installation.html#without-docker), as a systemd service. Either way
you get SnapRAID 14 or newer, which SnapRAID UI needs for its structured log: the image ships 15, the installer uses
the host's 14+ or builds 15. Most distributions still have 12.x.
</details>

<details>
<summary><b>Does it wake my disks?</b></summary>

Only when SnapRAID needs them. Status, protected files and duplicates come from the content file.
</details>

<details>
<summary><b>Can I open it to the internet?</b></summary>

Turn on the login and put it behind a reverse proxy with HTTPS, see
[Security](https://firsttris.github.io/snapraid-ui/security.html).
</details>

<details>
<summary><b>SnapRAID UI or snapraid-daemon?</b></summary>

[snapraid-daemon](https://github.com/amadvance/snapraid-daemon) is Andrea Mazzoleni's lean background service with a
REST API, a scheduler and a web interface. SnapRAID UI is the full app around SnapRAID (see [Features](#features)). You
don't have to choose: SnapRAID UI can hand its jobs to the daemon.
</details>

<details>
<summary><b>Is this an official SnapRAID project?</b></summary>

No, it's independent and runs the unchanged `snapraid` binary.
</details>

<details>
<summary><b>How did this start?</b></summary>

As a web UI for SnapRAID. In December 2025 we proposed machine-readable output for it
([amadvance/snapraid#28](https://github.com/amadvance/snapraid/pull/28)); Andrea suggested log tags instead and merged
ours on December 10 ([amadvance/snapraid#29](https://github.com/amadvance/snapraid/pull/29)). snapraid-daemon followed
on December 23.
</details>

## Documentation

Everything in detail, with search: **https://firsttris.github.io/snapraid-ui/**. To get started
[Installation](https://firsttris.github.io/snapraid-ui/installation.html) and
[Using SnapRAID UI](https://firsttris.github.io/snapraid-ui/usage.html), for the day to day
[Scheduling](https://firsttris.github.io/snapraid-ui/scheduling.html),
[Notifications](https://firsttris.github.io/snapraid-ui/notifications.html) and
[Managing disks](https://firsttris.github.io/snapraid-ui/disks.html), when something goes wrong
[Troubleshooting](https://firsttris.github.io/snapraid-ui/troubleshooting.html). Its source lives in [docs/](docs/), built with
Astro Starlight ([website/](website/)).

## Development

[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Bun](https://img.shields.io/badge/Bun-000000?logo=bun&logoColor=white)](https://bun.sh)
[![Hono](https://img.shields.io/badge/Hono-e36002?logo=hono&logoColor=white)](https://hono.dev)
[![TanStack](https://img.shields.io/badge/TanStack-Start%20%7C%20Router-ff4154?logo=reactquery&logoColor=white)](https://tanstack.com/start)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](https://react.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-shadcn%2Fui-06b6d4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![SnapRAID](https://img.shields.io/badge/SnapRAID-15.x-2ea44f)](https://www.snapraid.it/)

Requirements: Bun in the version from `packageManager` in `package.json`, Git, and `gcc` and `make` for the demo sandbox, which builds its own
SnapRAID, so you need no real array.

```bash
git clone https://github.com/firsttris/snapraid-ui && cd snapraid-ui
bun install
bun run demo   # sandbox with fake disks, no real array needed
```

The frontend runs on http://localhost:3000, the API on http://localhost:8080. There is no database: all state lives in
JSON and log files in the data directory.

How it fits together is described in [Architecture](https://firsttris.github.io/snapraid-ui/architecture.html),
everything else in [Development](https://firsttris.github.io/snapraid-ui/development.html).

| Package | Contents |
|---|---|
| `apps/server` | Backend (Bun + Hono): REST API and WebSocket, job runner, scheduler, SnapRAID engine (CLI and snapraid-daemon), notifications, SMART, MCP server, Home Assistant, Prometheus |
| `apps/web` | Frontend: React 19, TanStack Start / Router / Query, Tailwind CSS, shadcn/ui, translations with Paraglide JS |
| `packages/shared` | `@snapraid-ui/shared`: types and logic used by both sides, such as the SMART assessment and the fill-up forecast |
| `e2e` | End-to-end tests (Playwright) against real SnapRAID and snapraid-daemon, also against the Docker image |
| `docker` | Dockerfile, Compose file and Podman Quadlet units |
| `scripts` | Standalone binary, installer, demo sandbox |

## Contributing

Issues and pull requests are welcome. Please run `bunx biome check`, `bun run typecheck` and the tests (`bun test` in
`apps/server/`, `bun run test` in `apps/web/`) before opening a pull request. Changes to jobs, schedules or the Docker
image are also covered by the end-to-end tests in `e2e/`, which CI runs against the local build and the image; see
[Development](https://firsttris.github.io/snapraid-ui/development.html#end-to-end-tests) to run them locally.
You don't have to code to help: translations and reports from your own array help just as much.

---

<div align="center">

⭐ **Like SnapRAID UI?** A [star on GitHub](https://github.com/firsttris/snapraid-ui) helps others find it.

[Report a bug](https://github.com/firsttris/snapraid-ui/issues/new) &nbsp;·&nbsp; [Request a feature](https://github.com/firsttris/snapraid-ui/issues/new) &nbsp;·&nbsp; [Documentation](https://firsttris.github.io/snapraid-ui/)

<sub>License: <a href="LICENSE">AGPL-3.0</a> · © Tristan Teufel and contributors<br>
Changed versions you pass on or run for others must offer their source code under the AGPL; a commercial license without these obligations is available via <a href="https://teufel-it.de">teufel-it.de</a>.<br>
Not affiliated with the SnapRAID project. SnapRAID is developed by Andrea Mazzoleni.</sub>

</div>
