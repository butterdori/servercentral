const THEMES = [
  "nord-light","nord-dark","catppuccin-latte","catppuccin-mocha",
  "one-half-light","one-half-dark","solarized-light","solarized-dark",
  "gruvbox","dracula","tokyo-night"
];

let liveTimer = null;
let liveIntervalSec = 5;

async function applyStoredTheme() {
  try {
    const s = await fetch("/api/settings").then(r => r.json());
    document.documentElement.setAttribute("data-theme", s.theme || "nord-light");
  } catch (e) {}
}
applyStoredTheme();

function fmtBytes(n) {
  if (n == null) return "-";
  const units = ["B","KB","MB","GB","TB"];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return n.toFixed(1) + " " + units[i];
}

function fmtUptime(sec) {
  if (sec == null) return "-";
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  return `${d}d ${h}h`;
}

function barClass(pct) {
  if (pct >= 90) return "red";
  if (pct >= 80) return "amber";
  return "";
}

function bar(pct) {
  return `<div class="bar-track"><div class="bar-fill ${barClass(pct)}" style="width:${Math.min(pct,100)}%"></div></div>`;
}


let clientSource = null;

async function loadClientSource() {
  if (clientSource) return clientSource;
  try {
    const info = await fetch("/api/client").then(r => r.json());
    clientSource = info;
  } catch (e) {
    clientSource = {source: "unknown", ip: ""};
  }
  return clientSource;
}

function normalizeUrl(u) {
  if (!u) return "";
  u = u.trim();
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(u)) return u;
  if (u.startsWith("//")) return "http:" + u;
  return "http://" + u;
}

function shortcutUrl(s) {
  const src = clientSource ? clientSource.source : "unknown";
  let chosen;
  if (src === "tailscale") chosen = s.tailscale || s.lan;
  else if (src === "lan") chosen = s.lan || s.tailscale;
  else chosen = s.lan || s.tailscale;
  return normalizeUrl(chosen);
}

function iconHtml(s) {
  if (s.icon) return `<img src="${s.icon}" alt="" onerror="this.outerHTML='<div class=\\'fallback\\'>${(s.name||'?')[0].toUpperCase()}</div>'">`;
  return `<div class="fallback">${(s.name || "?")[0].toUpperCase()}</div>`;
}

function systemCard(sys) {
  if (!sys || !sys.ok) return "";
  const row = (l, v) => v ? `<div class="row"><span class="label">${l}</span><span>${v}</span></div>` : "";
  return `<div class="card">
    <h2>system</h2>
    <div class="host-row">
      <div>
        ${row("host", sys.hostname)}
        ${row("os", sys.os)}
        ${row("kernel", sys.kernel)}
        ${row("uptime", fmtUptime(sys.uptime_sec))}
      </div>
      <div>
        ${row("cpu", sys.cpu_model)}
        ${row("cores", sys.cores)}
        ${row("memory", sys.mem_total ? fmtBytes(sys.mem_total) : "")}
        ${row("docker", sys.docker_version)}
      </div>
    </div>
  </div>`;
}

const BOARD_TABS_KEY = "servercentral-board-tabs";
let boardTabs = [];
let boardActive = null;
let boardWs = null;
let boardApplying = false;
let boardSendTimer = null;
let boardRetry = 0;

function loadBoardTabs() {
  try {
    const saved = JSON.parse(localStorage.getItem(BOARD_TABS_KEY) || "null");
    if (saved && Array.isArray(saved.tabs) && saved.tabs.length) {
      boardTabs = saved.tabs;
      boardActive = saved.active && boardTabs.includes(saved.active) ? saved.active : boardTabs[0];
      return;
    }
  } catch (e) {}
  boardTabs = ["scratch"];
  boardActive = "scratch";
}

function saveBoardTabs() {
  localStorage.setItem(BOARD_TABS_KEY, JSON.stringify({tabs: boardTabs, active: boardActive}));
}

function nextScratchName() {
  let n = 1;
  while (boardTabs.includes(n === 1 ? "scratch" : `scratch${n}`)) n++;
  return n === 1 ? "scratch" : `scratch${n}`;
}

function boardCard() {
  return `<div class="card">
    <h2>board</h2>
    <div class="board-tabs" id="board-tabs"></div>
    <div class="board-head">
      <span class="board-status" id="board-status">connecting…</span>
    </div>
    <textarea id="board-text" class="board-text" spellcheck="false"
      placeholder="shared scratchpad — synced live across every open tab"></textarea>
  </div>`;
}

function renderBoardTabs() {
  const wrap = document.getElementById("board-tabs");
  if (!wrap) return;
  wrap.innerHTML = boardTabs.map(name => `
    <span class="board-tab ${name === boardActive ? "active" : ""}" data-name="${name}">
      <span class="board-tab-label" data-action="switch">${name}</span>
      <span class="board-tab-x" data-action="close" title="close">×</span>
    </span>`).join("") + `<button class="board-tab-add" id="board-tab-add" title="new tab">+</button>`;

  wrap.querySelectorAll(".board-tab").forEach(el => {
    const name = el.getAttribute("data-name");
    el.querySelector('[data-action="switch"]').addEventListener("click", () => switchBoardTab(name));
    el.querySelector('[data-action="switch"]').addEventListener("dblclick", () => renameBoardTab(name));
    el.querySelector('[data-action="close"]').addEventListener("click", (e) => {
      e.stopPropagation();
      closeBoardTab(name);
    });
  });
  const addBtn = document.getElementById("board-tab-add");
  if (addBtn) addBtn.addEventListener("click", addBoardTab);
}

function addBoardTab() {
  const name = nextScratchName();
  boardTabs.push(name);
  boardActive = name;
  saveBoardTabs();
  renderBoardTabs();
  connectBoard();
}

async function closeBoardTab(name) {
  const idx = boardTabs.indexOf(name);
  if (idx === -1) return;
  const wasActive = boardActive === name;
  boardTabs.splice(idx, 1);

  if (boardTabs.length === 0) {
    boardTabs = [nextScratchName()];
  }
  if (wasActive) {
    boardActive = boardTabs[Math.max(0, idx - 1)] || boardTabs[0];
  }
  saveBoardTabs();
  renderBoardTabs();
  if (wasActive) connectBoard();

  try {
    await fetch(`/api/board/${encodeURIComponent(name)}`, {method: "DELETE"});
  } catch (e) {}
}

async function renameBoardTab(oldName) {
  const input = prompt("rename tab", oldName);
  if (!input) return;
  const newName = input.trim();
  if (!newName || newName === oldName) return;
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(newName)) {
    alert("names may only contain letters, digits, . _ -");
    return;
  }
  if (boardTabs.includes(newName)) {
    alert("a tab with that name is already open");
    return;
  }
  const res = await fetch(`/api/board/${encodeURIComponent(oldName)}/rename`, {
    method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify({new_name: newName})
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({detail: "rename failed"}));
    alert(err.detail || "rename failed");
    return;
  }
  const idx = boardTabs.indexOf(oldName);
  boardTabs[idx] = newName;
  if (boardActive === oldName) boardActive = newName;
  saveBoardTabs();
  renderBoardTabs();
  if (boardActive === newName) connectBoard();
}

function switchBoardTab(name) {
  if (name === boardActive) return;
  boardActive = name;
  saveBoardTabs();
  renderBoardTabs();
  connectBoard();
}

function setBoardStatus(text, cls) {
  const el = document.getElementById("board-status");
  if (el) {
    el.textContent = text;
    el.className = "board-status " + (cls || "");
  }
}

function connectBoard() {
  const ta = document.getElementById("board-text");
  if (!ta) return;

  if (boardWs) { try { boardWs.onclose = null; boardWs.close(); } catch (e) {} }
  ta.value = "";
  ta.readOnly = true;
  setBoardStatus("connecting…");

  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const name = boardActive;
  const ws = new WebSocket(`${proto}//${window.location.host}/ws/board/${encodeURIComponent(name)}`);
  boardWs = ws;

  ws.onopen = () => { boardRetry = 0; setBoardStatus("connected", "ok"); ta.readOnly = false; };

  ws.onmessage = (ev) => {
    if (boardActive !== name) return;
    let msg;
    try { msg = JSON.parse(ev.data); } catch (e) { return; }
    if (msg.type !== "text" || msg.text === ta.value) return;
    const start = ta.selectionStart, end = ta.selectionEnd;
    boardApplying = true;
    ta.value = msg.text;
    boardApplying = false;
    try { ta.setSelectionRange(Math.min(start, msg.text.length), Math.min(end, msg.text.length)); } catch (e) {}
  };

  ws.onclose = () => {
    if (boardActive !== name) return;
    ta.readOnly = true;
    setBoardStatus("disconnected — retrying", "err");
    boardRetry = Math.min(boardRetry + 1, 6);
    setTimeout(() => { if (boardActive === name && document.getElementById("board-text")) connectBoard(); }, boardRetry * 1000);
  };

  ws.onerror = () => setBoardStatus("connection error", "err");

  ta.oninput = () => {
    if (boardApplying) return;
    clearTimeout(boardSendTimer);
    boardSendTimer = setTimeout(() => {
      if (boardWs && boardWs.readyState === WebSocket.OPEN) {
        boardWs.send(JSON.stringify({type: "text", text: ta.value}));
        setBoardStatus("synced", "ok");
      }
    }, 250);
  };
}

function shortcutsCard(items) {
  if (!items || !items.length) {
    return `<div class="card"><h2>shortcuts</h2><div class="row"><span class="label">none yet — add them on the <a href="/shortcuts.html">shortcuts page</a></span></div></div>`;
  }
  const tiles = items.map(s =>
    `<a class="shortcut" href="${shortcutUrl(s)}" target="_blank">${iconHtml(s)}<span>${s.name}</span></a>`
  ).join("");
  return `<div class="card"><h2>shortcuts</h2><div class="shortcut-grid">${tiles}</div></div>`;
}

function hostCard(title, data, key) {
  if (!data || !data.ok) {
    const warming = data && data.error === "warming up";
    const body = warming
      ? `<div class="pending">waiting for first poll…</div>`
      : `<div class="err">${data ? data.error : "unavailable"}</div>`;
    return `<div class="card" data-key="${key||''}"><h2>${title}</h2>${body}</div>`;
  }
  return `<div class="card" data-key="${key||''}">
    <h2>${title}</h2>
    <div class="host-row">
      <div>
        <div class="row"><span class="label">cpu</span><span>${data.cpu_pct}%</span></div>
        ${bar(data.cpu_pct)}
      </div>
      <div>
        <div class="row"><span class="label">memory</span><span>${fmtBytes(data.mem_used)} / ${fmtBytes(data.mem_total)}</span></div>
        ${bar(data.mem_pct)}
      </div>
    </div>
    <div class="row"><span class="label">uptime</span><span>${fmtUptime(data.uptime_sec)}</span></div>
    <div class="row"><span class="label">load avg</span><span>${(data.loadavg||[]).join(" / ")}</span></div>
  </div>`;
}

function storageCard(storage) {
  if (!storage) return "";
  const rows = (items) => items.map(i => {
    if (!i.ok) return `<div class="storage-item"><div class="row"><span class="label">${i.label}</span><span class="err">unavailable</span></div></div>`;
    return `<div class="storage-item"><div class="row"><span class="label">${i.label}</span><span>${fmtBytes(i.used)} / ${fmtBytes(i.total)} (${i.pct}%)</span></div>${bar(i.pct)}</div>`;
  }).join("");
  return `<div class="card">
    <h2>storage</h2>
    ${rows(storage.paths)}
    ${storage.devices.length ? `<div class="container-cols" style="margin-top:8px">${rows(storage.devices)}</div>` : ""}
  </div>`;
}

function containersCard(c) {
  if (!c || !c.ok) return `<div class="card"><h2>containers</h2><div class="err">${c ? c.error : "unavailable"}</div></div>`;
  const list = (items, cls) => items.map(i =>
    `<div class="item"><span>${i.name}${i.health === "unhealthy" ? " <span class='pill unhealthy'>unhealthy</span>" : ""}</span><span class="label">${i.status_text || i.state}</span></div>`
  ).join("");
  return `<div class="card">
    <h2>containers</h2>
    <div class="row"><span class="pill running">${c.running.length} running</span><span class="pill stopped">${c.stopped.length} stopped</span></div>
    <div class="details" id="container-toggle">show list</div>
    <div class="container-list container-cols hidden" id="container-list">${list(c.running)}${list(c.stopped)}</div>
  </div>`;
}

function networkCard(n) {
  if (!n || !n.ok) return `<div class="card"><h2>network</h2><div class="err">${n ? n.error : "unavailable"}</div></div>`;
  return `<div class="card"><h2>network</h2><div class="row"><span class="label">public ip</span><span>${n.public_ip}</span></div></div>`;
}

async function renderDashboard() {
  const grid = document.getElementById("grid");
  const [status, storage, shortcuts] = await Promise.all([
    fetch("/api/status").then(r => r.json()),
    fetch("/api/storage").then(r => r.json()),
    fetch("/api/shortcuts").then(r => r.json()),
    loadClientSource(),
  ]);

  let html = "";
  if (status.sections.system) html += systemCard(status.system);
  html += shortcutsCard(shortcuts);
  if (status.sections.board) { loadBoardTabs(); html += boardCard(); }
  liveIntervalSec = (status.poll_intervals_sec || {}).live || 5;
  const labels = status.labels || {};
  if (status.sections.proxmox) html += hostCard(labels.proxmox || "proxmox", status.proxmox, "proxmox");
  if (status.sections.nas) html += hostCard(labels.nas || "NAS OS", status.nas, "nas");
  if (status.sections.storage) html += storageCard(storage);
  if (status.sections.containers) html += containersCard(status.containers);
  if (status.sections.network) html += networkCard(status.network);
  grid.innerHTML = html;
  wireContainerToggle();
  if (status.sections.board) { renderBoardTabs(); connectBoard(); }

  startLivePolling();
}

function wireContainerToggle() {
  const toggle = document.getElementById("container-toggle");
  const list = document.getElementById("container-list");
  if (!toggle || !list) return;
  toggle.addEventListener("click", () => {
    const nowHidden = list.classList.toggle("hidden");
    toggle.textContent = nowHidden ? "show list" : "hide list";
  });
}

async function pollLive() {
  const live = await fetch("/api/live").then(r => r.json());
  if (live.proxmox) {
    const card = document.querySelector(".card h2");
  }
  renderDashboard();
}

function startLivePolling() {
  if (liveTimer) clearInterval(liveTimer);
  const ms = Math.max((liveIntervalSec || 5), 1) * 1000;
  liveTimer = setInterval(() => {
    if (document.visibilityState !== "visible") return;
    fetch("/api/live").then(r => r.json()).then(live => {
      document.querySelectorAll(".card[data-key]").forEach(card => {
        const key = card.getAttribute("data-key");
        if (key === "proxmox" && live.proxmox) updateHostCard(card, live.proxmox);
        if (key === "nas" && live.nas) updateHostCard(card, live.nas);
      });
    }).catch(() => {});
  }, ms);
}

function updateHostCard(card, data) {
  if (!data.ok) return;
  const rows = card.querySelectorAll(".row");
  if (rows.length < 2 || card.querySelectorAll(".bar-fill").length < 2) {
    // card was rendered as a placeholder; swap in the full layout
    const key = card.getAttribute("data-key");
    const title = card.querySelector("h2").textContent;
    card.outerHTML = hostCard(title, data, key);
    return;
  }
  rows[0].querySelector("span:last-child").textContent = data.cpu_pct + "%";
  card.querySelectorAll(".bar-fill")[0].style.width = Math.min(data.cpu_pct, 100) + "%";
  card.querySelectorAll(".bar-fill")[0].className = "bar-fill " + barClass(data.cpu_pct);
  rows[1].querySelector("span:last-child").textContent = fmtBytes(data.mem_used) + " / " + fmtBytes(data.mem_total);
  card.querySelectorAll(".bar-fill")[1].style.width = Math.min(data.mem_pct, 100) + "%";
  card.querySelectorAll(".bar-fill")[1].className = "bar-fill " + barClass(data.mem_pct);
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && document.getElementById("grid")) {
    startLivePolling();
  } else if (liveTimer) {
    clearInterval(liveTimer);
  }
});

async function renderShortcuts() {
  const list = document.getElementById("shortcuts-list");
  const items = await fetch("/api/shortcuts").then(r => r.json());
  const info = await loadClientSource();
  const banner = document.getElementById("source-banner");
  if (banner) {
    banner.textContent = `detected source: ${info.source}` + (info.ip ? ` (${info.ip})` : "") +
      ` — links resolve to ${info.source === "tailscale" ? "tailscale" : "lan"} targets`;
  }
  list.innerHTML = items.map((s, i) => {
    const url = shortcutUrl(s);
    return `<div class="card">
      <div class="shortcut-edit">${iconHtml(s)}<h2 style="margin:0">${s.name}</h2></div>
      <a href="${url}" target="_blank">${url}</a>
      <div class="row"><span class="label">tailscale</span><span>${s.tailscale || "-"}</span></div>
      <div class="row"><span class="label">lan</span><span>${s.lan || "-"}</span></div>
      <div class="row"><span class="label">icon</span><span>${s.icon || "-"}</span></div>
      <div style="margin-top:8px">
        <button onclick="moveShortcut(${i},-1)" ${i === 0 ? "disabled" : ""}>↑</button>
        <button onclick="moveShortcut(${i},1)" ${i === items.length - 1 ? "disabled" : ""}>↓</button>
        <button onclick="deleteShortcut(${i})">delete</button>
      </div>
    </div>`;
  }).join("");
}

async function addShortcut() {
  const name = document.getElementById("sc-name").value;
  const tailscale = document.getElementById("sc-tailscale").value;
  const lan = document.getElementById("sc-lan").value;
  const icon = document.getElementById("sc-icon").value;
  if (!name) return;
  await fetch("/api/shortcuts", {
    method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify({name, tailscale, lan, icon})
  });
  ["sc-name","sc-tailscale","sc-lan","sc-icon"].forEach(id => document.getElementById(id).value = "");
  renderShortcuts();
}

async function deleteShortcut(i) {
  await fetch(`/api/shortcuts/${i}`, {method: "DELETE"});
  renderShortcuts();
}

let currentSettings = null;

async function renderSettings() {
  currentSettings = await fetch("/api/settings").then(r => r.json());

  const themeSelect = document.getElementById("theme-select");
  themeSelect.innerHTML = THEMES.map(t => `<option value="${t}" ${t === currentSettings.theme ? "selected" : ""}>${t}</option>`).join("");

  renderSectionToggles();
  renderStorageRows("paths");
  renderStorageRows("devices");
  renderHiddenContainers();

  document.getElementById("int-containers").value = currentSettings.poll_intervals_sec.containers;
  document.getElementById("int-network").value = currentSettings.poll_intervals_sec.network;
  document.getElementById("int-live").value = currentSettings.poll_intervals_sec.live;

  const lbl = currentSettings.labels || {};
  document.getElementById("label-proxmox").value = lbl.proxmox || "";
  document.getElementById("label-nas").value = lbl.nas || "";

  document.getElementById("px-host").value = currentSettings.proxmox.host || "";
  document.getElementById("px-node").value = currentSettings.proxmox.node || "";
  document.getElementById("px-token-id").value = currentSettings.proxmox.token_id || "";
  document.getElementById("px-token-secret").value = currentSettings.proxmox.token_secret || "";
}

function renderStorageRows(kind) {
  const container = document.getElementById(kind === "paths" ? "storage-paths" : "storage-devices");
  container.innerHTML = currentSettings.storage[kind].map((item, i) => `
    <div class="field-row">
      <input value="${item.label}" onchange="updateStorageField('${kind}',${i},'label',this.value)">
      <input value="${item.path}" onchange="updateStorageField('${kind}',${i},'path',this.value)">
      <button onclick="removeStorageRow('${kind}',${i})">remove</button>
    </div>`).join("");
}

function updateStorageField(kind, i, field, value) {
  currentSettings.storage[kind][i][field] = value;
}

function addStorageRow(kind) {
  currentSettings.storage[kind].push({label: "", path: ""});
  renderStorageRows(kind);
}

function removeStorageRow(kind, i) {
  currentSettings.storage[kind].splice(i, 1);
  renderStorageRows(kind);
}

const SECTION_INFO = {
  system: "host os, kernel, cpu, memory",
  board: "shared live-synced scratchpad",
  proxmox: "proxmox host metrics",
  nas: "nas os metrics",
  storage: "pool and physical disks",
  containers: "docker container list",
  network: "public ip",
};

function renderSectionToggles() {
  const wrap = document.getElementById("section-toggles");
  if (!wrap) return;
  wrap.innerHTML = Object.entries(currentSettings.sections).map(([k, v]) => `
    <div class="setting-line">
      <div>
        <div class="setting-name">${k}</div>
        <div class="setting-desc">${SECTION_INFO[k] || ""}</div>
      </div>
      <button class="switch ${v ? "on" : ""}" role="switch" aria-checked="${v}"
              aria-label="${k}" onclick="toggleSection('${k}')">
        <span class="knob"></span><span class="switch-text">${v ? "shown" : "hidden"}</span>
      </button>
    </div>`).join("");
}

function renderHiddenContainers() {
  const wrap = document.getElementById("hidden-containers");
  if (!wrap) return;
  const hidden = currentSettings.containers.hidden;
  wrap.innerHTML = hidden.length
    ? hidden.map((name, i) => `<div class="setting-line"><span>${name}</span><button onclick="unhideContainer(${i})">show again</button></div>`).join("")
    : `<div class="setting-desc">none hidden</div>`;
}

function toggleSection(key) {
  currentSettings.sections[key] = !currentSettings.sections[key];
  renderSectionToggles();
}

function onThemeChange() {
  currentSettings.theme = document.getElementById("theme-select").value;
  document.documentElement.setAttribute("data-theme", currentSettings.theme);
}

function hideContainer() {
  const name = document.getElementById("hide-container-name").value;
  if (!name) return;
  currentSettings.containers.hidden.push(name);
  document.getElementById("hide-container-name").value = "";
  renderHiddenContainers();
}

function unhideContainer(i) {
  currentSettings.containers.hidden.splice(i, 1);
  renderHiddenContainers();
}

async function saveSettings() {
  currentSettings.poll_intervals_sec.containers = parseInt(document.getElementById("int-containers").value);
  currentSettings.poll_intervals_sec.network = parseInt(document.getElementById("int-network").value);
  currentSettings.poll_intervals_sec.live = parseInt(document.getElementById("int-live").value);
  currentSettings.labels = currentSettings.labels || {};
  currentSettings.labels.proxmox = document.getElementById("label-proxmox").value;
  currentSettings.labels.nas = document.getElementById("label-nas").value;
  currentSettings.proxmox.host = document.getElementById("px-host").value;
  currentSettings.proxmox.node = document.getElementById("px-node").value;
  currentSettings.proxmox.token_id = document.getElementById("px-token-id").value;
  currentSettings.proxmox.token_secret = document.getElementById("px-token-secret").value;

  const res = await fetch("/api/settings", {
    method: "PUT", headers: {"Content-Type": "application/json"},
    body: JSON.stringify(currentSettings)
  });
  const note = document.getElementById("save-note");
  if (note) {
    note.textContent = res.ok ? "saved" : "save failed";
    setTimeout(() => { note.textContent = ""; }, 2500);
  }
  if (res.ok) currentSettings = await res.json();
}

function exportSettings() {
  window.location.href = "/api/settings/export";
}

async function importSettings(event) {
  const file = event.target.files[0];
  if (!file) return;
  const text = await file.text();
  await fetch("/api/settings/import", {method: "POST", body: text});
  renderSettings();
}


async function uploadIcon(event) {
  const file = event.target.files[0];
  if (!file) return;
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/icons", {method: "POST", body: fd});
  if (!res.ok) {
    const err = await res.json().catch(() => ({detail: "upload failed"}));
    alert(err.detail || "upload failed");
    return;
  }
  const data = await res.json();
  document.getElementById("sc-icon").value = data.path;
  event.target.value = "";
  renderIconPicker();
}

async function renderIconPicker() {
  const wrap = document.getElementById("icon-picker");
  if (!wrap) return;
  const icons = await fetch("/api/icons").then(r => r.json()).catch(() => []);
  if (!icons.length) { wrap.innerHTML = ""; return; }
  wrap.innerHTML = icons.map(path =>
    `<img src="${path}" title="${path}" onclick="document.getElementById('sc-icon').value='${path}'"
      style="width:32px;height:32px;border-radius:6px;cursor:pointer;border:1px solid var(--border);object-fit:cover">`
  ).join("");
}


async function moveShortcut(index, delta) {
  const items = await fetch("/api/shortcuts").then(r => r.json());
  const target = index + delta;
  if (target < 0 || target >= items.length) return;
  [items[index], items[target]] = [items[target], items[index]];
  await fetch("/api/shortcuts/reorder", {
    method: "PUT", headers: {"Content-Type": "application/json"},
    body: JSON.stringify(items)
  });
  renderShortcuts();
}
