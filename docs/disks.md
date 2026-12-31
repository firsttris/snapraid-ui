---
description: "Manage SnapRAID arrays and disks in SnapRAID UI: add, replace and remove disks, back up and restore your settings."
---

# Configurations and disks

SnapRAID UI works with your existing `snapraid.conf` files. Here you set up arrays, add, replace and remove disks, and back up your settings.

> [!NOTE]
> All paths you enter (config files, disks, parity, content files) are paths **inside the container**. Mount your disks at the same paths as on the host so the paths in `snapraid.conf` stay valid, see [Installation](installation.md). [Without Docker](installation.md#without-docker) they are the host's paths.

## Managing arrays

Open **Manage arrays** from the sidebar, the array selection menu or the command palette.

| Badge | Meaning |
|---|---|
| *File not found* | No file at this path inside the container. *Edit* is disabled until there is one. |
| *File not readable* | The file could not be parsed. Hover the badge for the error. |
| Summary with a warning sign | *Incomplete: needs at least one parity, content and data entry* |

On the very first start the UI creates an entry *Default* for `snapraid.conf` in the data folder (`SNAPRAID_BASE_PATH`, `/app/snapraid` in the Docker image). Put your file there, or remove the entry and add yours.

### Set up a new array

The setup wizard (`/setup`) turns your disks into a working array. Start it from the dashboard (while there is no configuration file) or with **Set up a new array** in *Manage arrays*.

1. **Existing or new.** *Add existing configuration* is for a `snapraid.conf` you already have, *Set up a new array* starts the wizard. (From *Manage arrays* you start right here.)
2. **Disks.** Name the array (`Media Server` → `media-server.conf`) and give each disk a role: *Data*, *Parity* or *Not used*.
   - Data disks are named `d1`, `d2`, … (you can change that).
   - A disk that already holds a parity file is preselected as parity, empty disks are marked *empty*.
   - *Add a folder* adds a path the list does not show, e.g. a subfolder.
3. **Check.** You need at least one data and one parity disk (up to six), unique names and separate paths. It warns when a parity disk is:
   - smaller than the data on the largest data disk (the sync would fail),
   - smaller than the largest data disk (fine until it fills up),
   - not empty.
4. **Review** the `snapraid.conf` before it is written to the data folder. *Run the first sync right away* (on by default) takes hours on large disks; the UI stays usable.

Data disks keep their files, SnapRAID only reads them. In Docker, mount every disk first, at the same path as on the host. An existing file is never overwritten; only a *Default* entry whose `snapraid.conf` never existed is replaced.

<details>
<summary>What the wizard writes</summary>

| Line | Choice |
|---|---|
| `parity`, `2-parity`, … | `snapraid.parity`, `snapraid.2-parity`, … at the top of each parity disk |
| `content` | One copy in the data folder (`<name>.content`) and one on each of the first data disks, one per parity level |
| `data` | Each data disk with its name and mount point |
| `exclude` | `*.unrecoverable`, `/tmp/`, `/lost+found/`, `.Trash-*/`, `.recycle/` |

</details>

### Add an existing file

1. Click **Add existing file**.
2. Enter the *Config File Path* (absolute, or relative to the data folder), or pick it with **Browse...**, which shows directories and `.conf` files.
3. Change the suggested *Configuration Name* if you like.
4. Click **Add Configuration**.

The file must exist and can only be added once. Files inside the data folder are stored with a relative path, so the folder can move.

### Edit, rename, show or remove

- **Edit** opens the [configuration page](#the-configuration-page) and makes the array active (not if it is hidden or a job is running).
- **Rename** (**⋯** menu) changes the display name, not the file name.
- The *Shown* / *Hidden* **switch** controls the array selection. Schedules of a hidden array keep running.
- **Remove** (**⋯** menu) takes the array out of SnapRAID UI. The config file is kept.

## The configuration page

**Configuration** in the sidebar (under *Array*, at `/array`) opens the active array's `snapraid.conf`. Switch between *Visual Editor* and *Text Editor*; **Validate Config** is next to them.

### Visual Editor

> [!IMPORTANT]
> Changes in the visual editor are written to the file immediately. There is no separate save step.

*Advanced* opens by itself when there are too few content files.

| Section | What you can do |
|---|---|
| **Data Disks** | Add, replace or remove a data disk. |
| **Parity Disks** | Add the next parity level, replace a parity disk, remove the highest level. Split parity shows as *split across N files*. |
| *Advanced:* **Content files** | Add or remove `content` lines. *Browse* picks a directory and appends `snapraid.content`. Removing a line keeps the file on disk. |
| *Advanced:* **Exclude Patterns** | Add or remove `exclude` lines, e.g. `*.bak`, `/tmp/`, `Thumbs.db`. |
| *Advanced:* **Pooling** | The `pool` directory: a virtual view of all your files, made of symbolic links. |
| *Advanced:* **Options** | `autosave` (GiB) and `blocksize` (KiB), saved when you leave the field or press <kbd>Enter</kbd>. Empty removes the line (SnapRAID's default). |

> [!WARNING]
> Changing `blocksize` on an existing array requires a completely new sync. SnapRAID's default is 256 KiB.

SnapRAID needs at least one `content` line. Keep at least one more content file than you have parity levels, each on a different disk.

### Text Editor

For everything the visual editor does not cover, such as `smartctl` or `nohidden`.

- **Save Changes** (or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>S</kbd>) writes the file and validates it.
- *● Unsaved changes* marks edits not yet written; **Cancel** takes them back. You are asked before leaving discards them.

### Validation

**Validate Config** runs `snapraid status` and shows *Configuration is Valid*, or *Validation Issues Found* with SnapRAID's error. It catches typos, missing paths and unmounted disks. Run it while no other job runs.

## Adding disks and parity levels

### Data disk

1. In **Data Disks**, click **Add Data Disk**.
2. Keep or change the *Disk Name* (unique in this config). For the *Mount Path*, click one of the **Detected disks**, type it or use the folder button.
3. Click **Add**, then run a sync to protect the disk.

This also adds `content <mount path>/.snapraid.content`; remove that line if you don't want a content file on this disk.

### Parity level

1. In **Parity Disks**, click **Add Parity Disk**.
2. Enter the *Parity Directory* (e.g. `/mnt/parity2`) or click one of the **Detected disks** (*Not empty* marks a used one), and the *Parity Filename* (default `snapraid.parity`, must end with `.parity`).
3. Click **Add**, then run a sync.

A new disk becomes the next level (`2-parity`, …), at most 6. Each level protects against one more disk failure. Only the **highest** level can be removed; the parity file stays on disk.

## Replacing a failed disk

The wizard restores a failed data or parity disk onto a new one, as in "Recovering" in the SnapRAID manual.

**Before you start:**

- Mount the new, empty disk in the container.
- Give its top folder the owner you want, e.g. `chown tristan:tristan /mnt/disk1`. SnapRAID stores no owner or permissions (restored files would belong to `root`, mode `600`), so they take those of the same folder on another data disk (`movies/2024` on `d2` for the new `d1`), and, where no other disk has the folder, those of the new disk's top folder. See [Recover files](usage.md#recover-files).

**Then:**

1. On the configuration page, click **Replace** next to the failed disk.
2. Enter *Mount point of the new disk* (data) or *Parity file on the new disk* (parity, ending with `.parity`). Same mount path as before? Keep it. The directory must exist.
3. Click **Start recovery** and confirm.

| Step | Command | Notes |
|---|---|---|
| 1. Point the config to the new disk | – | Changes the `data` or `parity` line. `content` files on the old disk move to the same place on the new one. |
| 2. Restore the files from parity | `snapraid fix -d NAME` | Starts right away. *Run again* repeats it. |
| 3. Verify the restored files (optional) | `snapraid check -a -d NAME` | Data disks only. Compares with the stored hashes. |
| 4. Sync the array | `snapraid sync` | **Start sync** completes the replacement. |

Each step shows restored and unrecoverable blocks, errors and the log file. You can close the dialog and return with **Continue replacing**; the disk shows *Being replaced* meanwhile.

> [!WARNING]
> - **After the sync, fix cannot be retried.** Only sync once you are satisfied with the result.
> - **Only the wizard syncs** while the replacement is in progress: files not restored yet would drop out of the parity. Every other sync is refused (dashboard, Home Assistant button, AI agent, removing a disk). Don't run `snapraid sync` in a terminal either.
> - **A failed fix:** run it again before you sync, or the files not restored yet are lost. **Start sync** asks first; it stays available for disks that can't be restored completely. After an aborted fix there is no **Start sync**.
> - **A check with errors** (missing or different files, or it failed): **Start sync** asks first too. Run fix again, which clears it. An aborted check doesn't count, an earlier result stays.
> - **Sync refused**, as all files of a disk are missing: check the mount and run fix again. If the files are lost for good, click **Stop replacing**, then **Sync anyway** on the dashboard.
> - **Blocks that could not be restored:** the affected files get the extension `.unrecoverable`, and the wizard asks again before you sync. If files were deleted after the last sync, restoring them may help before you run fix again.

- When the sync succeeds, click **Done**.
- **Stop replacing** ends the wizard early: the config keeps pointing to the new disk and scheduled jobs and other syncs run again. Only do this to finish by hand.

> [!NOTE]
> Scheduled jobs of this configuration are skipped meanwhile (see [Scheduling](scheduling.md)). One disk per configuration can be replaced at a time, and steps only start while no other job runs.

Split parity (several files on one level) can only be replaced at the same path. To move it, use the text editor.

## Removing a data disk

The wizard takes a data disk out of the array, as the SnapRAID FAQ describes.

> [!WARNING]
> The disk's files are no longer protected afterwards. Move or back them up first if you still need them.

1. In **Data Disks**, click the trash icon next to the disk.
2. Check the steps and click **Start removal**.

| Step | What happens |
|---|---|
| 1. Point the disk to an empty directory | The `data` line changes to `<mount path>/.snapraid-removal`, which the UI creates. |
| 2. Remove the content files on this disk | Their `content` lines leave the config. |
| 3. Recompute the parity without the disk | `snapraid sync -E` runs. This can take a long time; you can close the dialog. |
| 4. Delete the disk from the config | After a successful sync, the `data` line and the empty directory are removed. |

**Sync failed or aborted?** The disk shows *Removal pending*. Fix the cause (see the console or [logs](logs.md)), click **Continue removal**, then **Start sync again**.

The wizard refuses to start when:

- it is the last data disk,
- fewer content files than parity levels + 1 would remain on other disks (add one elsewhere first),
- `.snapraid-removal` exists and is not empty,
- another job is running.

## Backup and restore

**Settings → Backup** (or *Backup* in the command palette) saves your settings in one JSON file, e.g. to move to a new server. **Download backup** creates `snapraid-ui-backup-YYYY-MM-DD.json` with:

| File | Content |
|---|---|
| `config.json` | Configurations and app settings |
| `schedules.json` | Schedules |
| `notifications.json` | Notification settings |
| `maintenance.json`, `engine.json`, `home-assistant.json` | Automation settings |
| `smart-baseline.json`, `smart-history.json` | SMART history |
| `usage-history.json` | Usage history |
| SnapRAID configs | Every config file listed in `config.json` |

Not included: logs, a running disk replacement, a password changed in the UI and passkeys.

> [!WARNING]
> The backup contains your notification, daemon and MQTT passwords and your access tokens. Keep it private.

**Restore backup** asks for confirmation, writes the files back and restarts the schedules. Files not in the backup stay as they are. Listed under *Not restored*:

- SnapRAID configs outside the data folder (such as `/etc/snapraid.conf`) or not ending in `.conf`. They are in the backup, so you can copy them back by hand.
- Settings files that are not valid JSON.

Any other file is rejected with *This is not a SnapRAID UI backup*.
