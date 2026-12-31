---
description: "Fix common problems with SnapRAID UI: paths, missing status, locked jobs, safety stops and SMART access."
---

# Troubleshooting

Find your message or symptom below. Not listed? Check the [log history](logs.md) of the failed run and the container log (`docker logs snapraid-ui`, or `journalctl -u snapraid-ui` [without Docker](installation.md#without-docker)); SnapRAID's messages usually name the cause.

## Setup and paths

### The configuration shows "File not found"

The UI looks for the file **inside the container**. The first start creates an entry *Default* for `snapraid.conf` in the data folder (`/app/snapraid` in the Docker image).

- Copy your `snapraid.conf` into the folder mounted there, **or**
- mount the file (e.g. `-v /etc/snapraid.conf:/etc/snapraid.conf`) and add it with **Add existing file** in *Manage arrays*. Then you can remove *Default*.

See [Configurations and disks](disks.md#managing-arrays).

### Validation fails or a sync complains about missing disks

Mount every data, parity and content location **at the same path as on the host**:

```bash
-v /mnt/disk1:/mnt/disk1 \
-v /mnt/parity:/mnt/parity \
```

Parity and content locations must be writable. See what the container sees:

```bash
docker exec snapraid-ui ls /mnt/disk1
```

Mounted a disk after the container started? Restart the container, or it may still see an empty mount point.

### "Config file not found: …" when adding a file

The path is not a file inside the container. Relative paths start at the data folder. Use **Browse...** to see what the container sees.

## Status, reports and SnapRAID version

### The dashboard, reports or notifications stay empty

The UI needs **SnapRAID 14.0** or newer. If you set `SNAPRAID_BIN`, check the version:

```bash
docker exec snapraid-ui sh -c '"${SNAPRAID_BIN:-snapraid}" --version'
```

Older? Remove `SNAPRAID_BIN` and the binary mount to use the bundled SnapRAID. Distribution packages are usually too old (Debian 13: 12.4, Ubuntu 24.04 LTS: 12.3). See [Installation](installation.md).

### Logs or history from before the UI are missing

The [log history](logs.md) only has runs the UI started, not host cron jobs or the command line.

## Jobs and locking

### "Another job is already running" / "SnapRAID is busy with another job"

One job runs at a time. Wait for it (the header shows it), or abort it from the dashboard.

### "SnapRAID is already in use"

A process outside the UI, usually a host cron job or manual run, holds the lock. Wait for it, then move cron jobs to the [scheduler](scheduling.md) so only one SnapRAID version maintains the array.

### "No check has run for this configuration yet"

Run a `check` first; the report reads its log.

### A disk is no longer in snapraid.conf

*Disk 'd2' … not present in the configuration file* means a `data` line was deleted by hand while parity still covers its files. Put it back on the [configuration page](disks.md) (*Earlier versions* restores the previous file). To really remove the disk, follow [Removing a data disk](disks.md#removing-a-data-disk).

Before SnapRAID 15.3, disks sharing a filesystem UUID (btrfs subvolumes) show *Internal inconsistency* instead.

## Safety stops

SnapRAID stops when something looks like data loss. The dashboard explains why and offers a confirmed retry:

| Shown as | Typical cause | What to do |
|---|---|---|
| *Stopped for safety: files suddenly have zero size* | A crash truncated files to 0 bytes | Check the files named in the output, restore damaged ones with fix. Only continue with `--force-zero` if the files are empty on purpose. |
| *Stopped for safety: all files of a disk are missing* | The disk is not mounted, or mounted at another path | Check the mount (on the host **and** in the container). Only continue with `--force-empty` if the disk is empty on purpose. |
| *Stopped for safety: several disks have a new UUID* | Disks were replaced, or mount points got mixed up | Check that every disk is mounted at its path. Only continue with `--force-uuid` if you really replaced the disks. |

> [!WARNING]
> A forced run skips SnapRAID's safety check. A sync with a missing disk drops that disk's files from parity. If in doubt, open **Changes** first and look at the deleted files.

See [Usage](usage.md) for how the force option works.

## Scheduled jobs were skipped

The schedule list shows why; you can also get a notification (*A scheduled job was skipped*, see [Notifications](notifications.md)). All cases: [Scheduling](scheduling.md#when-a-schedule-is-skipped).

| Reason | What to do |
|---|---|
| *Another job was running.* | It still ran 6 hours after the schedule was due. Spread schedules apart, or let the long job check less at a time. |
| *A disk is being replaced, scheduled jobs are paused.* | Finish the [replacement](disks.md#replacing-a-failed-disk), or click **Stop replacing**. |
| *… missing or empty, probably not mounted. …* | Check the mount before you sync. |
| *N deleted files, more than allowed.* | [Sync guard](scheduling.md#sync-guard): check on **Changes** whether a disk is missing, then sync manually. |
| *N changed files, more than allowed.* | If you did not change them, **do not sync**: check a few files first (ransomware?). |
| *Diff before sync failed: …* | Often a missing disk or a lock held by another process. |

## SMART and disk power state

### No SMART data, temperatures or power state

The container needs **`--privileged`** (`privileged: true` in Compose, `PodmanArgs=--privileged` in the Quadlet unit).

- Rootless Podman cannot read SMART data; run the container as root.
- Without Docker, check `smartctl --version`; the installer adds smartmontools when it can.
- Some USB enclosures and RAID/HBA controllers don't pass SMART through. If your controller supports it, set a `smartctl` option in `snapraid.conf` (see the SnapRAID manual).

### "Failed to dereference device '0:…'" / "Smart is unsupported in this platform"

One `data`, `parity` or `extra` path in `snapraid.conf` has no device, which fails the whole `smart` run. In a container this happens with paths not mounted from the host, e.g. `extra system /`.

- Point it at a host mount the container sees (`extra system /mnt` finds the system disk if `/mnt` is on the host's root filesystem), or remove the `extra` line.
- To find the path, run in the container, with the number from the message: `grep ' 0:45 ' /proc/self/mountinfo`

### "Probe command is not supported on this platform"

The power state can't be read, common with NVMe drives and some controllers. Everything else works.

### A disk shows "Standby"

It is asleep. SMART data is read once it is awake, so it isn't woken. See [SMART monitoring](smart.md).

## Recover files

### Recovered files belong to root

SnapRAID stores no owner or permissions, so a recreated file belongs to `root` (in the Docker image) with mode `600`. SnapRAID UI gives recovered files those of the folder they go into (see [Recover files](usage.md#recover-files)). They can still end up as `root` when:

- that folder belongs to `root`,
- they were recovered with version 1.2.7 or older, or on the command line (`snapraid fix`),
- the jobs run on a [snapraid-daemon](automation.md) on another machine.

Fix by hand, e.g. `chown -R tristan:tristan /mnt/disk1/photos` and `chmod 644` for the files. Before replacing a disk, give the new disk's top folder the owner you want.

### A recovered file is still listed as changed

Harmless: SnapRAID sometimes keeps the new modification time of a file restored in place. The content is that of the last sync; the *Changes* page hides it, and the next sync reads it again.

## Config editor and disk wizards

### Unsaved text was lost

The **Visual Editor** saves every change at once; the **Text Editor** only on **Save Changes**. It asks before discarding unsaved text.

### "Failed to load disk configuration"

Open the file in the **Text Editor** to check it, or check its permissions in the data folder.

### Adding disks, content files or excludes

| Message | Fix |
|---|---|
| *Disk name '…' already exists* | Use a unique name. |
| *Parity file path must end with .parity* | Use a name like `snapraid.parity`. |
| *SnapRAID supports at most 6 parity levels* | You already have six. |
| *Only the highest parity level (…) can be removed* | Remove the highest level first. |
| *Content file '…' already exists* / *Pattern '…' already exists* | The line is already there. |
| *Value must be a positive whole number* | `autosave` and `blocksize` need whole numbers above 0; empty removes the option. |

### `.snapraid.content` shows up in every diff

Up to version 1.2.6, adding a disk with a trailing slash wrote `content /mnt/disk1//.snapraid.content`. SnapRAID treats that file as a normal file, so every diff lists it. No data is at risk.

In the **Text Editor**, replace `//.snapraid.content` with `/.snapraid.content`, save and run a sync.

### Replacing a disk

| Message | Fix |
|---|---|
| *… does not exist or is not a directory* | Mount the new disk first. For parity, the directory for the file must exist. |
| *Split parity can only be replaced in place, edit the config to move it* | Keep the path, or move the files in the text editor. |
| *Disk '…' is still being replaced* | Finish or stop that replacement first. |
| *Run fix first* | Check and sync only run after `fix`. |
| The fix step fails | Check the log (is the new path mounted and writable?), then **Run again**. |

### Removing a data disk

| Message | Fix |
|---|---|
| *The last data disk cannot be removed* | Remove the whole configuration instead. |
| *SnapRAID needs at least N content files on other disks, only M would remain* | Add content files on other disks first (parity levels + 1). |
| *… is not empty* | Empty or delete the disk's `.snapraid-removal` directory. |
| Disk stays at *Removal pending* | The `sync -E` failed or was aborted. Fix the cause shown in the log, then **Continue removal**. |

### "This is not a SnapRAID UI backup"

Only files from **Download backup** can be restored. For *Not restored* files, see [Backup and restore](disks.md#backup-and-restore).

## Login

| Problem | Fix |
|---|---|
| *Too many failed attempts. Try again in …* | 5 failures within 15 minutes block that client until the 15 minutes are over. Restarting the container resets it. Behind a reverse proxy all users may share one counter, see [Security](security.md). |
| No login screen at all | Set both `SNAPRAID_UI_USERNAME` and `SNAPRAID_UI_PASSWORD`. The log warns while login is disabled. |
| Everyone should be logged out | Change the password (*Password & passkeys*, the key button at the bottom of the sidebar), or delete `.session-secret` in the data folder and restart. |
| Forgot the password changed in the UI | Set a new `SNAPRAID_UI_PASSWORD` and restart. It applies again; the passkeys are removed. |
| *Sign in with a passkey* is missing, or *Add passkey* is greyed out | Passkeys need HTTPS with a host name, or `http://localhost`, not an IP address over `http://`. The login page offers them once one is set up. |
| *The server cannot be reached* | Check that the backend runs: `docker logs snapraid-ui`, or `journalctl -u snapraid-ui` without Docker. |

## Other

### Live output does not update behind a reverse proxy

The proxy must forward WebSocket upgrades on `/ws`. See [Installation](installation.md).

### "Copying failed, the browser only allows it over HTTPS"

Use the download button in the log view, or serve the UI over HTTPS.

### A block size change needs a new sync

Changing `blocksize` on an existing array requires a completely new sync. Only change it when you set up a new array.

### Where are the logs?

```bash
docker logs -f snapraid-ui
# Podman Quadlet (add --user if rootless)
journalctl -u snapraid-app
# Without Docker (installer)
journalctl -u snapraid-ui -f
```

### The service does not start (without Docker)

`journalctl -u snapraid-ui -n 50` shows why. Common causes:

- The port is taken: change `PORT` in `/etc/snapraid-ui/snapraid-ui.env`, then `systemctl restart snapraid-ui`.
- `SNAPRAID_BIN` points to a removed SnapRAID: run the installer again.

`snapraid-ui --version` shows the installed version.

## Getting help

Found a bug? Open an issue on [GitHub](https://github.com/firsttris/snapraid-ui/issues) with:

- the image tag or version and how you run it (Docker, Compose, Podman, installer),
- the relevant part of the container or service log and of the SnapRAID log (remove private paths if needed),
- what you expected and what happened.
