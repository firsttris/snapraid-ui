---
description: "The settings of SnapRAID UI made outside the interface: environment variables, the data directory and log retention."
---

# Configuration

Almost everything in SnapRAID UI is set up in the interface. This page covers the few settings made outside it: environment variables, the data directory and its files, log retention, and how SnapRAID config files are managed.

The settings are environment variables: in the container you set them in the Compose file or with `-e`; a [native install](installation.md#without-docker) reads them from `/etc/snapraid-ui/snapraid-ui.env` (apply changes with `systemctl restart snapraid-ui`).

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `SNAPRAID_UI_USERNAME` | *(unset)* | Username for the login. The login is enabled only when both username and password are set. |
| `SNAPRAID_UI_PASSWORD` | *(unset)* | Password for the login, until it is changed in the UI. Changing it ends all existing sessions, and drops a password changed in the UI and the passkeys, see [Security](security.md#changing-the-password). |
| `SNAPRAID_UI_SESSION_HOURS` | `168` (7 days) | How long a login lasts, in hours. Invalid or non-positive values fall back to 168. |
| `SNAPRAID_BIN` | `/usr/local/bin/snapraid` in the image, `snapraid` from the `PATH` otherwise | The SnapRAID binary to run. See [Using your own SnapRAID binary](installation.md#using-your-own-snapraid-binary). |
| `SNAPRAID_BASE_PATH` | `/app/snapraid` in the image, `/var/lib/snapraid-ui` with the installer | The [data directory](#data-directory). Keep the default in the container and mount a volume there instead. |
| `PORT` | `80` in the image, `3000` with the installer, `8080` otherwise | Port of the UI, the API and the WebSocket. In the container, change the host side of the port mapping instead, e.g. `-p 8090:80`. |
| `SNAPRAID_UI_HOST` | `0.0.0.0` (all interfaces) | Address the UI listens on. `127.0.0.1` when only a reverse proxy on the same host should reach it, see [Security](security.md#behind-a-reverse-proxy). In the container, bind the published port instead (`127.0.0.1:3000:80`). |
| `SNAPRAID_UI_VERSION` | *(unset)* | Overrides the version the UI reports to Home Assistant and AI agents; normally it comes from the build. |
| `SNAPRAID_EXTRA_ARGS` | *(empty)* | Extra arguments put in front of every SnapRAID call, separated by spaces. Meant for testing, for example `--test-skip-device` in the development sandbox. Leave it empty on a real array. |
| `TZ` | `UTC` in the container, the host's otherwise | Time zone of the container, e.g. `Europe/Berlin`. Schedules run in this time zone, see below. |

The login is described in [Security](security.md).

> [!TIP]
> Schedules use the time zone of the backend, which is UTC in the container unless you set `TZ`. Set `TZ` to your local zone so that a schedule for 03:00 runs at 03:00 your time. No extra packages are needed, the backend's runtime brings its own time zone data:
>
> ```yaml
>     environment:
>       - TZ=Europe/Berlin
> ```

`SNAPRAID_DEMO=1` exists for the development sandbox only; it replaces SMART data, disk sizes, the scrub state and Docker with made-up values. Don't set it on a real system. See [Development](development.md).

Inside the container the UI listens on port 80. Change the port on the host side of the mapping instead, e.g. `-p 8090:80`.

## Data directory

All state lives in one directory, `/app/snapraid` in the container. Mount it as a volume so it survives updates. The [installer](installation.md#without-docker) uses `/var/lib/snapraid-ui`. When you run the backend from the repository without `SNAPRAID_BASE_PATH`, it is `../../snapraid` relative to the backend's working directory (`apps/server/`), which is `snapraid/` in the repository root; the standalone binary uses `snapraid/` in its working directory.

| Path | Contents |
|---|---|
| `config.json` | The list of SnapRAID configurations and the log settings. Created with defaults on first start. |
| `*.conf` | SnapRAID config files created in the UI, or copied here by you. |
| `schedules.json` | Scheduled jobs, see [Scheduling](scheduling.md). |
| `notifications.json` | Notification settings, including the SMTP password and ntfy token in plain text. See [Notifications](notifications.md). |
| `notifications-state.json` | The last reported SMART problem per disk, so the same problem isn't reported twice. |
| `maintenance.json` | Docker pause and spindown settings, see [Automation](automation.md). |
| `engine.json` | Whether jobs run on the SnapRAID CLI or on snapraid-daemon, with the daemons' addresses and passwords (file mode `600`). See [Automation](automation.md#snapraid-daemon-experimental). |
| `paused-containers.json` | Containers paused for the running job, so they are resumed after a restart. Only exists while a job runs. |
| `smart-history.json` | Daily SMART values per disk (temperature, sector counts, CRC errors, wear), up to 365 days. |
| `smart-baseline.json` | The last known CRC error count per disk, to tell new transfer errors from old ones. See [SMART](smart.md). |
| `usage-history.json` | Daily used and free space per configuration and disk, up to 730 days. |
| `replacements.json` | Progress of a running disk replacement, see [Managing disks](disks.md). |
| `.session-secret` | Random key that signs login sessions, created on first start with the login enabled (file mode `600`). |
| `auth.json` | The password changed in the UI (as a hash) and the passkeys, once there are any (file mode `600`). See [Security](security.md#changing-the-password). |
| `config-versions/` | The last 20 versions of each `snapraid.conf` changed in the UI, see [SnapRAID config files](#snapraid-config-files). |
| `run-history.json` | Which jobs ran and how they ended, 70 days, for the [monthly report](notifications.md#monthly-report). |
| `monthly-report.json` | The last month reported. |
| `logs/` | One log file per SnapRAID run, see [Log retention](#log-retention). |

Files that don't exist yet are created when they are first needed. The container runs as root, so the files on the host belong to root.

> [!TIP]
> To move SnapRAID UI to another machine, copy the whole data directory, or use *Download backup* and *Restore backup* in the interface. The backup contains `config.json`, `schedules.json`, `notifications.json`, `maintenance.json`, `engine.json`, the SMART and usage histories and the SnapRAID configs inside the data directory. It doesn't contain logs, `replacements.json` or the session secret. See [Managing disks](disks.md).

Content files you put in the data directory (e.g. `content /app/snapraid/snapraid.content`) are also stored here. Keep that in mind when you clean up or move the directory.

## config.json

`config.json` looks like this after the first start:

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
| `snapraidConfigs[].name` | Display name in the config selection. |
| `snapraidConfigs[].path` | Path of the SnapRAID config file: absolute, or relative to the data directory. |
| `snapraidConfigs[].enabled` | Whether the config appears in the config selection. |
| `logs.directory` | Log directory, relative to the data directory or absolute. |
| `logs.maxFiles` | How many log files to keep. `0` means no limit. |
| `logs.maxAge` | How many days to keep log files. `0` means no limit. |

You normally change the configuration list in the interface. If you edit `config.json` by hand, no restart is needed: it is read fresh each time.

## Log retention

Every SnapRAID run writes a log file named `<command>-YYYYMMDD-HHMMSS.log` (time in UTC) to `logs/`. Old logs are deleted:

- after every job and when the backend starts, and
- when you click *Clean Old* on the *Logs* page.

A log is deleted when it is older than `maxAge` days, or when it is not among the newest `maxFiles` logs. The defaults keep up to 100 logs and nothing older than 30 days. The current retention is shown at the top of the *Logs* page. Change it with *Retention* on that page; an empty field means no limit. The last sync, scrub, check and fix of each array are always kept, because the dashboard reads them.

More about reading logs in [Logs](logs.md).

## SnapRAID config files

SnapRAID UI works with ordinary `snapraid.conf` files. It keeps a list of them in `config.json` and reads and writes the files directly, so the SnapRAID command line can use the same files.

In *Manage arrays*:

- **Add existing file** adds a config file by its path. Enter an absolute path, or a path relative to the data directory. The file must exist and be reachable inside the container.
- **Set up a new array** starts the [setup wizard](disks.md#set-up-a-new-array), which writes `<name>.conf` in the data directory from the disks you pick.
- **Rename** and the *Shown*/*Hidden* switch change only the entry in `config.json`. A hidden array leaves the array selection, its schedules keep running.
- **Remove** takes the config off the list. The file itself is kept.

Several configurations can be managed side by side, for example one per array. Each has its own schedules, logs, status and history.

Editing a config file:

- In the interface, open **Configuration** in the sidebar and use the visual editor or the text view. Changes in the visual editor are written to the file immediately. See [Managing disks](disks.md).
- You can also edit the file on the host with any text editor. The UI reads the file each time it needs it, so changes show up after a page reload.

Each time SnapRAID UI changes a config file, it keeps the previous one, up to 20 per file. **Earlier versions** on the *Configuration* page lists them with the lines that going back would bring back or remove; *Restore* writes one back. Changes made outside SnapRAID UI are only kept once the UI changes the file next. A *Download backup* doesn't contain the earlier versions.
