<div align="center">
  <img src="frontend/logo.png" alt="servercentral Logo" width="120" />

  <h1>servercentral</h1>

  <p><b>Simple dashboard</b></p>

</div>

<br>

Self-hosted server status dashboard with shortcuts, system info, storage info, system load info, and a scratchpad synced across all open pages. Runs on the NAS OS VM (needs Docker socket + host /proc access).

<p align="center">
  <img src="imgs/servercentral.png" alt="screenshot" width="500"/>
</p>

## Layout
- `backend/` — FastAPI app
- `frontend/` — static dashboard, shortcuts, settings pages
- `data/` — settings.json + shortcuts.json, persists across container restarts (metric data itself is in-memory only, resets on restart)

## Build

```bash
git clone https://github.com/butterdori/servercentral.git
cd servercentral
cp docker-compose.example.yml docker-compose.yml
docker compose build
```

This builds the image locally. Edit the volume mounts in `docker-compose.yml`.

For storage space by server path, add the main path you want monitored:
```yaml
- /srv/mergerfs/pool:/mnt/hostfs/pool:ro
```

For physical disks, run `lsblk` on the host, find the `MOUNTPOINTS` column for the disk(s)
you want monitored, and add one line per disk:
```yaml
- /srv/dev-disk-by-uuid-e238....:/mnt/hostfs/sdc:ro
```

Then:
```bash
docker compose up -d --build
```

Dashboard: `http://<nas-ip>:9999`

## Setup

In Settings, add a storage entry with path `/mnt/hostfs/<name>` matching each mount above.

For Proxmox metrics, create a read-only API token (Datacenter → Permissions → API Tokens,
role `PVEAuditor`) and enter host, node, token id, and token secret in Settings. The section
stays hidden until all four are set.

Behind a reverse proxy, enable websocket support or the board will not connect.

## Sections

- **system** — host os, kernel, cpu, memory
- **board** — shared scratchpad, live-synced across tabs, in memory only
- **proxmox** — cpu, memory, uptime, load average
- **nas** — cpu, memory, uptime, load average
- **storage** — pool paths and physical disks
- **containers** — running and stopped
- **network** — public ip

Toggle any section, set themes, edit storage paths, hide containers, and adjust poll
intervals in Settings. Shortcuts resolve to tailscale or lan targets based on the inbound
address.

## Files

- `data/settings.json` — all settings, editable in the UI or directly
- `data/shortcuts.json` — plain JSON array
- `data/icons/` — uploaded shortcut icons
- `frontend/logo.png`, `frontend/favicon.ico` — swap to rebrand

Metrics are in memory and reset on restart.
