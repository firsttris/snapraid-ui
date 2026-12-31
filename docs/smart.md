---
description: "Watch SMART health in SnapRAID UI: temperature, failure probability, self-tests, what to do on warnings and fill-up forecast."
---

# SMART and disk health

See which disk is about to fail and what to do about it: **Health → SMART** in the sidebar. This page also covers the usage history and fill-up forecast on the dashboard.

<img src="screenshots/smart.png" alt="SMART page with per-disk health cards and attributes" width="900">

## Requirements

- SnapRAID UI reads the data with `snapraid smart`, which calls `smartctl` (smartmontools): in the Docker image, and the [installer](installation.md#without-docker) installs it.
- Docker: the container needs `--privileged`, see [Installation](installation.md). Without Docker the service runs as root.
- Some USB enclosures don't pass SMART data through.
- Network and virtual filesystems (NFS, CIFS, FUSE such as mergerfs, tmpfs) have no SMART data; SnapRAID 15.2 and newer skip them.

No data at all shows *SnapRAID found no disks with SMART data. …*

## Reading the page

Data is read when you open the page and kept for five minutes; *Refresh SMART data* reads it again.

The top lists disks rated **Critical** (*Replace these disks soon…*) or **Watch** (*Keep an eye on these disks:*) with reasons and [advice](#warnings-and-what-to-do), or says all disks look healthy.

*Probability that at least one disk fails in the next year* grows with the number of disks, so the per-disk threshold doesn't apply to it. Parity covers as many failures as you have parity levels.

### Disk cards

One card per disk, with temperature, *Failure / year*, age and, if reported, SSD wear and error counts. Click it for details.

### Details

- **SMART Attributes**: see [Attributes](#attributes).
- **History (N days)**: see [History](#history).
- **Self-test**: see [Self-tests](#self-tests).

**Output of snapraid smart** below is SnapRAID's text report for the whole array.

### Attributes

Common attributes come with a plain name and an explanation; the health-related ones first, the rest behind **Show all attributes**.

| Column | Meaning |
|---|---|
| *Value*, *Worst* | The vendor's health scale, higher is better. An attribute fails when *Value* drops to *Threshold*. |
| *Raw* | The disk's own count or reading, not compared with the threshold. For temperature (194, 190): °C, often with lowest and highest ever. |
| *Assessment* | *OK*, *Watch* or *Critical*. Flags are in its tooltip. |

> [!NOTE]
> Seagate disks report *Read error rate* (1), *Seek error rate* (7) and *ECC corrections* (195) with huge raw values. That is normal; the normalized value against the threshold counts.

### Ignoring an attribute

For an attribute your disk reports wrongly, click the crossed-out eye in its row and confirm. SnapRAID UI writes `smartignore <disk> <name>` to `snapraid.conf`, e.g. `smartignore d1 Raw_Read_Error_Rate`. SnapRAID then leaves it out of its report and failure probability.

> [!WARNING]
> Only ignore an attribute you know your disk reports wrongly. A real problem in it goes unnoticed afterwards: no warning on the page or by notification.

- Undo with *Stop ignoring* under *Ignored attributes*, which also lists hand-written rules for all disks (`smartignore * …`). Changes show at the next SMART read.
- At most **4 attributes per disk** (and 4 for all disks).
- Several hand-written `smartignore` lines for a disk don't add up: a later one overwrites entries of an earlier one. The list shows what applies; your first change in the UI merges them.
- Names need **SnapRAID 15** or newer (the image has it). With SnapRAID 14, e.g. your own `SNAPRAID_BIN`, write ids by hand (`smartignore d1 1`); some vendors use an id for something else.

## Warnings and what to do

The worst finding sets a disk's level. Numbers in brackets are SMART attribute IDs.

| Finding | *Watch* | *Critical* | Advice |
|---|---|---|---|
| SMART status `FAIL`: the disk reports itself as failing | | ✓ | Replace |
| SMART status `PREFAIL`: a pre-failure value is below its limit now | | ✓ | Replace |
| SMART status `LOGFAIL`: a pre-failure value was below its limit in the past | ✓ | | Replace |
| SMART status `LOGERR`: entries in the disk's error log, often a loose cable or a past power cut | ✓ | | Cable |
| SMART status `SELFERR`: a SMART self-test failed | ✓ | | Replace |
| Reallocated (5), pending (197) or uncorrectable (198) sectors above 0 | ✓ | | Replace |
| Uncorrectable read errors (187) above 0 | ✓ | | Replace |
| Transfer errors (CRC, 199) above 0 and [growing](#transfer-errors-crc) | ✓ | | Cable |
| Media errors (e.g. NVMe "Media and Data Integrity Errors") above 0 | ✓ | | Replace |
| SSD wear | 80 % or more | 100 % or more | Replace |
| Failure probability per year | from the threshold (default 25 %) | from 50 % | Replace |
| Temperature | above 50 °C | 60 °C or more | Cooling |
| SMART data could not be read (and the disk is not asleep) | ✓ | | Access |

- **Replace:** replace the disk before it fails; the [replacement wizard](disks.md) guides you.
- **Cable:** check cable or backplane. Replace it if the count keeps growing; a steady count is harmless.
- **Cooling:** improve it, heat shortens a disk's life.
- **Access:** check the disk is connected, Docker runs `--privileged`, and the USB enclosure passes SMART through.

### Failure probability

SnapRAID's estimate from the SMART data; healthy disks have a few percent per year. Change the threshold under [Notifications](notifications.md#smart-warnings) (*Warn from a yearly failure probability of*); page and messages share it.

### Transfer errors (CRC)

CRC errors (199) usually come from the cable or backplane, not the disk. The counter never goes down, so only **growth** warns:

- The first count seen is the harmless baseline.
- Growth rates the disk *Watch* for **30 days** after the last increase.
- An unchanged count only shows a note on the card.
- A smaller count (reset counter or other disk) becomes the new baseline.

Every SMART read updates the baseline, stored in `smart-baseline.json` in the data directory.

### Error log entries

*Error log entries* alone don't warn and are mostly harmless. The `LOGERR` status SnapRAID derives from the log does count as *Watch*.

### Degraded filesystems

A btrfs or bcachefs filesystem over several disks, or an mdadm RAID, runs *degraded* when a device is missing: data is readable, but its own redundancy is gone.

With SnapRAID 15, the dashboard shows *Filesystem degraded* (and *Degraded* next to the disk), and a scheduled `smart` run sends a [SMART warning](notifications.md#smart-warnings).

**What to do:** reconnect or replace the missing device and repair the filesystem (e.g. `btrfs replace`, or `mdadm --add`).

## Self-tests

The disk tests itself: **short** takes about two minutes, **long** reads the whole surface and takes hours, up to a day on large HDDs. The buttons show the disk's estimate.

- One disk: **Start short test** or **Start long test** in its *Self-test* tab.
- All disks: **Self-test** at the top of the page.
- **Stop test** cancels. The page checks progress every 15 seconds.
- **Last tests (from the disk)** shows *Passed*, *Failed* (with reason) or *Stopped*.

While testing:

- The array stays usable, but reads, writes, sync and scrub are slower.
- Spinning the disk down or restarting the server stops the test. The automatic spindown leaves testing disks awake.
- Tests can't be started while a job runs.
- A sleeping disk isn't woken to read the status; starting a test wakes it.

A failed test shows as `SELFERR` (*Watch*) and is reported by [SMART notifications](notifications.md#smart-warnings).

<details>
<summary>No self-tests offered? Technical requirements</summary>

- smartmontools 7 or newer (in the Docker image). Used: `smartctl -t short|long`, `smartctl -X`, `smartctl -c -l selftest`.
- Docker: `--privileged`.
- NVMe: drive and smartmontools must both support self-tests.
- With [snapraid-daemon](automation.md#snapraid-daemon-experimental), SnapRAID UI's own `smartctl` runs them, so its container must see the disks.

</details>

## Disks in standby

A sleeping disk is not woken for SMART. Its card shows *Standby*, and it:

- counts as fine, not as unreadable,
- adds no history point,
- keeps its CRC baseline.

The dashboard's disk table shows *Active*, *Idle* or *Standby (spun down)*.

## History

Each SMART read stores one point per disk and day (the latest wins): temperature, reallocated and pending sectors, CRC errors, media errors, SSD wear.

- The *History (N days)* tab appears from two days of data; counters are charted once above zero.
- The last **365** days are kept, in `smart-history.json` in the data directory.
- Disks are recognized by serial number, so history survives a slot change.

> [!TIP]
> History only grows when SMART is read: create a daily [`smart` schedule](scheduling.md#scheduled-smart-checks), which also sends [SMART notifications](notifications.md#smart-warnings).

## Usage history and fill-up forecast

The dashboard's *Disks* table shows how your array fills up.

**Recording.** Opening the dashboard stores used and free space of the array and each data disk, one point per config and day. Scheduled or manual `status` runs don't, so a day without a visit may have no point. The last **730** days are kept in `usage-history.json` in the data directory.

**Usage history.** From two days of data, the *History* tab charts the protected data with its trend, e.g. *Free space shrinks by about 120 GB per month (last 90 days).*

**Fill-up forecast.** A data disk that would be full within a year shows *full in about N days* (red within 60). It follows the trend of the last 90 days and needs data spanning at least 14.

Disks are marked *Filling up* from 85 % used and *Almost full* from 95 %. More in [Usage](usage.md).
