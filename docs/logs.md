---
description: "Every SnapRAID run with its result, figures and raw output in SnapRAID UI: filters, run overview and retention."
---

# Logs

See how every SnapRAID run went, whether you or a schedule started it: result, figures, errors and full output.

<img src="screenshots/logs.png" alt="Log history with run overview" width="900">

## What gets logged

- **Logged:** sync, scrub, check, restore (fix), touch and pool from the dashboard, the disk wizards' steps and every schedule step (including SMART checks).
- **Not logged:** skipped [scheduled runs](scheduling.md), *Status*, *Diff*, *File List*, *Duplicates* (also deleting them) and the sync preview.

Files are named `<command>-YYYYMMDD-HHMMSS.log` (start time in UTC, e.g. `sync-20261005-031500.log`) and live in the logs directory of the [data directory](configuration.md). They are SnapRAID's structured logs, one `tag:value` line per event ([how the UI reads them](architecture.md)).

## The log list

Newest first, grouped by day: command, start time, duration, size and, if logs come from several configurations, its name. An icon shows the result (spinner and *Live* while running); a badge marks *With warnings*, *Failed*, *Aborted* and *Incomplete*.

The page header shows the count and retention, e.g. *100 logs · Retention 100 files or 30 days*.

### Filtering and searching

| Filter | What it does |
|---|---|
| *Search logs...* | File name, command, config path, result, date and time. Not the contents: use the [raw log](#raw-log) filter for those. |
| *All* and one button per command | Only that command; click it again for all |
| *Problems* | Only *With warnings*, *Failed* or *Aborted* (shown when there are any); combines with a command |

*Reset filters* appears when nothing matches.

### Opening a log

Click an entry, then step through with <kbd>↑</kbd> and <kbd>↓</kbd>. The address (`/logs?file=sync-20261005-031500.log`) can be bookmarked or shared. The dashboard's *Log* links open logs this way. On narrow screens, *Back to the list* returns.

## Viewing a log

At the top: command, result, start time, *Config*, *Duration* (start to last write), *Size* (and lines), SnapRAID *Version* and the command line, without the `-c` and `-l` the UI always adds (e.g. `$ snapraid sync -h`).

Buttons: *Copy to clipboard*, *Download*, *Delete*.

> [!NOTE]
> Browsers allow copying only over HTTPS or on `localhost`. On plain HTTP, use *Download*.

A running job's log reloads every few seconds.

### Overview

The tab's number counts errors and warnings.

- **Result**: SnapRAID's exit status (e.g. `exit: ok`) with an explanation
- **Figures**: summary totals, such as *Added*, *Removed* or *Data errors*; error counts above zero are red
- **Errors and warnings**: click the line number (`#123`) to jump to the raw log
- **Affected files**: block errors per file, the worst 8 listed
- **SnapRAID report**: e.g. the status table

### Raw log

Every line, colored: errors red, warnings yellow, summary cyan, minor lines dimmed.

| Control | What it does |
|---|---|
| *Filter lines...* | Only matching lines, highlighted and counted |
| *Less detail* | Hides progress, memory and device lookup lines |
| *Wrap* | Wraps long lines |

Long logs show the first 2,000 lines, then *Show all N lines*. Jumps from the overview work beyond that.

## Results

| Result | Meaning |
|---|---|
| *Succeeded* | No errors, or a fix or check recovered them all |
| *With warnings* | Warnings (e.g. files changed during a sync), or a check found errors a fix can repair |
| *Failed* | Errors, or a fatal error stopped it |
| *Aborted* | Stopped early, e.g. with *Abort*; progress was saved |
| *Incomplete* | No result in the log, e.g. the process was killed or the container or service stopped |

## Retention and cleanup

Set the limits with *Retention* on the *Logs* page, or in [`config.json`](configuration.md):

| Setting | Default | Meaning |
|---|---|---|
| `logs.maxFiles` (*Number of logs*) | `100` | Keep at most this many, the newest |
| `logs.maxAge` (*Days*) | `30` | Delete logs older than this |

A log beyond either limit is deleted; `0` or an empty field turns that limit off. Cleanup runs **after every job, when the backend starts** and with **Clean Old** (asks first).

The last sync, scrub, check and fix of each array are always kept.

To delete one log, use its trash icon in the list or *Delete* in the log. A running job's log can't be deleted.

> [!TIP]
> The dashboard's cards, [safety stop notice](usage.md#safety-stops) and *Check Report* come from logs. If you delete them by hand, *Last sync* and *Last scrub* show *No log*, and the check report is gone until the next check.
