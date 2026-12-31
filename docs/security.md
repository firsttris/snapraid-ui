---
description: "Protect SnapRAID UI: login and passkeys, authentication proxies and what you should never expose to the internet."
---

# Security

Treat access to SnapRAID UI like root access to your server. Turn on the [login](#built-in-login).

## What access to the UI means

Anyone who can use the UI can do a lot of damage:

- Run SnapRAID commands that write to your disks, including `fix` to recover files or a whole disk, which also sets owner and permissions of recovered files.
- Edit every `snapraid.conf` added under *Manage arrays* and list any directory. Any file can be added there, so this is no protection. The container runs as root, and so does the service of the [installer](installation.md#without-docker).
- Reach the host's devices: the recommended container is privileged, and without Docker there is no container at all.

> [!WARNING]
> **Never expose SnapRAID UI directly to the internet.** Keep it on your home network, or reach it through a VPN (WireGuard, Tailscale) or a reverse proxy with HTTPS and authentication.

## Built-in login

Set both variables to turn it on:

```yaml
    environment:
      - SNAPRAID_UI_USERNAME=admin
      - SNAPRAID_UI_PASSWORD=a-long-random-password
```

**If either is missing, the UI is open to anyone who can reach it.** The log at startup says `Login disabled`, or `Login enabled for user "<name>"`.

- There is one user.
- Without a valid session, the API and WebSocket answer `401 Unauthorized`. Exceptions: the health check, and [metrics](automation.md#prometheus-metrics) and [MCP](automation.md#ai-agents-mcp), which have their own tokens.
- With Podman, keep the password in a [Podman secret](installation.md#podman-quadlet).

### Changing the password

Click the key button next to *Log out* (bottom of the sidebar) to open *Password & passkeys*. Enter the current password and a new one with at least 12 characters.

The new password is stored only as a hash, applies until you change `SNAPRAID_UI_PASSWORD`, and signs out every other browser.

**Forgot the password?** Set a new `SNAPRAID_UI_PASSWORD` (or `SNAPRAID_UI_USERNAME`) and restart the container or service. The new one applies and **all passkeys are removed**. The log says `auth.json does not belong to SNAPRAID_UI_USERNAME and SNAPRAID_UI_PASSWORD`. A damaged `auth.json` (invalid JSON) is reset the same way.

### Passkeys

Sign in with your fingerprint, face or device PIN. Under *Password & passkeys* → *Passkeys* → *Add passkey*, give it a name and confirm with your password. The login page then shows *Sign in with a passkey*; the password keeps working too.

- **Needs HTTPS with a host name**, such as `https://nas.example.org` behind a [reverse proxy](#behind-a-reverse-proxy), or `http://localhost`. It doesn't work over `http://` or an IP address (`http://192.168.1.10:3000`).
- A passkey only works on the host name it was made on.
- A passkey login counts against the same [lockout](#failed-logins-and-lockout).
- Rename or delete passkeys in the same dialog.

### Sessions

A login lasts `SNAPRAID_UI_SESSION_HOURS` (default 168 hours, 7 days) and survives restarts and updates. The `snapraid_session` cookie is `HttpOnly` and `SameSite=Strict`, plus `Secure` over [HTTPS](#behind-a-reverse-proxy).

To end sessions:

- **Change the username or password:** ends all sessions (changed in the UI, your current browser stays signed in).
- **Delete `.session-secret`** in the data directory and restart the container (or `systemctl restart snapraid-ui`): ends all sessions.
- ***Log out*:** only removes the cookie in that browser. A stolen copy stays valid until it expires, so **if you suspect theft, change the password**.

### Failed logins and lockout

- **5 failed attempts** block that client address for the rest of a **15-minute** window from the first failure. The login page shows a countdown.
- Wrong passwords (also in *Password & passkeys*) and unknown passkeys count. Each failure is delayed by half a second.
- A successful login resets the counter; restarting the container or service clears all.

> [!NOTE]
> Behind a reverse proxy, **all users share one counter**, the proxy's address: five wrong passwords from anyone lock everyone out for up to 15 minutes. Restart the container if that happens to you.

## Behind a reverse proxy

[Set up the proxy](installation.md#reverse-proxy-and-https), then check:

- **Only the proxy reaches the UI.** Bind the port to localhost (`127.0.0.1:3000:80`) or use a shared Docker network without publishing a port. Without Docker, set `SNAPRAID_UI_HOST=127.0.0.1` if the proxy is on the same host, otherwise use a firewall.
- **It sends `X-Forwarded-Proto: https`**, so the cookie gets the `Secure` flag. Caddy and Traefik do this on their own; for Nginx add `proxy_set_header X-Forwarded-Proto $scheme;`.
- **It redirects HTTP to HTTPS**, so the cookie is never sent unencrypted.

## Using an authentication proxy instead

With Authelia, Authentik, oauth2-proxy or similar, you can leave the built-in login off:

1. Remove `SNAPRAID_UI_USERNAME` and `SNAPRAID_UI_PASSWORD`.
2. Make sure the UI is reachable **only** through the proxy (see above). Anyone who reaches its port directly has full access.
3. Protect the whole host name, including `/api` and `/ws`.

## Cross-origin requests

Websites on other host names can't act on SnapRAID UI through your browser, whether the login is on or not. A page from the **same host name on another port is trusted**. Scripts and `curl` are not affected. Behind a proxy, [pass on the host name](installation.md#reverse-proxy-and-https).

This does not replace the login: with it off, anyone in your network can still open the UI.

## What is stored

Security-relevant files in the [data directory](configuration.md#data-directory):

| File | Contents | Protection |
|---|---|---|
| `.session-secret` | Key that signs sessions | File mode `600` |
| `auth.json` | Password set in the UI (hashed), passkeys' public keys, a hash of the environment login | File mode `600`, not in backups |
| `notifications.json` | SMTP password, ntfy token | Plain text, file mode `600`. Not sent back to the browser. |
| `home-assistant.json` | MQTT password | Plain text, file mode `600`. Not sent back to the browser. |
| `engine.json` | snapraid-daemon addresses and passwords | Plain text, file mode `600`. Passwords are not sent back to the browser. |
| `maintenance.json` | Metrics and MCP access tokens | Plain text |
| `config.json`, `schedules.json`, histories | Settings and disk data | Plain text |
| `logs/` | SnapRAID output, including file names from your disks | Plain text |

The app never writes the environment password in plain text; the [installer](installation.md#without-docker) keeps it in `/etc/snapraid-ui/snapraid-ui.env` (file mode `600`, root only).

> [!WARNING]
> A file from *Download backup* contains these passwords and tokens in plain text. Keep it private.

## Checklist

- [ ] Login on with a long, random password (or passkeys, behind HTTPS), or an authentication proxy in front
- [ ] Not reachable from the internet, or only through a VPN or an HTTPS proxy
- [ ] Only container port 80 published, and only to the proxy if you use one; without Docker, `SNAPRAID_UI_HOST=127.0.0.1` or a firewall
- [ ] Data directory and backup files readable only by you
- [ ] Metrics and the MCP endpoint off, or their tokens kept private; MCP actions only allowed if you need them
- [ ] `--privileged` only if you need [SMART data](installation.md#privileged-mode-and-smart)
