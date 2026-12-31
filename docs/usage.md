---
description: "Find your way around SnapRAID UI: dashboard, running commands, restoring files, reports, safety stops and settings."
---

# Using the interface

See at a glance whether your array is protected, run SnapRAID commands with a click and bring files back.

<img src="screenshot.png" alt="SnapRAID UI dashboard" width="900">

## Layout

### Sidebar

| Element | What it does |
|---|---|
| *Active array* | Picks the SnapRAID array all pages work on (hidden arrays are not listed; no switching while a job runs). Also has *Configuration* and *Manage arrays*. |
| *Overview* | *Dashboard*, *Health* (tabs *[Integrity](#integrity)* and *[SMART](smart.md)*), *Schedules*, *Logs* |
| *Files* | *Changes*, *Protected files*, *Duplicates*: see [Files](#files) |
| *Array* | *Configuration* (the array's `snapraid.conf`) and *Manage arrays* (add, set up, rename, show or hide), see [Disks & configurations](disks.md) |
| *Settings* | Tabs *[Notifications](notifications.md)*, *[Automation](automation.md)*, *[Backup](disks.md#backup-and-restore)* |
| User box | With the login enabled: your username and *Log out*, see [Security](security.md) |

Without a configuration, the dashboard shows *Welcome to SnapRAID UI* with *Set up a new array* and *Add existing configuration*. If all arrays are hidden, it offers *Manage arrays*.

### Header

From left to right:

- *Toggle sidebar* (<kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>B</kbd>)
- the active configuration and current page
- *Run a command…*, the [command palette](#command-palette)
- while a job runs, its progress, e.g. *Sync running*; click to return to the dashboard
- the *Theme* and language (*Switch language*) menus

### On a phone

Below 1024 px (phones and tablets) the sidebar opens over the page from the button at the top left, and *Run a command…* becomes a search icon. The disk table scrolls sideways; on *Logs*, list and log take turns.

## Command palette

Press <kbd>Ctrl</kbd>+<kbd>K</kbd> (<kbd>⌘</kbd>+<kbd>K</kbd> on a Mac), type to filter, pick with the arrow keys and <kbd>Enter</kbd>.

<img src="screenshots/command-palette.png" alt="Command palette" width="700">

| Group | Entries |
|---|---|
| *SnapRAID commands* | Sync, Scrub, Check, Touch; starts it on the dashboard, with its dialog. Disabled while a job runs. |
| *Navigation* | All pages. Also finds *Integrity* by *status*, *Changes* by *diff*, *undelete*, *fix* or *recover*, *Protected files* by *list*, *Duplicates* by *dup*. |
| *Arrays* | *Switch to "…"*, *Manage arrays* |
| *Settings* | *Theme: Light / Dark / System* |

*Pool* is only in the dashboard's *More commands* menu.

## Dashboard

*As of …* under the title says how old the status is; the refresh button next to it runs `snapraid status` again.

> [!NOTE]
> Your browser keeps the last status for up to 24 hours and shows it after a reload, or while a job holds SnapRAID's lock.

### Summary cards

| Card | Shows |
|---|---|
| *Array health* | The overall state, see below |
| *Last sync* | Time, result (*Succeeded*, *With warnings*, *Failed*, *Aborted*, *Incomplete*) and a *Log* link. *Overdue* after 7 days; *Running now* during a sync. |
| *Last scrub* | The same, *Overdue* after 30 days. Plus the share verified since the last sync (*N% verified*) and *Oldest block: N days*. |
| *Next job* | The next enabled schedule, or *No schedule* with *Set up a schedule* |

*No log* means the [log](logs.md) of that run is gone, for example after a cleanup.

*Array health* shows the most urgent state (most urgent first):

| State | Meaning and what to do |
|---|---|
| *Disk not available* | A data disk's directory is missing or empty although SnapRAID knows files on it, or a parity file is gone. Most likely not mounted. [Scheduled jobs are skipped](scheduling.md#when-a-schedule-is-skipped), so no sync removes its files from parity. |
| *Filesystem degraded* | A btrfs, bcachefs or multi-device mdadm filesystem lost a device (SnapRAID 15 reports this). Data is readable, but the filesystem has no redundancy of its own left. See [degraded filesystems](smart.md#degraded-filesystems). |
| *Disk failing* | SMART rates a disk as critical, see [SMART & disk health](smart.md) |
| *Errors found* | Bad blocks or another error. For a disk removed from `snapraid.conf` by hand while parity still covers it, see [Troubleshooting](troubleshooting.md#a-disk-is-no-longer-in-snapraidconf). |
| *Sync incomplete* | Blocks without parity (interrupted sync), or the last sync failed |
| *Disk changed* | A disk's filesystem UUID differs from the last sync. Expected after replacing a disk (the next sync records it); otherwise check that the right disk is mounted. |
| *Sync overdue*, *Scrub overdue*, *Sync and scrub overdue* | Last sync over 7 days old (a later diff that found no changes counts), last scrub over 30 days, or blocks not verified for over 120 days. Old blocks aren't flagged while successful scrubs of the last 30 days work through them (*Catching up: each scrub verifies the oldest blocks first.*). |
| *Last scrub failed* | The notice links to its log |
| *Keep an eye on a disk* | Protected, but SMART found something not yet critical, e.g. reallocated sectors, see [SMART & disk health](smart.md) |
| *All good* | Parity complete, no bad blocks, sync and scrub recent, nothing from SMART |
| *Job running* | Updates when the job finishes |
| *Status unknown* | The status could not be read, e.g. before the first sync |

### Notices and suggested actions

A notice above the cards offers the matching action:

- **Disk not available** / **Disk changed**: one line per disk, e.g. *d3: /mnt/disk3/ is empty, but SnapRAID knows 1,204 files on it. The disk is probably not mounted.*
- **Filesystem degraded**: reconnect or replace the missing device and repair the filesystem.
- **Disk failing**: the critical disks, with *SMART details*.
- **Overdue**: *Start sync* / *Start scrub*, and *Set up a schedule* if none scrubs this array.
- **Sync incomplete**: *Run sync again*, plus a log link.
- **Bad blocks**: *Repair and verify* restores them from parity (`fix -e`) after a confirmation, rewriting the affected files. If that succeeds and no other job started in between, `scrub -p bad` checks them again and clears the good ones. *Verify only (scrub -p bad)* only checks, e.g. after a repair by hand.
- **No sub-second timestamps**: *Run touch* (`snapraid touch`), so SnapRAID reliably detects moved and copied files.

### Finish your protection

After the first sync, a checklist shows what's missing: a schedule for sync and scrub, notifications, a login and a test restore (copy a small file to a data disk, sync, delete it, restore it under *Changes*). It disappears when done, or with *Hide* (per array, per browser).

### Disks

One row per data and parity disk; *SMART details* opens the [SMART page](smart.md).

| Column | Content |
|---|---|
| *Disk* | Name, path and power state: green *Active*, light green *Idle*, empty ring *Standby (spun down)* |
| *Type* | *Data* or *Parity 1*, *Parity 2*, … |
| *Usage* | Yellow from 85 % (*Filling up*), red from 95 % (*Almost full*). Parity bars are purple: a parity file fills its disk by design. |
| *Files* | Number of files, or parity file size (hidden on narrow screens) |
| *Free* | Free space; hover for the total |
| *Status* | Temperature (yellow from 45 °C, red from 50 °C; hover the chart of the last 30 SMART reads for the range) and notes: fragmented files, wasted space, standby, *full in about N days*, *Missing*, *Not mounted?*, *Other filesystem*, *Degraded*, *SMART critical* |

Checking the power state (once a minute, not during jobs) never wakes disks. If a controller can't report it, there is no dot.

**Spin up and down:** use a disk's `⋯` menu (`snapraid up -d <disk>`, `snapraid down -d <disk>`), or *Spin up/down* for all disks, e.g. to skip the wait before a long job. Not while a job runs. If it fails (no `smartctl`, some USB bridges), SnapRAID's message is shown. To automate, see [spin down idle disks](automation.md#spin-down-idle-disks).

**Parity size:** a sync needs parity that can grow as large as the fullest data disk. The parity rows check this:

| Note | Meaning |
|---|---|
| *Room for the fullest data disk (… to spare)* | Fine |
| *Tight: only … left beyond the fullest data disk* | Less than 5 % of that disk's used space to spare |
| *Too small: parity can grow to …, but … uses …. Sync will fail.* | Use a larger parity disk or add a parity level |
| *Parity disk not reachable* | The parity path could not be read |
| *Parity file not created yet* | No sync has run yet |

**History:** after two days of data, a *History* tab charts protected data and free space (last 90 days). A disk trending full within a year gets the *full in about N days* badge, red within 60 days. See [SMART & disk health](smart.md).

## Running commands

*Sync* (green when due) and *Scrub* are at the top right of the dashboard; *More commands* (⋯) has *Check*, *Touch* and, with a `pool` directory in the config, *Pool*. Only one job can run at a time, so buttons are disabled in every tab meanwhile.

### Command reference

| Command | What happens | SnapRAID call |
|---|---|---|
| *Sync* | Opens *Prepare sync*, see [Sync](#sync) | `sync`, `sync -h` |
| *Scrub* | Opens *Start scrub*, see [Scrub](#scrub) | `scrub`, `scrub -p …` |
| *Status* | The [Integrity](#integrity) page | `status` |
| *Diff* | [Changes since the last sync](#changes-since-the-last-sync) | `diff` |
| *Check* | Opens *Verify data*, see [Check](#check) | `check`, `check -a`, `check -d …` |
| *Touch* | Starts right away: gives files a missing sub-second timestamp | `touch` |
| *Pool* | Starts right away: rebuilds the links in the [pool directory](disks.md) | `pool` |
| *Duplicates* | [Duplicates](#duplicates) | `dup` |
| *File List* | [Protected files](#protected-files) | `list` |

*Status*, *Diff*, *File List* and *Duplicates* only read. Sync, scrub, check, restore, touch and pool run as jobs with [live output](#live-output-and-progress) and a log.

### Sync

*Prepare sync* first shows how many files are new, modified, moved, copied, restored and deleted.

> [!WARNING]
> **Deleted** files are listed in red (the first 20, then *… and N more*). After the sync they can no longer be restored from parity. If that was unintended (e.g. a disk is not mounted), cancel and [recover them](#recover-files).

- If the last sync did not finish, the new one continues where it stopped.
- If the diff fails, the button reads *Sync anyway*.
- **Pre-hash** (`-h`) reads new data twice and verifies it before computing parity, so faulty RAM or cabling can't slip damaged data into it. Slower; your browser remembers the choice.

### Scrub

Scrub compares data and parity with the stored checksums to find silent errors (bit rot). *Start scrub* offers these plans and shows the command line:

| Plan | Arguments | Checks |
|---|---|---|
| *Default* | *(none)* | About 8 % of the array, only blocks not checked for 10 days |
| *Custom amount* | `-p <percent> -o <days>` | *Amount (%)* (1–100), blocks *Older than (days)* (0 or more) |
| *New blocks only* | `-p new` | Synced but never checked |
| *Bad blocks only* | `-p bad` | Marked bad, e.g. after a repair (preselected if there are any) |
| *Full* | `-p full` | Everything; can take many hours |

Best run regularly by a [schedule](scheduling.md).

### Integrity

*Health* in the sidebar (or *Details* on the health card) shows `snapraid status` in detail:

<img src="screenshots/integrity.png" alt="Integrity page" width="900">

- findings with what to do, most severe first, or *No problems found*
- *Oldest block checked*, *Median*, *Last checked*, *Checked since sync*, *Bad blocks*, *Blocks without parity*
- *Scrub age of all blocks*, a chart; bars older than 120 days are orange
- the raw *Output of snapraid status*

### Check

*Verify data* compares files with the hashes of the last sync. Nothing is changed.

- *Files only (faster)* (`-a`, default): doesn't read parity.
- *Files and parity*: also tells which errors a fix can repair. Takes considerably longer.
- *Disks*: check only some data disks (`-d <disk>` each).

The job can be aborted. When done, *Show report* opens the *Check Report*: files checked, errors, blocks to rehash, with *Filter by path…*.

## Files

About the files on the active array's data disks.

### Changes since the last sync

*Changes* shows what the next sync would record (`snapraid diff`, run when the page opens or with *Check again*). **Start sync** opens *Prepare sync*.

| Tab | Files |
|---|---|
| *Deleted* | Gone since the last sync. Can be [restored](#recover-files). |
| *Changed* | Same name, new content. The earlier version can be [restored](#recover-files). |
| *New* | Added, with sizes and biggest folders. **Not protected yet:** if a disk fails before the next sync, they are lost. |
| *Moved/copied* | Same content under a new name (`old -> new`) or in a second place, and restored files. Nothing is lost; the next sync records them without recomputing parity for the content. |

Search by part of the path, or an exact disk name such as `d1`.

<img src="screenshots/changes.png" alt="Changes since the last sync, new files with folder totals" width="900">

### Recover files

Until the next sync, parity still holds every file as it was at the last one.

> [!WARNING]
> A sync ends this: the files can then no longer be restored. If a sync schedule is enabled, a notice says when it runs next. Recover first, or [skip that run](scheduling.md#the-schedule-list).

| Tab | Why files show up | What *Restore* does |
|---|---|---|
| *Deleted* | Removed on purpose or by mistake, or a disk is not mounted | Recreates them with the content and time of the last sync |
| *Changed* | E.g. encrypted by ransomware or overwritten by mistake | Puts back the last sync's content. **The current content is replaced and lost.** |

1. Tick files, or search and *Select all shown files*.
2. Click *Restore N files* (up to 1000 at once). SnapRAID runs `fix -d <disk> -f /<path>…` per disk, so same-named files on other disks are left alone.

**Restore all N deleted** (*Deleted* tab) brings back every deleted file of all disks, without limit (`fix -m`), e.g. after an accidental `rm -rf`. Changed files stay as they are.

Restored files leave the list. One restored in place may still show as changed until the next sync; its content is that of the last sync.

Files without a disk in the diff can't be restored by path; use *Restore all N deleted*.

> [!TIP]
> After ransomware, **do not sync**. Stop the schedules (or *Skip next run*), remove the cause, then restore the *Changed* files. The [sync guard](scheduling.md#sync-guard) keeps a scheduled sync from overwriting their parity meanwhile.

<details>
<summary>Owner and permissions of restored files</summary>

SnapRAID stores neither. So that recreated files don't belong to whoever runs SnapRAID (`root` in Docker) with mode `600`, SnapRAID UI copies them from the closest folder that still existed:

- files and new folders get its owner and group, so a file that belonged to someone else now belongs to the folder's owner;
- files get its read and write bits (`755` → `644`, `775` → `664`, `750` → `640`), new folders its permissions;
- if no folder of the path is left on the disk, the same folder on another data disk counts, else the disk's top folder.

The live output says how many were adjusted. Changed files, fixed in place, keep their own.

</details>

### Protected files

Lists what the last sync protected (`snapraid list`), without spinning up disks.

<img src="screenshots/protected-files.png" alt="Protected files with a search" width="900">

- **Is my file protected?** Type part of the name or path (case doesn't matter): the first 200 matches with disk, size and time, and the count per disk. Not found means added after the last sync (*Show new files*) or excluded in the config.
- **Folders:** all disks merged, as in a pool, biggest first. Click to open, use the path above to go back.

### Duplicates

Finds files with identical content (`snapraid dup`) and deletes spare copies. It compares the last sync's hashes, so files added since are not included.

<img src="screenshots/duplicates.png" alt="Duplicates, one group ticked" width="900">

1. Choose which copy stays: **Keep** *First found* or *Shortest path*, or type part of a path or disk (`d1/`) in *Or the copy whose path contains*. A radio button picked by hand wins.
2. Tick groups, or search and *Select all shown*. Check which copies are marked *Will be deleted* and which *Stays*.
3. **Delete N copies** and confirm (up to 5000 at once, not while a job runs).

A copy is deleted only if it and the one that stays are unchanged since the last sync (not in the diff, same size). Otherwise, or if it is the one that stays in another group, it is left alone and the result says why (e.g. *run a sync first*).

> [!WARNING]
> Deleted copies can be brought back only until the next sync: *Show deleted files* opens [Recover files](#recover-files).

## Live output and progress

A running job has a card with *Abort*; sync, scrub, check and fix also show percent, MB processed, speed and time left.

**Abort** (after confirmation) stops like <kbd>Ctrl</kbd>+<kbd>C</kbd>: SnapRAID stops at the next block and saves its progress, showing *Aborting – SnapRAID is saving its state…* until it exits.

The **Output** card:

- follows new output until you scroll up;
- has *Copy*, *Download* (`snapraid-<command>-<time>.log`), *Clear* and *Collapse*/*Expand*;
- folds away after success, stays open after a failure.

A message reports the end, e.g. *"Sync" failed (exit code 1)*. Manual sync, scrub, fix and check can also [notify](notifications.md) you.

Jobs run on the server: you can close or reload the tab. Jobs from a schedule or another tab show up too, and the dashboard switches to their array. Full output is in the [log](logs.md).

## Safety stops

When it looks like data loss, SnapRAID refuses to run and names a `--force-*` option. The dashboard explains the stop and offers a confirmed retry, also for the last sync or scrub from the logs (e.g. a nightly schedule).

| Notice | Typical cause | Retry option |
|---|---|---|
| *Stopped for safety: files suddenly have zero size* | A crash truncated files to 0 bytes. Running now would store the empty files in parity, and their old content could no longer be restored. | `--force-zero` |
| *Stopped for safety: all files of a disk are missing* | Disk not mounted, or mounted elsewhere. Running now would drop its files from parity. | `--force-empty` |
| *Stopped for safety: several disks have a new UUID* | Disks were replaced, or mount points got mixed up | `--force-uuid` |

> [!WARNING]
> Check the cause first: the files named in the output (restore damaged ones with *fix*) and your mounts. Use *Sync anyway* / *Scrub anyway* only when the situation is intended, e.g. a disk is empty on purpose. It skips the safety check for that one run.

## Theme, language and animations

Stored per browser.

| Setting | Where | Options |
|---|---|---|
| Theme | *Theme* menu or command palette | *Light*, *Dark*, *System* (default, follows your OS) |
| Language | Language menu | English, German, Italian; default: browser language, else English |
| Animations | Your OS's *reduce motion* setting | Off with *reduce motion*, except spinners |

[Notifications have their own language setting](notifications.md).
