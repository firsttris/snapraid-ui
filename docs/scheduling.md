---
description: Run SnapRAID sync and scrub on a schedule in SnapRAID UI, with a sync guard against mass deletions.
---

# Scheduling

Run SnapRAID commands on a cron schedule, without a crontab on the host. Open **Schedules** in the sidebar.

<img src="screenshots/schedules.png" alt="Schedules: the next seven days, a nightly sync with touch and scrub, a weekly scrub and a SMART check" width="900">

## Creating a schedule

Click *Create Schedule* and fill in the panel:

| Section | What to set |
|---|---|
| *Configuration* | The SnapRAID config, only shown if you have more than one. |
| *What should run?* | *Sync*, *Scrub*, *Check* or *SMART*. Existing `status` or `diff` schedules keep their command. |
| *When?* | See [Choosing when it runs](#choosing-when-it-runs). |
| *Sequence* | `sync` only: the [nightly routine](#the-nightly-sync-routine). `scrub` has a [scrub plan](#scrub-plans) here. |
| *Sync guard* | `sync` only, see [Sync guard](#sync-guard). |
| *Name (optional)* | Used in the list and notifications. Empty: command and time, e.g. "Sync · Daily at 02:00". |

A new schedule is enabled.

> [!TIP]
> A good start for most arrays:
> - a daily `sync` with *Run touch first*, *Scrub afterwards* and the sync guard,
> - a daily `smart` job for [SMART warnings](notifications.md#smart-warnings) and a [SMART history](smart.md#history).

## Choosing when it runs

| Choice | Fields | Cron expression, e.g. |
|---|---|---|
| *Daily* | *Time* | `0 2 * * *` |
| *Weekly* | *Day of week*, *Time* | `0 2 * * 0` (Sunday, 2 AM) |
| *Monthly* | *Day of month (1-31)*, *Time* | `0 2 1 * *` (1st of the month, 2 AM) |
| *Every N hours* | *Every … hours* (1–23), *At minute* | `0 */6 * * *` |

*Next runs* previews the next three times.

*Edit as cron expression* takes five fields, `minute hour day month weekday`, with Sunday = 0: `30 3 * * 1-5` is 3:30 AM on weekdays. An invalid one (*Not a valid cron expression*) can't be saved. *Back to the simple choice* appears if the expression fits one of the four choices.

> [!NOTE]
> Times use the backend's time zone: the container's, or the host's without Docker.

### Missed runs

*Catch up on missed runs* helps if the server is sometimes off at the scheduled time:

- The job runs once, 5 minutes after SnapRAID UI starts, however many runs were missed.
- Not if the next regular run is less than an hour away.
- Disk checks and sync guard apply as always.

On for new schedules, off for those created before the option existed.

## The nightly sync routine

A `sync` schedule can run more in the same run, under *Sequence*. All are off by default:

| Option | What it does |
|---|---|
| *Run touch first* | `snapraid touch`: gives files without sub-second timestamps one, so moved and copied files are recognized. File dates stay. |
| *Pre-hash* | `sync -h`: reads new data twice and verifies it, so faulty RAM or cabling can't slip damaged data into the parity. Slower. |
| *Scrub afterwards* | `snapraid scrub` right after the sync. Plan: *Default*, *Custom amount* or *New blocks only*. |

- A step runs only if the previous one succeeded (OK or with warnings). Otherwise the notification lists the rest as "not run".
- If you start a job by hand between two steps, the next step fails with "Another job started before this step".

## Sync guard

A sync can destroy what you need to recover your files:

- **A data disk is missing, unmounted or suddenly empty:** the sync removes its files from the parity.
- **Ransomware encrypted files in place:** the sync replaces their parity with that of the encrypted files.

The guard is **off for new schedules**. Switch on *Skip the sync when many files changed*: `snapraid diff` then runs first, and the sync is skipped if

- it reports more deleted files than *Max. deleted files* (suggested **50**),
- it reports more updated files than *Max. changed files* (suggested **100**, like `sync_threshold_updates` of snapraid-daemon), or
- `diff` itself fails.

An empty field means no limit for that kind; at least one needs a number. Schedules created before the changed-files check have no limit for them: edit the schedule and enter one.

> [!TIP]
> Set the limits above a normal day's changes, but far below the number of files on your smallest data disk.

### What to do after a skip

The row shows *Skipped* with the reason, and you get a [*A scheduled job was skipped*](notifications.md#events) notification.

- **Deleted files:** check on the [Changes](usage.md#changes-since-the-last-sync) page whether a disk is missing. If the deletions are intended, start the sync manually.
- **Changed files:** open a few (the *Changed* tab of the [Changes](usage.md#changes-since-the-last-sync) page).
  - Unreadable? **Do not sync.** Restore them there, the parity still holds the old content.
  - You changed them yourself, e.g. re-tagged music? Start the sync manually.

## Scrub plans

For a `scrub` schedule and *Scrub afterwards*:

| Plan | SnapRAID arguments | What it checks |
|---|---|---|
| *Default* | *(none)* | About 8% of the array, only blocks not checked for at least 10 days. |
| *Custom amount* | `-p <percent> -o <days>` | *Amount (%)* (1–100) of the array, only blocks older than *Older than (days)*. |
| *New blocks only* | `-p new` | Blocks synced but never checked. |
| *Full* | `-p full` | The whole array, can take many hours. Not for *Scrub afterwards*. |

*Bad blocks only* (`-p bad`) can't be scheduled: run it manually after a repair, see [Usage](usage.md).

## The schedule list

*Next 7 days* shows what runs when; a [skipped](#skipping-the-next-run) run is struck through. Schedules due at the same time run one after the other.

Per schedule:

- **Switch:** enables or disables it. A disabled schedule stays saved but never runs.
- **Run now:** runs it at once exactly as at its time (steps, [sync guard](#sync-guard), disk checks, Docker pause, notifications). Works on disabled ones, so you can try a routine first. Greyed out while a job runs.
- **⋯ menu** (*More actions*): *Edit*, *Skip next run*, *Delete*.
- **Last run:** *Succeeded*, *With warnings*, *Failed*, *Aborted*, *Incomplete*, *Skipped* or *Not run yet*.

### Skipping the next run

*Skip next run* leaves out one timed run, e.g. while a disk is out for repair. The row shows *Next run skipped*.

- *Run next time again* takes it back.
- The run is recorded as *Skipped* ("Skipped once, as asked."), without notification.
- *Run now* is not affected.

Every command of a scheduled run writes its own log under [Logs](logs.md) and shows in the live output.

## When a schedule is skipped

Checked in this order:

| Reason | Shown as |
|---|---|
| *Skip next run* was set | *Skipped once, as asked.* |
| Another job was running and didn't finish within 6 hours | *Another job was running.* |
| The [replacement wizard](disks.md) is replacing a disk of this config | *A disk is being replaced, scheduled jobs are paused.* |
| A data disk is missing or empty, or a parity file is gone (`sync`, `scrub`, `touch`, `check`, `fix`) | "d3 missing or empty, probably not mounted. …" |
| The [sync guard](#sync-guard) stopped a sync | "… deleted files, more than allowed …", "… changed files, more than allowed …" or "Diff before sync failed: …" |

- Skipped runs are **not retried**, the schedule runs again at its next time.
- Each skip you didn't ask for sends *A scheduled job was skipped*, if that [event](notifications.md#events) is on.
- After a disk replacement, that config's schedules resume once the wizard's final sync has succeeded.

A due schedule waits up to 6 hours for a running job. It isn't queued twice. While it runs, you can't start other commands in the UI.

<details>
<summary>When does a disk count as missing?</summary>

Its directory doesn't exist, or is empty (apart from `lost+found`) although the content file lists files on it. The check uses `snapraid status`, which doesn't touch the disks. A disk on another filesystem than at the last sync (expected after a replacement) is only flagged on the dashboard.

</details>

## Scheduled SMART checks

Each run of a `smart` schedule reads all disks of the config and:

- adds a point to the [SMART history](smart.md#history),
- updates the [CRC baseline](smart.md#transfer-errors-crc),
- sends a [SMART warning](notifications.md#smart-warnings) for new or changed problems. Only scheduled runs do, not opening the SMART page.

## Where schedules are stored

In `schedules.json` in the data directory (see [Configuration](configuration.md)). They are part of the [backup](disks.md) and reload right after a restore.
