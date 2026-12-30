---
description: Install SnapRAID UI with Docker, Docker Compose, Podman or the installer, give it your disks and put it behind HTTPS.
---

# Installation

Run SnapRAID UI as one container with SnapRAID included, or without Docker as a binary with a systemd service. Most people start with [Docker Compose](#docker-compose).

## Requirements

- A Linux host with Docker or Podman, or with systemd for the [installer](#without-docker). The image [`tristanteu/snapraid-ui`](https://hub.docker.com/r/tristanteu/snapraid-ui) is published for **amd64** and **arm64**.
- Your data, parity and content locations mounted on the host (SnapRAID works on mounted file systems, not on raw devices).
- Nothing else. The image ships SnapRAID 15 (currently 15.3, built from the official release) and `smartctl`.

> [!IMPORTANT]
> SnapRAID UI needs **SnapRAID 14.0** or newer (for `snapraid --log`). Most distributions still ship 12.x, so use the bundled binary unless you have a 14.x build of your own.

> [!WARNING]
> Don't let two schedulers run SnapRAID on the same array. If cron jobs or scripts on the host (for example `snapraid-runner`) sync or scrub the array, disable them and use the UI's [scheduler](scheduling.md) instead.

## Docker Compose

1. Create a `docker-compose.yml` with your disks, password and time zone:

   ```yaml
   services:
     snapraid-ui:
       image: tristanteu/snapraid-ui:latest
       container_name: snapraid-ui
       restart: unless-stopped
       stop_grace_period: 2m
       ports:
         - "3000:80"
       volumes:
         # App data: config.json, snapraid.conf, schedules, logs
         - ./snapraid:/app/snapraid
         # Data, content and parity disks, at the same paths as on the host
         - /mnt/disk1:/mnt/disk1
         - /mnt/disk2:/mnt/disk2
         - /mnt/parity:/mnt/parity
       environment:
         # Login; remove both lines to leave the UI open (e.g. behind your own auth proxy)
         - SNAPRAID_UI_USERNAME=admin
         - SNAPRAID_UI_PASSWORD=change-me
         # Time zone for schedules (the container uses UTC otherwise)
         - TZ=Europe/Berlin
       privileged: true  # Needed for SMART data and the disk power state
   ```

2. Start it:

   ```bash
   docker compose up -d
   ```

3. Open `http://<your-server>:3000`.

The repository's [`docker/docker-compose.yml`](https://github.com/firsttris/snapraid-ui/blob/master/docker/docker-compose.yml) shows optional settings as comments. Its disk lines are commented out too.

## Docker run

The same setup as a single command:

```bash
docker run -d --name snapraid-ui \
  --stop-timeout 120 \
  --restart unless-stopped \
  --privileged \
  -p 3000:80 \
  -e SNAPRAID_UI_USERNAME=admin \
  -e SNAPRAID_UI_PASSWORD=change-me \
  -e TZ=Europe/Berlin \
  -v ./snapraid:/app/snapraid \
  -v /mnt/disk1:/mnt/disk1 \
  -v /mnt/disk2:/mnt/disk2 \
  -v /mnt/parity:/mnt/parity \
  tristanteu/snapraid-ui:latest
```

Set `TZ` to your time zone, otherwise schedules run in UTC. All settings: [environment variables](configuration.md#environment-variables).

## Podman Quadlet

To let systemd manage the container, use the [Quadlet](https://docs.podman.io/en/latest/markdown/podman-systemd.unit.5.html) unit [`docker/snapraid-app.container`](https://github.com/firsttris/snapraid-ui/blob/master/docker/snapraid-app.container) and the network [`docker/snapraid-net.network`](https://github.com/firsttris/snapraid-ui/blob/master/docker/snapraid-net.network).

SMART data and the disk power state need **rootful** Podman. System-wide, starting at boot:

```bash
sudo cp docker/snapraid-app.container docker/snapraid-net.network /etc/containers/systemd/
# The password for the login, read by the unit's Secret= line
printf 'your-password' | sudo podman secret create snapraid-ui-password -
# Edit the Volume= lines for your disks (and SNAPRAID_UI_USERNAME if you like)
sudo nano /etc/containers/systemd/snapraid-app.container
sudo systemctl daemon-reload
sudo systemctl start snapraid-app
```

- **App data** goes to `%h/snapraid` (`/root/snapraid` for a system unit). Create that directory first, or change the `Volume=%h/snapraid:/app/snapraid:Z` line.
- **Time zone:** add `Environment=TZ=Europe/Berlin` (with yours), otherwise schedules run in UTC.
- **Don't add `:Z` to the disk `Volume=` lines.** It would rewrite the SELinux label of every file on your disks; the unit sets `SecurityLabelDisable=true` instead.
- **Logs:** `journalctl -u snapraid-app` (add `--user` for a rootless unit) or `podman logs snapraid-ui`.

<details>
<summary>Rootless Podman</summary>

Copy the files to `~/.config/containers/systemd/` and use `systemctl --user` and `podman secret` without `sudo`. Rootless Podman cannot read SMART data or the disk power state.

</details>

<details>
<summary>Change the password, or run without a login</summary>

- The password is the Podman secret `snapraid-ui-password`. To change it, run `podman secret rm snapraid-ui-password`, create it again and restart the unit. All existing logins end.
- For plain text instead, remove the `Secret=` line and uncomment `Environment=SNAPRAID_UI_PASSWORD=...`.
- For no login, remove the `SNAPRAID_UI_USERNAME` and `Secret=` lines.

</details>

## Without Docker

The installer puts one binary (amd64 or arm64, glibc-based distributions such as Debian, Ubuntu, Fedora, openSUSE or Arch) and a systemd service on your host. Run:

```bash
curl -fsSL https://github.com/firsttris/snapraid-ui/releases/latest/download/install.sh | sudo sh
```

It prints the address and the login at the end. It:

1. Downloads `snapraid-ui-linux-<arch>` from the release, checks it against `SHA256SUMS` and installs it as `/usr/local/bin/snapraid-ui`.
2. Looks for **SnapRAID 14 or newer** (`/usr/local/bin/snapraid`, then the `PATH`). Without one, it builds SnapRAID 15.3 from the official release into `/usr/local/bin/snapraid`, installing `gcc` and `make` if missing. An older binary there is kept as `snapraid.old`. With a compiler older than GCC 11 (GCC 9 on ARM), as on Debian 11 or Ubuntu 20.04, it falls back to SnapRAID 15.2.
3. Installs `smartmontools` if `smartctl` is missing.
4. Writes `/etc/snapraid-ui/snapraid-ui.env` on the first install: port 3000, the data directory `/var/lib/snapraid-ui`, the SnapRAID binary, and a login `admin` with a random password.
5. Starts `snapraid-ui.service`. It runs as root, as SnapRAID and `smartctl` need your disks.

Nothing needs mounting, so the paths in an existing `snapraid.conf` stay valid. See [First start](#first-start) to add it.

**Settings** such as the password, the port or `TZ` (default: the host's time zone) are in `/etc/snapraid-ui/snapraid-ui.env`; apply changes with `sudo systemctl restart snapraid-ui`. All variables: [Configuration](configuration.md#environment-variables).

**Logs:** `journalctl -u snapraid-ui -f`. Without systemd, the installer sets up no service and prints the command to start the binary.

<details>
<summary>Installer options</summary>

Pass them as environment variables or arguments: `curl ... | sudo env SNAPRAID_UI_PORT=8090 sh` or `curl ... | sudo sh -s -- SNAPRAID_UI_PORT=8090`.

| Variable | Description |
|---|---|
| `SNAPRAID_UI_VERSION` | Install this release, e.g. `1.3.0`, instead of the latest |
| `SNAPRAID_UI_PORT` | Port on the first install (default 3000); later, change `PORT` in the settings file |
| `SNAPRAID_UI_SKIP_SNAPRAID` | `1` leaves SnapRAID and smartmontools alone, e.g. when you set `SNAPRAID_BIN` yourself |
| `SNAPRAID_UI_DOWNLOAD_URL` | Download the binaries and `SHA256SUMS` from here instead of the GitHub release |

</details>

## Disks and paths

The container only sees what you mount into it.

**Mount every disk at the same path as on the host.** If the host has `/mnt/disk1`, use `-v /mnt/disk1:/mnt/disk1`, not `/data/disk1`. The paths in your `snapraid.conf` then work both in the UI and with the SnapRAID command line on the host.

Mount everything the config refers to:

| What | Access | Notes |
|---|---|---|
| Data disks | read-write | Read-only works for `sync` and `scrub`, but `fix` (recovering files, replacing a disk) and `touch` write to the data disks, and recovered files get their owner and permissions set. |
| Parity disks | read-write | SnapRAID writes the parity files. |
| Content files | read-write | Every directory with a `content` file must be mounted and persistent. |
| `/app/snapraid` | read-write | The app [data directory](configuration.md#data-directory). |

> [!WARNING]
> A `content` file in a path that is not mounted, such as `/var/snapraid/snapraid.content`, lives inside the container and is lost when the container is recreated. Put content files on your data or parity disks, or in `/app/snapraid` (e.g. `content /app/snapraid/snapraid.content`). SnapRAID recommends one more content file than you have parity levels, each on a different disk.

If a disk is not mounted on the host when the container starts, the container sees its empty mount point instead. SnapRAID notices that all files of the disk are gone and stops the sync; see [Using SnapRAID UI](usage.md) for these safety stops.

## Privileged mode and SMART

SMART data and the disk power state (`smart`, `probe`, spin down) need the disk devices such as `/dev/sda`. The container only has them with `--privileged` (`privileged: true` in Compose, `PodmanArgs=--privileged` in the Quadlet unit).

Without it, syncing, scrubbing and all other commands still work. Only the [SMART page](smart.md), disk health warnings and the power state are unavailable.

> [!WARNING]
> A privileged container has broad access to the host. Read [Security](security.md) before exposing the UI beyond your home network.

## Docker socket (optional)

Needed only to [pause other containers](automation.md#pause-docker-containers) while SnapRAID syncs or scrubs:

```yaml
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
```

With Podman, mount its socket instead, e.g. `/run/podman/podman.sock:/var/run/docker.sock`.

## First start

Open the UI. Without a `snapraid.conf` in the data directory, the dashboard offers two options:

- **Add existing configuration.** Either:
  - copy your `snapraid.conf` into the data directory (`./snapraid/snapraid.conf` in the examples above, `/var/lib/snapraid-ui/` with the installer) and reload the page, or
  - leave it where it is and add it under *Manage arrays* → *Add existing file* with an absolute path (e.g. `/etc/snapraid.conf`; with the installer any path on the host works). In Docker, mount it first, e.g. `-v /etc/snapraid.conf:/etc/snapraid.conf`.
- **Set up a new array.** The [setup wizard](disks.md#set-up-a-new-array) lets you pick data and parity disks, writes the configuration and starts the first sync. In Docker, [mount the disks](#disks-and-paths) first.

If an existing config puts content files outside the mounted paths, mount those directories too, or [move the content files](#disks-and-paths).

## Reverse proxy and HTTPS

For HTTPS, put your own reverse proxy in front of the UI: port 80 in the container, 3000 on the host in the examples above and with the [installer](#without-docker). The proxy must:

- **Forward WebSockets** on `/ws`, otherwise live output and job status don't update.
- **Pass on the host name** (`Host` or `X-Forwarded-Host`), which the WebSocket checks.
- **Serve the UI at the root path** of a host name such as `snapraid.example.com`. A sub-path such as `example.com/snapraid/` doesn't work.
- **Be the only way in.** Bind the port with `127.0.0.1:3000:80`, or without Docker set `SNAPRAID_UI_HOST=127.0.0.1` ([details](security.md#behind-a-reverse-proxy)).

**Caddy** (WebSockets are forwarded automatically):

```caddyfile
snapraid.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

**Nginx:**

```nginx
server {
    listen 443 ssl;
    server_name snapraid.example.com;
    # ssl_certificate / ssl_certificate_key ...

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

See [Security](security.md#behind-a-reverse-proxy) for the login behind a proxy, or to use Authelia or Authentik instead.

## Install as an app

You can add SnapRAID UI to your home screen or app list, where it opens in its own window:

- **Android (Chrome):** ⋮ → *Install app* (or *Add to home screen*).
- **iPhone and iPad (Safari):** share button → *Add to Home Screen*.
- **Desktop (Chrome, Edge):** the install icon at the end of the address bar.

It needs a reachable server (no offline mode), and **HTTPS** or `localhost`: on `http://<your-server>:3000`, Chrome only offers a shortcut that opens a browser tab. Set up a [reverse proxy with HTTPS](#reverse-proxy-and-https) with a certificate the phone trusts. A public one (e.g. Let's Encrypt through Caddy) works as is; for a private CA such as Caddy's `tls internal`, install its root certificate on the phone.

## Updating

> [!TIP]
> Avoid updating while a sync or scrub is running. Restarting the container ends the running job; SnapRAID can resume an interrupted sync the next time it runs.

Your settings, schedules and logs stay in the data directory.

**Docker Compose:**

```bash
docker compose pull
docker compose up -d
```

**Docker run:** `docker pull tristanteu/snapraid-ui:latest`, remove the container and run the same `docker run` command again.

**Podman Quadlet:** the unit sets `AutoUpdate=registry`; run `podman auto-update`, or enable `podman-auto-update.timer` to update automatically.

**Without Docker:** run the [installer](#without-docker) again; it keeps your settings and data. Add `SNAPRAID_UI_VERSION=x.y.z` for a specific release.

An update may also bring a newer SnapRAID, tested with the UI before it is bundled.

| Image tag | Contents |
|---|---|
| `latest` | The newest release |
| `x.y.z`, `x.y` | A specific release or minor version, e.g. to pin an update |
| `edge` | Built by hand from the development branch, not a release |

## Using your own SnapRAID binary

The bundled binary is usually the better choice. To use another, mount it and set `SNAPRAID_BIN`:

```yaml
    volumes:
      - /usr/bin/snapraid:/usr/bin/snapraid:ro
    environment:
      - SNAPRAID_BIN=/usr/bin/snapraid
```

It must be **SnapRAID 14.0 or newer** and run inside the Debian-based container. A binary built for a different C library (for example on Alpine) won't start.

## Building the image yourself

From the repository root:

```bash
docker build -f docker/Dockerfile -t snapraid-ui .
# Pin another SnapRAID release
docker build -f docker/Dockerfile --build-arg SNAPRAID_VERSION=15.3 -t snapraid-ui .
```

Or with Compose: `docker compose -f docker/docker-compose.yml up --build`. More in [Development](development.md).

## Uninstalling

Removing SnapRAID UI leaves your array alone: parity and content files stay on the disks, usable with the SnapRAID command line.

**Without Docker:**

```bash
curl -fsSL https://github.com/firsttris/snapraid-ui/releases/latest/download/install.sh | sudo sh -s -- --uninstall
```

This removes the service and the binary. It keeps `/var/lib/snapraid-ui`, `/etc/snapraid-ui/` and SnapRAID; delete them yourself if you no longer need them.

**With Docker:**

1. Stop and remove the container: `docker compose down`, `docker rm -f snapraid-ui`, or for Podman `systemctl stop snapraid-app`, remove the `.container` and `.network` files, then `systemctl daemon-reload`.
2. Optionally remove the image: `docker image rm tristanteu/snapraid-ui`.
3. Optionally delete the data directory (`./snapraid` or `~/snapraid`). Download a [backup](disks.md) first if you might come back. It [doesn't contain everything](configuration.md#data-directory), e.g. no content files.
