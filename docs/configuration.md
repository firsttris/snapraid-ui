---
description: "The settings of SnapRAID UI made outside the interface: environment variables, the data directory and log retention."
---

# Configuration

You set up almost everything in the interface. Outside it there are only a few environment variables:

- **Docker:** set them in the Compose file or with `-e`.
- **[Installer](installation.md#without-docker):** edit `/etc/snapraid-ui/snapraid-ui.env`, then `systemctl restart snapraid-ui`.

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `SNAPRAID_UI_USERNAME` | *(unset)* | Username for the [login](security.md). It is on only when username and password are both set. |
| `SNAPRAID_UI_PASSWORD` | *(unset)* | Password for the login, until you change it in the UI. Changing this variable ends all sessions and drops the UI password and passkeys ([details](security.md#changing-the-password)). |
| `SNAPRAID_UI_SESSION_HOURS` | `168` (7 days) | How long a login lasts, in hours. Invalid or non-positive values fall back to 168. |
| `TZ` | `UTC` in the container, otherwise the host's | Time zone for schedules, e.g. `Europe/Berlin`. |
| `PORT` | `80` in the image, `3000` with the installer, `8080` otherwise | Port of the UI, API and WebSocket. In Docker, change the host side of the mapping instead, e.g. `-p 8090:80`. |
| `SNAPRAID_UI_HOST` | `0.0.0.0` (all interfaces) | Address the UI listens on. Use `127.0.0.1` when only a [reverse proxy](security.md#behind-a-reverse-proxy) on the same host should reach it. In Docker, bind the published port instead (`127.0.0.1:3000:80`). |
| `SNAPRAID_BIN` | `/usr/local/bin/snapraid` in the image, otherwise `snapraid` from the `PATH` | The [SnapRAID binary](installation.md#using-your-own-snapraid-binary) to run. |
| `SNAPRAID_BASE_PATH` | `/app/snapraid` in the image, `/var/lib/snapraid-ui` with the installer, `./snapraid` for the binary on its own | The [data directory](#data-directory). In Docker, keep the default and mount a volume there. |
| `SNAPRAID_UI_VERSION` | *(unset)* | Overrides the version reported to Home Assistant and AI agents. |
| `SNAPRAID_EXTRA_ARGS` | *(empty)* | Extra arguments for every SnapRAID call, separated by spaces. For testing (e.g. `--test-skip-device`); leave empty on a real array. |

> [!WARNING]
> `SNAPRAID_DEMO=1` is for the [development](development.md) sandbox only: it fakes SMART data, disk sizes, the scrub state and Docker. Don't set it on a real system.

## Data directory

Everything the app stores is in one directory: `/app/snapraid` in Docker (mount it, so it survives updates), `/var/lib/snapraid-ui` with the [installer](installation.md#without-docker). In Docker its files belong to root on the host.

> [!TIP]
> To move to another machine, copy the whole directory. *Download backup* and *Restore backup* cover less, see below.

A backup contains:

- `config.json`, schedules, notification, Home Assistant, automation and engine settings
- SMART and usage histories
- the SnapRAID configs inside the data directory

It doesn't contain logs, earlier config versions, the login (session secret, UI password, passkeys), a running disk replacement or content files. It [holds passwords and tokens](security.md#what-is-stored), so keep it private. See [Managing disks](disks.md).

If you put content files here (e.g. `content /app/snapraid/snapraid.content`), keep that in mind before you clean up or move the directory.

<details>
<summary>All files in the data directory</summary>

| Path | Contents |
|---|---|
| `config.json` | Your list of [SnapRAID configs](#configjson) and log settings |
| `*.conf` | SnapRAID configs created in the UI or copied here by you |
| `schedules.json` | [Scheduled jobs](scheduling.md) |
| `notifications.json` | [Notification](notifications.md) settings, with SMTP password and ntfy token |
| `notifications-state.json` | SMART problems already reported |
| `home-assistant.json` | [Home Assistant](automation.md) settings, with the MQTT password |
| `maintenance.json` | [Automation](automation.md) settings: Docker pause, spindown, metrics and MCP (with their tokens) |
| `engine.json` | [snapraid-daemon](automation.md#snapraid-daemon-experimental) addresses and passwords |
| `paused-containers.json` | Containers paused for the running job, to resume them after a restart |
| `diff-checks.json` | When a diff last found nothing to sync |
| `smart-history.json` | Daily [SMART](smart.md) values per disk, up to 365 days |
| `smart-baseline.json` | Last known CRC error count per disk |
| `usage-history.json` | Daily used and free space, up to 730 days |
| `replacements.json` | Progress of a [disk replacement](disks.md) |
| `.session-secret` | Key that signs logins |
| `auth.json` | Password changed in the UI (hashed) and [passkeys](security.md#passkeys) |
| `config-versions/` | [Earlier versions](#snapraid-config-files) of your configs |
| `run-history.json` | Job results of the last 70 days, for the [monthly report](notifications.md#monthly-report) |
| `monthly-report.json` | The last month reported |
| `logs/` | One [log file](#log-retention) per SnapRAID run |

</details>

## config.json

You normally change the config list in the interface. `config.json` after the first start:

```json
{
  "version": "1.0.0",
  "snapraidConfigs": [
    {
      "name": "Default",
      "path": "snapraid.conf",
      "enabled": true
    }
  ],
  "logs": {
    "maxHistoryEntries": 50,
    "directory": "logs",
    "maxFiles": 100,
    "maxAge": 30
  }
}
```

| Key | Meaning |
|---|---|
| `snapraidConfigs[].name` | Name in the config selection |
| `snapraidConfigs[].path` | SnapRAID config file: absolute, or relative to the data directory |
| `snapraidConfigs[].enabled` | Whether it appears in the config selection |
| `logs.directory` | Log directory, relative to the data directory or absolute |
| `logs.maxFiles` | Log files to keep; `0` means no limit |
| `logs.maxAge` | Days to keep log files; `0` means no limit |

Edits by hand apply without a restart, except `logs.directory`.

## Log retention

Each SnapRAID run writes `<command>-YYYYMMDD-HHMMSS.log` (UTC) to `logs/`. By default, up to 100 logs are kept and nothing older than 30 days.

- Change it with *Retention* on the *Logs* page; an empty field means no limit.
- Old logs are deleted after every job, when the backend starts, and with *Clean Old*.
- The last sync, scrub, check and fix of each array are always kept for the dashboard.

More in [Logs](logs.md).

## SnapRAID config files

SnapRAID UI reads and writes ordinary `snapraid.conf` files, so the SnapRAID command line can use the same ones. Each array has its own schedules, logs, status and history.

In *Manage arrays*:

- **Add existing file:** an absolute path, or one relative to the data directory. The file must exist and be reachable inside the container.
- **Set up a new array:** the [setup wizard](disks.md#set-up-a-new-array) writes `<name>.conf` in the data directory.
- **Rename** and *Shown*/*Hidden* don't touch the file. A hidden array leaves the array selection, but **its schedules keep running**.
- **Remove** takes the config off the list and keeps the file.

To edit a config:

- Open **Configuration** in the sidebar ([visual editor or text view](disks.md)). The visual editor writes changes immediately.
- Or edit the file on the host; reload the page to see the changes.

**Undo a change:** **Earlier versions** on the *Configuration* page shows what going back changes, and *Restore* writes a version back. Up to 20 per file are kept, but:

- Changes made outside SnapRAID UI are only kept once the UI next changes the file.
- *Download backup* doesn't contain earlier versions.
