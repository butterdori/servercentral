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

This builds the image locally. 

## Configure before first run

Edit docker-compose.yml as needed to match your actual disks. simply add the main path you want monitored (e.g. a mergerfs pool or any mount you care about the free space on):
```yaml
- /srv/mergerfs/pool:/mnt/hostfs/pool:ro
```  

For physical disks, run `lsblk` on the host, find the `MOUNTPOINTS` column for the disk(s) you want monitored, and add one line per disk:
```
- <host mountpoint from lsblk>:/mnt/hostfs/<any name>:ro
```
e.g. `lsblk` shows `sdc` mounted at `/srv/dev-disk-by-uuid-e238.../`, so:
```yaml
- /srv/dev-disk-by-uuid-e238....:/mnt/hostfs/sdc:ro
```
Then in Settings, add a storage device with path `/mnt/hostfs/sdc`. The name after `hostfs/` just needs to match between the two.

## Run

```
docker compose up -d
```

Dashboard: `http://<omv-ip>:9999`  
Shortcuts: `http://<omv-ip>:9999/shortcuts.html`  
Settings: `http://<omv-ip>:9999/settings.html`

## Editing shortcuts via shell

`data/shortcuts.json` is a plain JSON array, editable directly with `vim` on the host — changes reflect on next page load, no restart needed.
