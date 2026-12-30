---
description: "All pages of the SnapRAID UI documentation at a glance: install, use and understand the web interface for SnapRAID."
---

# Documentation

Install SnapRAID UI, keep your array healthy with it, and see how it works inside. Also as a website with search: **https://firsttris.github.io/snapraid-ui/** (short version: [README](https://github.com/firsttris/snapraid-ui/blob/master/README.md)).

<img src="screenshot.png" alt="SnapRAID UI dashboard" width="900">

## Getting started

<div class="grid cards" markdown>

- [**Installation**](installation.md): Docker, Podman or the installer, disks, SMART access, HTTPS, updates
- [**Configuration**](configuration.md): environment variables and the data directory
- [**Security**](security.md): login, auth proxy, exposing the UI safely

</div>

## Using SnapRAID UI

<div class="grid cards" markdown>

- [**Using SnapRAID UI**](usage.md): dashboard, commands, restoring files, safety stops
- [**Scheduling**](scheduling.md): nightly sync, sync guard, scrub plans
- [**Notifications**](notifications.md): ntfy, e-mail and webhook
- [**SMART & disk health**](smart.md): warnings and what to do, fill-up forecast
- [**Logs**](logs.md): every run with its result and raw output
- [**Managing disks**](disks.md): add, replace and remove disks, back up your settings
- [**Automation**](automation.md): Docker containers, spindown, Home Assistant, AI agents
- [**Troubleshooting**](troubleshooting.md): common problems and their fixes

</div>

## Behind the scenes

<div class="grid cards" markdown>

- [**Architecture**](architecture.md): components, how jobs run, REST and WebSocket API
- [**Development**](development.md): local setup, tests, building and releasing

</div>

## Screenshots

<img src="screenshots/smart.png" alt="SMART monitoring" width="900">

<img src="screenshots/logs.png" alt="Log history" width="900">

<img src="screenshots/schedules.png" alt="Schedules" width="900">
