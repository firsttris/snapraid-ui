---
title: A web interface for SnapRAID
description: >-
  SnapRAID UI runs and schedules sync, scrub and check, watches SMART health, restores files and
  guides you through replacing a disk, from any browser. Self-hosted, one Docker image with SnapRAID 15.
hide:
  - navigation
  - toc
---

<!-- The page to pass on: what SnapRAID UI does, in pictures. Installing and the details are on the
     linked pages; the pictures come from the demo sandbox (e2e/screenshots/readme.spec.ts, see
     development.md). The dashboard exists light and dark; the other pictures are light only and
     serve both color schemes of this page. -->

<div class="showcase-hero" markdown>

<p class="showcase-kicker">SnapRAID, self-hosted, in the browser</p>

# Your array at a glance, not in a log file.

<p class="showcase-claim">Sync, scrub and schedule, watch your disks and their SMART health, restore files and
replace a failed disk, from any browser. One Docker image with SnapRAID 15 included, or one installer.</p>

[Get started](installation.md){ .md-button .md-button--primary } [Source on GitHub](https://github.com/firsttris/snapraid-ui){ .md-button }

<p class="showcase-hinweis" markdown>Your existing snapraid.conf, the unchanged snapraid binary, open source. [All pages at a glance](overview.md)</p>

</div>

<div class="showcase-shot showcase-shot--hero" markdown>
![SnapRAID UI dashboard: array health, last sync and scrub, scrub coverage, next job and usage per disk](screenshot.png#only-light){ width="2560" height="1800" }
![SnapRAID UI dashboard: array health, last sync and scrub, scrub coverage, next job and usage per disk](screenshot-dark.png#only-dark){ width="2560" height="1800" }
</div>

<div class="showcase-feature" markdown>
<div markdown>
<span class="showcase-kicker">Integrity</span>

## Is everything still intact?

What needs attention, how much of the array scrub has verified and how old the checked blocks are,
instead of `snapraid status` output. Bad blocks are repaired and verified with one click.

[Integrity](usage.md#integrity)
</div>
<div class="showcase-shot" markdown>
![Integrity page: what needs attention, scrub coverage and the age of the checked blocks](screenshots/integrity.png){ width="2560" height="2300" loading="lazy" }
</div>
</div>

<div class="showcase-feature showcase-feature--flip" markdown>
<div markdown>
<span class="showcase-kicker">SMART</span>

## The next disk to fail, before it does

Health, temperature and failure probability per disk, attributes explained in plain words, short and
long self-tests in the browser, and a warning about a disk that is not mounted before a sync drops
its files.

[SMART and disk health](smart.md)
</div>
<div class="showcase-shot" markdown>
![SMART monitoring with per-disk health, temperature and failure probability](screenshots/smart.png){ width="2560" height="2420" loading="lazy" }
</div>
</div>

<div class="showcase-feature" markdown>
<div markdown>
<span class="showcase-kicker">Scheduling</span>

## The nightly routine, without a crontab

Touch, sync, then scrub, every night. Cron schedules without editing a crontab, a sync guard against
mass deletions, and *Skip next run* or *Run now* when you need it.

[Scheduling](scheduling.md)
</div>
<div class="showcase-shot" markdown>
![Scheduled jobs: nightly sync with touch and scrub, weekly scrub, SMART check](screenshots/schedules.png){ width="2560" height="1800" loading="lazy" }
</div>
</div>

<div class="showcase-feature showcase-feature--flip" markdown>
<div markdown>
<span class="showcase-kicker">Files</span>

## Deleted by mistake? Back from parity

What the next sync would record: new files with folder sizes, deleted, changed and moved ones.
Deleted and changed files come back to their state of the last sync, picked from a list, with the
owner and permissions of their folder.

[Changes and recovering files](usage.md#files)
</div>
<div class="showcase-shot" markdown>
![Changes since the last sync: new files with folder totals](screenshots/changes.png){ width="2560" height="1800" loading="lazy" }
</div>
</div>

<div class="showcase-feature" markdown>
<div markdown>
<span class="showcase-kicker">Notifications</span>

## Hear about it before a second disk fails

ntfy, e-mail or webhook when a job fails, data errors turn up or a disk shows SMART warnings, and a heartbeat for
healthchecks.io or Uptime Kuma.

[Notifications](notifications.md)
</div>
<div class="showcase-shot" markdown>
![Notification channels and events: ntfy, e-mail and webhook](screenshots/notifications.png){ width="2560" height="1800" loading="lazy" }
</div>
</div>

<div class="showcase-feature showcase-feature--flip" markdown>
<div markdown>
<span class="showcase-kicker">Logs</span>

## Every run, with its result

Every sync, scrub and check with result, figures and raw output, searchable and filterable, with
retention.

[Logs](logs.md)
</div>
<div class="showcase-shot" markdown>
![Log history: every run with result, figures and raw output](screenshots/logs.png){ width="2560" height="1800" loading="lazy" }
</div>
</div>

<div class="showcase-center" markdown>

<span class="showcase-kicker">Automation</span>

## Next to what you already run

</div>

<div class="showcase-cards" markdown>
<div markdown>
**Docker containers**

Paused during sync and scrub, so no file changes under SnapRAID. [Automation](automation.md#pause-docker-containers)
</div>
<div markdown>
**Spindown**

Idle disks spin down; status, protected files and duplicates come from the content file.
[Spin down](automation.md#spin-down-idle-disks)
</div>
<div markdown>
**Home Assistant and Prometheus**

Each array as a device via MQTT discovery, and Prometheus metrics. [Home Assistant](automation.md#home-assistant)
</div>
<div markdown>
**AI agents (MCP)**

Ask Claude how your array is doing; it only reads until you allow actions.
[AI agents](automation.md#ai-agents-mcp)
</div>
</div>

<div class="showcase-center" markdown>

## And why SnapRAID UI?

<p class="showcase-claim">Your disks deserve more than a cron job and a log file nobody reads.</p>

</div>

<div class="showcase-cards showcase-cards--sechs" markdown>
<div markdown>
**Keeps your setup**

Your `snapraid.conf`, parity and content files stay as they are; back to the command line anytime.
</div>
<div markdown>
**Guided through the hard parts**

Wizards to set up an array, replace a failed disk or remove one. [Managing disks](disks.md)
</div>
<div markdown>
**SnapRAID 15 included**

The image and the installer bring SnapRAID 14 or newer, for its structured log.
</div>
<div markdown>
**Safe to expose**

Optional login with passkeys, or behind an authentication proxy. [Security](security.md)
</div>
<div markdown>
**On the phone too**

Light and dark, installs as an app, English, German and Italian.
</div>
<div markdown>
**Open source**

AGPL-3.0; issues and pull requests welcome. [Development](development.md)
</div>
</div>

<div class="showcase-hero" markdown>

## Your disks. <span class="showcase-akzent">In one place.</span>

<p class="showcase-claim">One container for amd64 and arm64 with SnapRAID 15 and smartctl, or a systemd
service from the installer:</p>

```bash
curl -fsSL https://github.com/firsttris/snapraid-ui/releases/latest/download/install.sh | sudo sh
```

[Install](installation.md){ .md-button .md-button--primary } [Docker Compose](installation.md#docker-compose){ .md-button }

</div>
