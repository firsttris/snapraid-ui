---
description: Get notified by ntfy, e-mail or webhook when a SnapRAID job fails, data errors turn up or a disk shows SMART warnings.
---

# Notifications

Hear about failed jobs, damaged data, skipped syncs and sick disks by ntfy push, e-mail or webhook. Set it up under **Notifications** in the sidebar, then click *Save*.

<img src="screenshots/notifications.png" alt="Notification channels and events" width="900">

## Channels

Enable any of the three; every message goes to all of them.

### ntfy (push to your phone)

[ntfy](https://ntfy.sh) is a free app for Android and iOS, no account needed. You can self-host the server.

| Field | Default | Description |
|---|---|---|
| *Server* | `https://ntfy.sh` | Your ntfy server. |
| *Topic* | *(empty)* | *Random* generates a name like `snapraid-…`. |
| *Access token (optional, for protected topics)* | *(empty)* | Sent as `Authorization: Bearer <token>`. |

1. Install the app and subscribe to your topic (*Open in the browser* shows it on the server).
2. Click *Send test*.

> [!WARNING]
> Anyone who knows the topic name can read along on a public server. Keep it random, or use a protected topic with an access token.

| Severity | ntfy priority | Tag |
|---|---|---|
| info | 2 (low) | `white_check_mark` |
| warning | 4 (high) | `warning` |
| error | 5 (max) | `rotating_light` |

With an [*Address of this UI*](#general-settings), tapping the message or its "SnapRAID UI" button opens the UI.

### E-mail (SMTP)

Works with any SMTP server, e.g. your mail provider's.

| Field | Description |
|---|---|
| *SMTP server* | Host name, e.g. `smtp.gmail.com`. |
| *Encryption* | *STARTTLS* (port 587, required), *SSL/TLS* (port 465) or *None* (port 25, no TLS). The port follows unless you changed it. |
| *Port* | Default 587. |
| *Username* / *Password* | Leave the username empty for servers without login. |
| *Sender* | The `From` address. Empty: the username, which then must be an e-mail address. |
| *Recipient (comma separated)* | One or more addresses. |

The subject is `[SnapRAID] <title>`.

> [!TIP]
> Gmail: `smtp.gmail.com`, port 587, STARTTLS, and an [app password](https://support.google.com/accounts/answer/185833) instead of your account password.

### Webhook

A JSON `POST` to your URL (`http://` or `https://`). Works as is with Discord, Slack and Mattermost webhooks, and with Home Assistant, n8n or Node-RED. A response other than 2xx counts as a failure.

<details>
<summary>Request body and fields</summary>

`Content-Type: application/json`

```json
{
  "event": "job_failed",
  "severity": "error",
  "title": "Failed: Nightly sync",
  "message": "Touch: OK (2 s)\nSync: failed (5 s)\n  <reason SnapRAID gave>\nScrub: not run\n\nConfig: snapraid.conf",
  "url": "http://nas:3000",
  "timestamp": "2026-10-05T02:00:07.123Z",
  "text": "**Failed: Nightly sync**\nTouch: OK (2 s)\n...\n\nhttp://nas:3000",
  "content": "**Failed: Nightly sync**\nTouch: OK (2 s)\n...\n\nhttp://nas:3000"
}
```

| Field | Type | Description |
|---|---|---|
| `event` | string | `job_failed`, `data_errors`, `schedule_skipped`, `smart_warning`, `job_succeeded`, `monthly_report` or `test`. See [Events](#events). |
| `severity` | string | `info`, `warning` or `error`. |
| `title` | string | Short title, in the [message language](#general-settings). |
| `message` | string | Plain text, lines split by `\n`. |
| `url` | string | The [*Address of this UI*](#general-settings), omitted if empty. |
| `timestamp` | string | Time of sending, ISO 8601 in UTC. |
| `text` | string | `**<title>**`, a line break, the message, then an empty line and the UI address if set. Cut to 1900 characters. For Slack and Mattermost. |
| `content` | string | Same as `text`, for Discord. |

For automations, use `event` and `severity`: the text depends on the language.

</details>

## Events

Choose under *When to notify*:

| Event | Default | `event` | Severity | When |
|---|---|---|---|---|
| *A job failed* | on | `job_failed` | error | SnapRAID stopped with an error, e.g. a disk is missing. |
| *Data errors found* | on | `data_errors` | error | I/O errors or silently corrupted blocks. Repair with *Repair and verify* on the dashboard. |
| *A scheduled job was skipped* | on | `schedule_skipped` | warning | See [When a schedule is skipped](scheduling.md#when-a-schedule-is-skipped). |
| *SMART warning* | on | `smart_warning` | warning; error if a disk is critical or a filesystem degraded | See [SMART warnings](#smart-warnings). |
| *A job completed* | off | `job_succeeded` | info | A summary after every successful run. |
| *Monthly report* | off | `monthly_report` | info or warning | See [Monthly report](#monthly-report). |

- One message per run, even for a [nightly routine](scheduling.md#the-nightly-sync-routine): *Data errors found* wins over *A job failed*, which wins over *A job completed*.
- A job you stopped (*Aborted*) sends nothing.

A run message lists each step with result and duration, then the config file:

```text
Sync: OK (12 min)
  152 added, 3 updated, 10 removed, 0 moved
Scrub: OK (41 min)

Config: snapraid.conf
```

### Monthly report

Sent on the 1st at 9:00 (or once the server is back), about last month, for every shown array:

- syncs, scrubs, checks and fixes that ran, failed or were skipped,
- bad blocks, scrub progress and age of the oldest block,
- used space, its change and when the array is full (from two weeks of data on),
- SMART counters that went up, and the hottest disk.

It is a *warning* if a run failed, blocks are bad or a SMART error counter went up, else *info*, so you also hear that all is fine. The first one comes on the 1st after SnapRAID UI's first start. *Send the last 30 days now* sends one at once, with the saved settings.

### Manual jobs

Only scheduled jobs send messages, unless you switch on *Also for jobs started in the UI*. It covers `sync`, `scrub`, `fix` and `check`, titled e.g. "Failed: Manual Scrub".

### SMART warnings

> [!NOTE]
> Only **scheduled runs of the `smart` command** send them, not opening the SMART page. Create a daily [`smart` schedule](scheduling.md#scheduled-smart-checks).

Disks are judged as on the [SMART page](smart.md#warnings-and-what-to-do). One message per config lists the disks with new or changed problems, plus advice:

```text
d2 (/dev/sdb, WDC WD40EFRX, WD-WCC4E1234567): 8 reallocated sectors

Consider replacing the disk before it fails.
```

Each problem is reported **once, until it changes**:

- a new kind of problem, or warning becomes critical,
- a sector or error count changes, e.g. 8 to 12.

Temperature, failure probability and SSD wear values may drift without a new message. A disk that was healthy again is reported anew. A [degraded filesystem](smart.md#degraded-filesystems) is reported once, and again if it degrades after a repair. This state is in `notifications-state.json` in the data directory.

*Warn from a yearly failure probability of* (default **25 %**, 1–100) applies to messages and the SMART page: from this value it warns, from 50 % it is critical.

## General settings

| Field | Description |
|---|---|
| *Language of the messages* | English, Deutsch or Italiano, independent of the UI language. |
| *Address of this UI* | Messages link here, e.g. `http://nas:3000`. Empty: no link. |

Before any channel is set up, both are prefilled from your browser. Check the address if you use a reverse proxy or another host name.

### Heartbeat

A sign of life: after every successful scheduled run, SnapRAID UI sends a `GET` to your URL. A service such as [healthchecks.io](https://healthchecks.io), an [Uptime Kuma](https://uptime.kuma.pet) push monitor or Dead Man's Snitch alerts you when the pings stop, even if the server is off.

| Field | Description |
|---|---|
| *URL* | The ping URL, e.g. `https://hc-ping.com/<uuid>` or `https://uptime.example.com/api/push/<token>`. `http://` or `https://`. |

- A ping needs every step to succeed (warnings count). Skipped, failed and aborted runs send none.
- Set the check's period to your schedule, for a nightly sync one day plus grace time.
- *Send ping* tries the URL as entered.

## Testing

*Send test* on a channel uses the values in the form, saved or not. You see *Test notification sent* or *Test failed: …* with the error (for webhooks, status code and start of the response).

The test has the title "Test notification" (in the message language), `event: "test"` and severity `info`. The heartbeat has *Send ping*, see [Heartbeat](#heartbeat).

## Good to know

- Sending times out after 15 seconds per channel. A failed notification never fails the job; see the backend log (`docker logs snapraid-ui`, or `journalctl -u snapraid-ui` [without Docker](installation.md#without-docker)).
- Settings are in `notifications.json` in the data directory, readable only by its owner (mode 600), as it holds the SMTP password and ntfy token. The browser only gets `********`; leave it to keep the secret.
- The [backup](disks.md) includes `notifications.json`, password and token too. Keep backup files private.
