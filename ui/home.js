/**
 * Wi-Fi — Native Home Panel (<tr-wifi-home>).
 *
 * Pure-white, phone-first Present Home RF instrument surface:
 *   - SVG RF Horizon & SNR dual-rail vector meter (-120 to -30 dBm)
 *   - Airspace Channel Congestion SVG strip + one-tap SSID staging into Auth connect
 *   - 7-Layer Passive Diagnostic Rail (verified vs dashed untested layers)
 *   - Mesh Fleet Constellation bar with explicit macOS profilerStatus surfacing
 *
 * Every figure comes from a real host command via `this.host.run(...)`.
 */

const DASH = "—";
const REFRESH_SECONDS = 30;
const MAX_READING_AGE_MS = 60000;
const CONFIRM_MS = 10000;

function freshReading(reading, now = Date.now()) {
  const observed = Date.parse(reading?.observedAt);
  return Number.isFinite(observed) && observed <= now + 1000 && now - observed <= MAX_READING_AGE_MS;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

const display = (value) => escapeHtml(value == null || value === "" ? DASH : value);

function validDbm(value) {
  return Number.isFinite(value) && value < 0 && value >= -120;
}

function dbmToX(dbm) {
  const clamped = Math.max(-120, Math.min(-30, dbm));
  return Math.round((16 + ((clamped + 120) / 90) * 288) * 10) / 10;
}

function formatSignal(rssiDbm, signalPercent) {
  if (validDbm(rssiDbm)) return `${rssiDbm} dBm`;
  if (Number.isFinite(signalPercent) && signalPercent >= 0 && signalPercent <= 100) return `${signalPercent}%`;
  return DASH;
}

function canStageSsid(ssid, isRemote) {
  return (
    !isRemote &&
    typeof ssid === "string" &&
    ssid.length > 0 &&
    new TextEncoder().encode(ssid).length <= 32 &&
    !/[\x00-\x1f\x7f]/.test(ssid)
  );
}

function renderRfHorizon(r) {
  const hasRssi = validDbm(r?.rssiDbm);
  const hasNoise = validDbm(r?.noiseDbm);
  const hasPercent = !hasRssi && Number.isFinite(r?.signalPercent) && r.signalPercent >= 0 && r.signalPercent <= 100;
  const snrDb = hasRssi && hasNoise && r.rssiDbm > r.noiseDbm ? r.rssiDbm - r.noiseDbm : null;
  const ticks = [-110, -95, -80, -65, -50, -35];
  const tickMarks = ticks
    .map((t) => {
      const x = dbmToX(t);
      return (
        `<line x1="${x}" y1="36" x2="${x}" y2="42" stroke="#cbd5e1" stroke-width="1" />` +
        `<text x="${x}" y="54" text-anchor="middle" fill="#64748b" font-size="8.5" font-family="var(--font-mono, monospace)">${t}</text>`
      );
    })
    .join("");

  let activeGraphics = "";
  let ariaSummary = "RF signal unmeasured on this reading";

  if (hasRssi) {
    const rssiX = dbmToX(r.rssiDbm);
    const noiseX = hasNoise ? dbmToX(Math.min(r.noiseDbm, r.rssiDbm)) : 16;
    const snrWidth = Math.max(2, rssiX - noiseX);
    const tone = r.rssiDbm >= -60 ? "#0f766e" : r.rssiDbm >= -75 ? "#0d9488" : "#b45309";
    ariaSummary = `Signal ${r.rssiDbm} dBm` + (hasNoise ? `, noise ${r.noiseDbm} dBm` : "") + (snrDb !== null ? `, SNR ${snrDb} dB` : "");
    activeGraphics =
      (hasNoise
        ? `<rect x="16" y="22" width="${Math.max(0, noiseX - 16)}" height="10" rx="3" fill="#e2e8f0" />` +
          `<line x1="${noiseX}" y1="18" x2="${noiseX}" y2="36" stroke="#64748b" stroke-width="1.5" stroke-dasharray="2 2" />`
        : "") +
      `<rect x="${noiseX}" y="22" width="${snrWidth}" height="10" rx="3" fill="${tone}" fill-opacity="0.18" stroke="${tone}" stroke-width="1.25" />` +
      `<circle cx="${rssiX}" cy="27" r="4.5" fill="${tone}" />` +
      `<text x="${Math.min(298, Math.max(22, rssiX))}" y="14" text-anchor="middle" fill="#111113" font-size="9.5" font-weight="700" font-family="var(--font-mono, monospace)">${r.rssiDbm} dBm${snrDb !== null ? ` (+${snrDb} dB SNR)` : ""}</text>`;
  } else if (hasPercent) {
    const pctWidth = Math.round((r.signalPercent / 100) * 288);
    ariaSummary = `Signal ${r.signalPercent} percent`;
    activeGraphics =
      `<rect x="16" y="22" width="${pctWidth}" height="10" rx="3" fill="#0f766e" fill-opacity="0.22" stroke="#0f766e" stroke-width="1.25" />` +
      `<text x="160" y="14" text-anchor="middle" fill="#111113" font-size="9.5" font-weight="700" font-family="var(--font-mono, monospace)">${r.signalPercent}% link quality (dBm unavailable)</text>`;
  } else {
    activeGraphics =
      `<line x1="16" y1="27" x2="304" y2="27" stroke="#cbd5e1" stroke-width="1.25" stroke-dasharray="4 3" />` +
      `<text x="160" y="15" text-anchor="middle" fill="#64748b" font-size="9" font-family="var(--font-mono, monospace)">RF dBm unmeasured — link &amp; IP verified</text>`;
  }

  const pills = [
    r?.phyMode ? `PHY ${escapeHtml(r.phyMode)}` : null,
    r?.band ? escapeHtml(r.band) : null,
    r?.channel ? `CH ${escapeHtml(r.channel)}` : null,
    r?.width ? escapeHtml(r.width) : null,
    Number.isFinite(r?.transmitRateMbps) && r.transmitRateMbps > 0 ? `${escapeHtml(r.transmitRateMbps)} Mbps` : null,
    snrDb !== null ? `SNR ${snrDb} dB` : null,
  ].filter(Boolean);

  return (
    `<div class="rf-instrument" data-rf-measured="${hasRssi || hasPercent ? "true" : "false"}">` +
    `<div class="rf-head"><span class="rf-label">RF Horizon &amp; Noise Floor</span>` +
    (pills.length ? `<div class="rf-pills">${pills.map((p) => `<span class="rf-pill">${p}</span>`).join("")}</div>` : "") +
    `</div>` +
    `<svg class="rf-svg" viewBox="0 0 320 60" role="img" aria-label="${escapeHtml(ariaSummary)}">` +
    `<rect x="16" y="22" width="288" height="10" rx="3" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1" />` +
    activeGraphics +
    tickMarks +
    `</svg>` +
    `</div>`
  );
}

function renderAirspaceStrip(networks) {
  const byChannel = new Map();
  for (const n of Array.isArray(networks) ? networks : []) {
    if (!Number.isFinite(n?.channel)) continue;
    const ch = n.channel;
    const cur = byChannel.get(ch) || { channel: ch, count: 0, band: n.band || "", bestRssi: null };
    cur.count += 1;
    if (validDbm(n.rssiDbm) && (cur.bestRssi === null || n.rssiDbm > cur.bestRssi)) {
      cur.bestRssi = n.rssiDbm;
    }
    byChannel.set(ch, cur);
  }
  const bins = [...byChannel.values()].sort((a, b) => a.channel - b.channel).slice(0, 12);
  if (!bins.length) return "";
  const maxCount = Math.max(1, ...bins.map((b) => b.count));
  const slotW = Math.floor(288 / bins.length);
  const barW = Math.max(10, Math.min(26, slotW - 6));
  const bars = bins
    .map((b, idx) => {
      const x = 16 + idx * slotW + Math.floor((slotW - barW) / 2);
      const h = Math.max(8, Math.round((b.count / maxCount) * 32));
      const y = 44 - h;
      const fill = b.count >= 3 ? "#b45309" : b.count === 2 ? "#0d9488" : "#0f766e";
      return (
        `<rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="2" fill="${fill}" fill-opacity="0.85" />` +
        `<text x="${x + barW / 2}" y="${y - 3}" text-anchor="middle" fill="#111113" font-size="8" font-family="var(--font-mono, monospace)">${b.count}</text>` +
        `<text x="${x + barW / 2}" y="56" text-anchor="middle" fill="#64748b" font-size="8" font-family="var(--font-mono, monospace)">${b.channel}</text>`
      );
    })
    .join("");
  return (
    `<div class="airspace-strip">` +
    `<div class="rf-head"><span class="rf-label">Airspace Channel Density (APs per channel)</span></div>` +
    `<svg class="rf-svg" viewBox="0 0 320 62" role="img" aria-label="Observed access points per wireless channel">` +
    `<line x1="16" y1="44" x2="304" y2="44" stroke="#e2e8f0" stroke-width="1" />` +
    bars +
    `</svg>` +
    `</div>`
  );
}

function renderDiagnosticRail(layers) {
  const order = [
    ["radio", "Radio"],
    ["association", "Assoc"],
    ["ip", "IPv4"],
    ["gateway", "Gateway"],
    ["dns", "DNS"],
    ["internet", "Internet"],
    ["mesh", "Mesh"],
  ];
  return (
    `<div class="diag-rail" role="list" aria-label="Passive connectivity layers">` +
    order
      .map(([key, label]) => {
        const state = layers?.[key]?.state || "unknown";
        const tone =
          state === "observed" || state === "ok"
            ? "ok"
            : state === "blocked"
              ? "danger"
              : state === "untested"
                ? "untested"
                : "warn";
        return (
          `<div class="diag-node" role="listitem" data-tone="${tone}">` +
          `<span class="diag-dot" aria-hidden="true"></span>` +
          `<span class="diag-name">${escapeHtml(label)}</span>` +
          `<span class="diag-state">${escapeHtml(state)}</span>` +
          `</div>`
        );
      })
      .join("") +
    `</div>`
  );
}

function renderFleetConstellation(data) {
  const nodes = Array.isArray(data?.nodes) ? data.nodes : [];
  if (!nodes.length) return "";
  const total = Math.max(1, nodes.length);
  const assoc = nodes.filter((n) => n.state === "ok" && n.status?.connected === true).length;
  const unassoc = nodes.filter((n) => n.state === "ok" && n.status?.connected !== true).length;
  const na = nodes.filter((n) => n.state === "not-applicable").length;
  const unresolved = Math.max(0, nodes.length - assoc - unassoc - na);
  const seg = (count, cls, label) =>
    count > 0
      ? `<span class="fleet-seg ${cls}" style="flex:${count} 1 0%" title="${escapeHtml(`${label}: ${count}/${total}`)}"></span>`
      : "";
  return (
    `<div class="fleet-constellation">` +
    `<div class="fleet-bar" role="img" aria-label="Fleet radio proportions">` +
    seg(assoc, "seg-ok", "Associated") +
    seg(unassoc, "seg-warn", "Unassociated") +
    seg(unresolved, "seg-muted", "Unresolved") +
    seg(na, "seg-na", "Not applicable") +
    `</div>` +
    `<div class="rf-pills">` +
    `<span class="rf-pill">Associated ${assoc}</span>` +
    `<span class="rf-pill">Unresolved ${unresolved}</span>` +
    `<span class="rf-pill">N/A ${na}</span>` +
    `</div>` +
    `</div>`
  );
}

function table(headers, rows) {
  if (!rows.length) return '<p class="empty">No entries reported.</p>';
  return (
    '<div class="table-wrap"><table><thead><tr>' +
    headers.map((h) => '<th scope="col">' + display(h) + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (row) =>
          "<tr>" +
          row
            .map((cell) =>
              cell && typeof cell === "object" && typeof cell.html === "string"
                ? "<td>" + cell.html + "</td>"
                : "<td>" + display(cell) + "</td>"
            )
            .join("") +
          "</tr>"
      )
      .join("") +
    "</tbody></table></div>"
  );
}

function stageButtonCell(ssid, isRemote) {
  if (!canStageSsid(ssid, isRemote)) return DASH;
  return {
    html: `<button type="button" class="stage-btn" data-stage-ssid="${escapeHtml(ssid)}">Stage</button>`,
  };
}

function renderDetail(command, data, options = {}) {
  const isRemote = Boolean(options.isRemote);
  if (command === "scan" && Array.isArray(data.networks)) {
    const strip = renderAirspaceStrip(data.networks);
    if (Array.isArray(data.grouped) && data.grouped.length > 0) {
      const headers = isRemote
        ? ["Network", "Bands / Channels", "Signal", "APs", "Security"]
        : ["Network", "Bands / Channels", "Signal", "APs", "Security", "Connect"];
      return (
        `<p class="detail-lead">Nearby networks · ${display(data.grouped.length)} unique (${display(data.networks.length)} AP observations)</p>` +
        strip +
        table(
          headers,
          data.grouped.map((g) => {
            const base = [
              g.ssid || (g.redacted ? "Redacted" : "Unknown"),
              [
                Array.isArray(g.bands) && g.bands.length ? g.bands.join("/") : null,
                Array.isArray(g.channels) && g.channels.length ? "ch " + g.channels.join(", ") : null,
              ]
                .filter(Boolean)
                .join(" · ") || DASH,
              formatSignal(g.bestRssiDbm, g.bestSignalPercent),
              g.apCount ?? 1,
              g.security,
            ];
            if (!isRemote) base.push(stageButtonCell(g.ssid, isRemote));
            return base;
          })
        )
      );
    }
    const headers = isRemote
      ? ["Network", "Channel", "Signal", "Security"]
      : ["Network", "Channel", "Signal", "Security", "Connect"];
    return (
      `<p class="detail-lead">Nearby networks · ${display(data.networks.length)} observed</p>` +
      strip +
      table(
        headers,
        data.networks.map((n) => {
          const base = [
            n.ssid || (n.redacted ? "Redacted" : "Unknown"),
            n.channel,
            formatSignal(n.rssiDbm, n.signalPercent),
            n.security,
          ];
          if (!isRemote) base.push(stageButtonCell(n.ssid, isRemote));
          return base;
        })
      )
    );
  }
  if (command === "preferred" && Array.isArray(data.preferred)) {
    const headers = isRemote ? ["Profile name"] : ["Profile name", "Connect"];
    return (
      `<p class="detail-lead">Saved profiles · ${display(data.preferred.length)}</p>` +
      table(
        headers,
        data.preferred.map((n) => {
          const name = typeof n === "string" ? n : n?.name;
          return isRemote ? [name] : [name, stageButtonCell(name, isRemote)];
        })
      )
    );
  }
  if (command === "fleet" && Array.isArray(data.nodes)) {
    return (
      `<p class="detail-lead">Coverage: ${display(data.coverage)} · ${display(data.okCount)} of ${display(data.eligibleCount ?? data.total)} observed; ${display(data.notApplicableCount ?? 0)} not applicable. Missing observations do not establish an outage.</p>` +
      renderFleetConstellation(data) +
      table(
        ["Node", "Observation", "Link", "RF / Profiler", "Reason"],
        data.nodes.map((n) => {
          const s = n.status;
          const rfParts = [];
          if (s) {
            const sig = formatSignal(s.rssiDbm, s.signalPercent);
            if (sig !== DASH) rfParts.push(sig);
            if (s.channel) rfParts.push(`ch ${s.channel}`);
            if (s.profilerStatus && !["ok", "skipped"].includes(s.profilerStatus)) {
              rfParts.push(`profiler:${s.profilerStatus}`);
            }
          }
          return [
            n.node,
            n.state,
            s?.connected === true
              ? "Associated"
              : s?.connected === false
                ? "Not associated"
                : "Unknown",
            rfParts.join(" · ") || DASH,
            n.code || n.reason,
          ];
        })
      )
    );
  }
  if (command === "diagnose" && data.layers && typeof data.layers === "object") {
    return (
      '<p class="detail-lead">Passive evidence — not an active reachability test.</p>' +
      renderDiagnosticRail(data.layers) +
      table(
        ["Layer", "State", "Evidence"],
        Object.entries(data.layers).map(([k, v]) => [k, v?.state, v?.reason])
      ) +
      table(
        ["Signal (dBm)", "Noise (dBm)", "SNR (dB)", "PHY rate (Mbps)"],
        [[data.rf?.rssiDbm, data.rf?.noiseDbm, data.rf?.snrDb, data.rf?.phyRateMbps]]
      )
    );
  }
  if (command === "recovery" && data.checkpoint && typeof data.remoteDisruptiveAllowed === "boolean") {
    return (
      `<p class="detail-lead">Independent recovery: ${display(data.independentRecovery)}</p><p class="note">${display(data.reason)}</p>` +
      table(
        ["Checkpoint", "Permission", "Scope"],
        [[data.checkpoint.state, data.checkpoint.permission, data.checkpoint.scope]]
      )
    );
  }
  if (command === "health" && data.schema === "wifi.health.v1") {
    return (
      `<p class="detail-lead">Passive link: ${display(data.state)} · signal: ${display(data.signal)} · freshness: ${display(data.freshness)}</p>` +
      '<p class="note">Internet and Mesh reachability are untested.</p>'
    );
  }
  if (command === "evidence-status" && data.scope === "read-only-policy") {
    return (
      `<p class="detail-lead">Signing policy: ${display(data.policy)} · writer: ${display(data.writer)}</p>` +
      '<p class="note">Key access and event persistence are not verified by this check.</p>'
    );
  }
  if (command === "helper-status" && ["verified", "missing", "unverified", "not-required"].includes(data.readiness)) {
    return (
      `<p class="detail-lead">Native helper: ${display(data.readiness)}</p>` +
      '<p class="note">Association is not verified. Prepare the native helper here if needed.</p>'
    );
  }
  if (command === "observe" && typeof data.eventId === "string" && data.eventId && Number.isFinite(Date.parse(data.committedAt))) {
    return (
      '<p class="detail-lead">Signed observation committed.</p>' +
      `<dl class="facts"><div class="fact"><dt>Event</dt><dd>${display(data.eventId)}</dd></div><div class="fact"><dt>Committed</dt><dd>${display(data.committedAt)}</dd></div></dl>`
    );
  }
  throw new Error("Unexpected response for " + command);
}

function asObject(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  return null;
}

class WifiHome extends HTMLElement {
  set host(v){ this._host=v; const t=v?.surface?.theme?.(); if(t) this.setAttribute("data-theme", t==="dark"?"dark":"light"); v?.surface?.onThemeChange?.(n=>this.setAttribute("data-theme", n==="dark"?"dark":"light")); }
  get host(){ return this._host; }
  constructor() {
    super();
    this._host = null;
    this._unsubTheme = null;
    this.host = null;
    this.reading = null;
    this.lastError = null;
    this.lastAttempt = null;
    this.busy = false;
    this.confirmPowerOff = null;
    this.timer = null;
    this.connected = false;
    this.activeDetail = null;
    this.target = { node: "", interface: "" };
  }

  connectedCallback() {
    if (!this.hasAttribute("data-theme")) { const t = this._host?.surface?.theme?.(); this.setAttribute("data-theme", t === "dark" ? "dark" : "light"); }
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this.style.overscrollBehavior = "contain";
    if (this.connected) return;
    this.connected = true;
    this.render();
    this.timer = setInterval(() => void this.readStatus(), REFRESH_SECONDS * 1000);
    void this.readStatus();
  }

  disconnectedCallback() {
    try { this._unsubTheme?.(); } catch {}
    this._unsubTheme = null;
    this.connected = false;
    this.clearJoin();
    this.confirmPowerOff = null;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  stageNetwork(ssid) {
    if (this.busy || this.target.node || !canStageSsid(ssid, false)) return;
    const root = this.shadowRoot;
    if (!root) return;
    const ssidInput = root.querySelector("#join-ssid");
    const confirmBox = root.querySelector("#join-confirm");
    const result = root.querySelector("#join-result");
    if (ssidInput) ssidInput.value = ssid;
    if (confirmBox) confirmBox.checked = false;
    if (result) {
      result.textContent = `Staged "${ssid}" — select your Present Auth credential key (or open mode) and approve to connect.`;
    }
    this.paintJoin();
    const keyInput = root.querySelector("#join-key");
    if (keyInput && !keyInput.hidden && !keyInput.disabled) {
      keyInput.focus();
    }
  }

  async runCommand(subcommand, args = [], options) {
    if (!this.host || typeof this.host.run !== "function") {
      throw new Error("The host did not provide a command runner.");
    }
    const scopedReads = ["status", "scan", "preferred", "diagnose", "recovery", "health"];
    const scoped = [...args];
    if (this.target.node && !scopedReads.includes(subcommand) && subcommand !== "fleet") {
      throw new Error("This action is available only on the local host.");
    }
    if (scopedReads.includes(subcommand)) {
      if (this.target.node) scoped.push("--node", this.target.node);
      if (this.target.interface) scoped.push("--interface", this.target.interface);
    } else if (subcommand === "observe" && this.target.interface) {
      scoped.push("--interface", this.target.interface);
    }
    const raw = options
      ? await this.host.run(subcommand, [...scoped, "--json"], options)
      : await this.host.run(subcommand, [...scoped, "--json"]);
    const parsed = asObject(raw);
    if (!parsed || parsed.ok !== true) {
      throw new Error(parsed?.error?.message || `Command "${subcommand}" failed.`);
    }
    return parsed;
  }

  async applyTarget() {
    if (this.busy) return;
    const node = this.shadowRoot.querySelector("#target-node").value.trim();
    const iface = this.shadowRoot.querySelector("#target-interface").value.trim();
    const error = this.shadowRoot.querySelector("#target-error");
    if (
      (node && !/^[a-zA-Z0-9][a-zA-Z0-9._ '’-]{0,63}$/.test(node)) ||
      (iface && !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,31}$/.test(iface))
    ) {
      error.textContent = "Invalid node or interface identifier.";
      return;
    }
    error.textContent = "";
    this.target = { node, interface: iface };
    this.clearJoin();
    this.shadowRoot.querySelector("#join-networks").replaceChildren();
    this.reading = null;
    this.lastError = null;
    this.confirmPowerOff = null;
    this.activeDetail = null;
    this.shadowRoot.querySelector("#detail-output").textContent = "";
    await this.readStatus();
  }

  async readStatus() {
    if (this.busy) return;
    this.busy = true;
    this.lastAttempt = new Date();
    this.confirmPowerOff = null;
    this.paint();
    try {
      const next = await this.runCommand("status");
      if (
        !freshReading(next) ||
        typeof next.interface !== "string" ||
        !next.interface ||
        (this.target.interface && next.interface !== this.target.interface) ||
        !["darwin", "linux"].includes(next.platform) ||
        !["on", "off", "unknown"].includes(next.power) ||
        ![true, false, null].includes(next.connected)
      ) {
        throw new Error("Invalid or stale Wi-Fi status.");
      }
      if (this.reading && (next.interface !== this.reading.interface || next.platform !== this.reading.platform)) {
        this.clearJoin();
      }
      this.reading = next;
      this.lastError = null;
    } catch (err) {
      this.lastError = err?.message || String(err);
    } finally {
      this.busy = false;
      this.paint();
    }
  }

  async togglePower() {
    if (
      this.target.node ||
      !freshReading(this.reading) ||
      this.busy ||
      this.lastError ||
      !["on", "off"].includes(this.reading.power)
    ) {
      this.confirmPowerOff = null;
      this.paint();
      return;
    }
    const nextState = this.reading.power === "on" ? "off" : "on";
    const identity = this.reading.platform + ":" + this.reading.interface + ":" + this.reading.observedAt;
    const confirmed = this.confirmPowerOff?.identity === identity && this.confirmPowerOff.until >= Date.now();
    if (nextState === "off" && !confirmed) {
      this.confirmPowerOff = { identity, until: Date.now() + CONFIRM_MS };
      this.paint();
      return;
    }
    this.confirmPowerOff = null;
    const output = this.shadowRoot.querySelector("#detail-output");
    if (output) output.textContent = `Setting Wi-Fi radio ${nextState}…`;
    this.busy = true;
    this.paint();
    try {
      const args = ["--state", nextState];
      if (this.reading.platform === "darwin") args.push("--interface", this.reading.interface);
      const result = await this.runCommand("power", args);
      if (result.verification !== "radio-readback" || result.power !== nextState) {
        throw new Error("Requested radio state was not verified.");
      }
      if (output) output.textContent = `Verified radio power: ${nextState}.`;
    } catch (err) {
      if (output) output.textContent = `Power change failed: ${err?.message || String(err)}`;
    } finally {
      this.busy = false;
      await this.readStatus();
    }
  }

  async runDetail(command, label) {
    const output = this.shadowRoot.querySelector("#detail-output");
    if (this.busy) return;
    this.busy = true;
    this.activeDetail = command;
    this.confirmPowerOff = null;
    this.paint();
    if (output) output.textContent = `${label}…`;
    try {
      const data = await this.runCommand(command);
      if (output) output.innerHTML = renderDetail(command, data, { isRemote: Boolean(this.target.node) });
      if (command === "scan") this.populateNetworks(data.networks);
    } catch (err) {
      if (output) output.textContent = `${label} failed: ${err?.message || String(err)}`;
    } finally {
      this.busy = false;
      this.paint();
    }
  }

  clearJoin() {
    const root = this.shadowRoot;
    if (!root) return;
    for (const id of ["#join-ssid", "#join-key"]) {
      const field = root.querySelector(id);
      if (field) field.value = "";
    }
    const confirm = root.querySelector("#join-confirm");
    if (confirm) confirm.checked = false;
    const result = root.querySelector("#join-result");
    if (result) result.textContent = "";
  }

  populateNetworks(networks) {
    const list = this.shadowRoot.querySelector("#join-networks");
    list.replaceChildren();
    if (this.target.node || !Array.isArray(networks)) return;
    for (const name of new Set(
      networks
        .map((n) => n?.ssid)
        .filter((n) => typeof n === "string" && n && !/[\x00-\x1f\x7f]/.test(n))
    )) {
      const option = document.createElement("option");
      option.value = name;
      list.append(option);
    }
  }

  paintJoin() {
    const root = this.shadowRoot;
    const blocked =
      this.busy ||
      Boolean(this.target.node) ||
      !this.reading ||
      !freshReading(this.reading) ||
      Boolean(this.lastError);
    const mode = root.querySelector("#join-mode").value;
    root.querySelector("#join-key-label").hidden = mode !== "auth";
    for (const control of root.querySelectorAll("#join-form input, #join-form select, #join-submit")) {
      control.disabled = blocked;
    }
    root.querySelector("#join-submit").disabled =
      blocked || this.reading?.power !== "on" || !root.querySelector("#join-confirm").checked;
    root.querySelector("#btn-prepare").disabled = blocked || this.reading?.platform !== "darwin";
  }

  async prepareHelper() {
    if (
      this.target.node ||
      this.busy ||
      this.reading?.platform !== "darwin" ||
      !freshReading(this.reading) ||
      this.lastError
    ) {
      return;
    }
    const output = this.shadowRoot.querySelector("#join-result");
    this.busy = true;
    this.paint();
    try {
      const result = await this.runCommand("helper-build");
      if (result.readiness !== "verified") throw new Error();
      output.textContent = "Native Wi-Fi helper ready.";
    } catch {
      output.textContent = "Could not prepare the native helper on this host. Check its build tools and permissions.";
    } finally {
      this.busy = false;
      this.paint();
    }
  }

  async joinNetwork() {
    const root = this.shadowRoot;
    const output = root.querySelector("#join-result");
    if (
      this.target.node ||
      this.busy ||
      !freshReading(this.reading) ||
      this.lastError ||
      this.reading?.power !== "on" ||
      !root.querySelector("#join-confirm").checked
    ) {
      return;
    }
    const ssid = root.querySelector("#join-ssid").value;
    const mode = root.querySelector("#join-mode").value;
    const key = root.querySelector("#join-key").value.trim();
    root.querySelector("#join-confirm").checked = false;
    if (
      !ssid ||
      new TextEncoder().encode(ssid).length > 32 ||
      /[\x00-\x1f\x7f]/.test(ssid) ||
      !["auth", "open"].includes(mode) ||
      (mode === "auth" && !/^[A-Z0-9][A-Z0-9_]{1,63}$/.test(key))
    ) {
      output.textContent = "Enter a valid network name and Auth credential key.";
      this.paint();
      return;
    }
    const iface = this.reading.interface;
    const args = ["--ssid", ssid, "--interface", iface];
    if (mode === "auth") args.push("--secret-key", key);
    this.busy = true;
    this.confirmPowerOff = null;
    this.paint();
    output.textContent = "Connecting on the local execution host…";
    try {
      if (this.reading.platform === "darwin") {
        const helper = await this.runCommand("helper-status");
        if (helper.readiness === "missing") {
          output.textContent = "Preparing the native Wi-Fi helper…";
          const built = await this.runCommand("helper-build");
          if (built.readiness !== "verified") throw new Error("Helper not verified");
        } else if (helper.readiness !== "verified") {
          throw new Error("Helper requires explicit repair");
        }
        const current = await this.runCommand("status");
        if (
          !this.connected ||
          this.target.node ||
          !freshReading(current) ||
          current.platform !== "darwin" ||
          current.interface !== iface ||
          current.power !== "on"
        ) {
          throw new Error("Local Wi-Fi target changed");
        }
      }
      if (!this.connected || this.target.node) throw new Error("Local scope changed");
      output.textContent = "Connecting on the local execution host…";
      const result = await this.runCommand("connect", args);
      if (
        !["native-association", "active-profile"].includes(result.verification) ||
        result.ssid !== ssid ||
        result.interface !== iface
      ) {
        throw new Error("Unverified connection receipt");
      }
      output.textContent = "Connection accepted; refreshing link status.";
    } catch {
      output.textContent =
        "Connection could not be verified. Check the network, Auth credential key, and native helper. If disconnected, use the device’s Wi-Fi menu.";
      return;
    } finally {
      this.busy = false;
      await this.readStatus();
      this.paint();
    }
    if (
      !this.lastError &&
      freshReading(this.reading) &&
      this.reading.interface === iface &&
      this.reading.connected === true &&
      this.reading.ssid === ssid
    ) {
      output.textContent = "Connected to " + ssid + ". Fresh link status verified.";
    } else if (
      !this.lastError &&
      freshReading(this.reading) &&
      this.reading.interface === iface &&
      this.reading.connected === true &&
      this.reading.ssidRedacted
    ) {
      output.textContent = "Connection accepted. Link is associated; macOS redacts the network name.";
    } else {
      output.textContent =
        "Connection accepted, but fresh link identity is not yet confirmed. Refresh after the device reconnects.";
    }
  }

  paint() {
    const stateEl = this.shadowRoot?.querySelector("#state");
    const errEl = this.shadowRoot?.querySelector("#error");
    const bodyEl = this.shadowRoot?.querySelector("#body");
    const powerBtn = this.shadowRoot?.querySelector("#toggle-power");
    if (!stateEl || !errEl || !bodyEl) return;

    if (this.lastError) {
      errEl.hidden = false;
      const attempt = this.lastAttempt ? this.lastAttempt.toLocaleTimeString() : DASH;
      errEl.textContent = `${this.lastError} (attempted ${attempt})`;
    } else {
      errEl.hidden = true;
      errEl.textContent = "";
    }

    const r = this.reading;
    const stale = !!r && (Boolean(this.lastError) || !freshReading(r));
    if (this.confirmPowerOff && this.confirmPowerOff.until < Date.now()) this.confirmPowerOff = null;
    for (const button of this.shadowRoot.querySelectorAll("button:not(#toggle-power)")) {
      button.disabled = this.busy;
      if (button.dataset.cmd) {
        button.dataset.active = String(this.activeDetail === button.dataset.cmd);
      }
    }
    for (const stageBtn of this.shadowRoot.querySelectorAll(".stage-btn")) {
      stageBtn.disabled = this.busy || Boolean(this.target.node);
    }
    for (const id of ["#btn-observe", "#btn-helper", "#btn-evidence"]) {
      this.shadowRoot.querySelector(id).disabled = this.busy || Boolean(this.target.node);
    }
    for (const input of this.shadowRoot.querySelectorAll(".target-fields input")) {
      input.disabled = this.busy;
    }
    this.shadowRoot.querySelector("#active-target").textContent =
      "Inspecting: " +
      (this.target.node || "Local host") +
      (this.target.interface ? " · " + this.target.interface : " · Automatic interface");
    this.paintJoin();
    if (!r) {
      stateEl.dataset.state = this.lastError ? "error" : "idle";
      stateEl.textContent = this.lastError ? "Error" : "Not read";
      bodyEl.innerHTML = '<p class="empty">Waiting for a live Wi-Fi reading from this host.</p>';
      if (powerBtn) powerBtn.disabled = true;
      return;
    }

    const badgeText =
      r.power === "off"
        ? "Radio Off"
        : r.connected
          ? "Connected"
          : r.connected === false
            ? "Disconnected"
            : "Link Unknown";
    stateEl.dataset.state = r.power === "off" ? "warn" : r.connected ? "ok" : "warn";
    stateEl.textContent = stale ? "Stale · " + badgeText : badgeText;
    if (stale) stateEl.dataset.state = "warn";

    if (powerBtn) {
      powerBtn.disabled =
        Boolean(this.target.node) || this.busy || stale || !["on", "off"].includes(r.power);
      const scope = r.platform === "linux" ? "All Wi-Fi Radios" : "Radio";
      powerBtn.textContent =
        r.power === "on"
          ? this.confirmPowerOff
            ? `Confirm: turn off ${scope}`
            : `Turn Off ${scope}`
          : `Turn On ${scope}`;
    }

    const ssidDisplay = r.ssid
      ? escapeHtml(r.ssid)
      : r.ssidRedacted
        ? "Redacted (macOS privacy)"
        : DASH;
    const channelDisplay = r.channel
      ? `${escapeHtml(r.channel)}${r.band ? ` · ${escapeHtml(r.band)}` : ""}${r.width ? ` · ${escapeHtml(r.width)}` : ""}`
      : DASH;
    const signalDisplay = formatSignal(r.rssiDbm, r.signalPercent);
    const noiseDisplay = validDbm(r.noiseDbm) ? `${r.noiseDbm} dBm` : DASH;
    const phyDisplay = Number.isFinite(r.transmitRateMbps) && r.transmitRateMbps > 0 ? `${r.transmitRateMbps} Mbps` : DASH;

    bodyEl.innerHTML = `
      ${renderRfHorizon(r)}
      <dl class="facts">
        <div class="fact"><dt>Interface</dt><dd>${escapeHtml(r.interface || DASH)} (${escapeHtml(r.platform || DASH)})</dd></div>
        <div class="fact"><dt>Radio Power</dt><dd>${escapeHtml(r.power || DASH)}</dd></div>
        <div class="fact"><dt>SSID</dt><dd>${ssidDisplay}</dd></div>
        <div class="fact"><dt>Security</dt><dd>${escapeHtml(r.security || DASH)}</dd></div>
        <div class="fact"><dt>Signal</dt><dd>${escapeHtml(signalDisplay)}</dd></div>
        <div class="fact"><dt>Noise / PHY</dt><dd>${escapeHtml(noiseDisplay)} · ${escapeHtml(phyDisplay)}</dd></div>
        <div class="fact"><dt>IPv4</dt><dd>${escapeHtml(r.ipv4 || DASH)}</dd></div>
        <div class="fact"><dt>Gateway</dt><dd>${escapeHtml(r.router || DASH)}</dd></div>
        <div class="fact"><dt>Channel</dt><dd>${channelDisplay}</dd></div>
        <div class="fact"><dt>Observed</dt><dd>${r.observedAt ? escapeHtml(new Date(r.observedAt).toLocaleTimeString()) : DASH}</dd></div>
      </dl>
      ${r.privacyNote ? `<p class="note">${escapeHtml(r.privacyNote)}</p>` : ""}
      ${r.profilerNote ? `<p class="note">${escapeHtml(r.profilerNote)}</p>` : ""}
    `;
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { overscroll-behavior: contain; --ph-ref: var(--ph-bg, inherit);
          display: block;
          width: 100%;
          --w-primary: var(--color-primary, #0f766e);
          --w-accent: var(--color-accent, #14b8a6);
          --w-ok: var(--color-ok, #047857);
          --w-warn: var(--color-warn, #b45309);
          --w-danger: var(--color-danger, #b91c1c);
          --w-text: var(--color-text, #111113);
          --w-muted: var(--color-muted, #475569);
          --w-line: var(--color-line, #e2e8f0);
          --w-surface: var(--color-surface, #ffffff);
          --w-radius: var(--radius, 8px);
          --w-motion: var(--motion, 150ms ease-out);
          font-family: var(--font-body, 'IBM Plex Sans', system-ui, -apple-system, sans-serif);
          color: var(--w-text);
          background: var(--w-surface);
        }
        * { box-sizing: border-box; }
        .stack { display: grid; gap: 12px; min-width: 0; }
        .card { background: var(--w-surface); border: 1px solid var(--w-line); border-radius: var(--w-radius); padding: 14px; min-width: 0; }
        .top { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
        .ident { display: flex; align-items: center; gap: 10px; }
        h2 { margin: 0; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--w-text); }
        h3 { margin: 0 0 8px; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--w-muted); }
        #state { font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--w-line); color: var(--w-muted); }
        #state[data-state="ok"] { color: var(--w-ok); border-color: var(--w-ok); }
        #state[data-state="warn"] { color: var(--w-warn); border-color: var(--w-warn); }
        #state[data-state="error"] { color: var(--w-danger); border-color: var(--w-danger); }
        .rf-instrument, .airspace-strip, .fleet-constellation {
          border: 1px solid var(--w-line);
          border-radius: var(--w-radius);
          padding: 10px 10px 6px;
          margin-bottom: 12px;
          background: var(--w-surface);
        }
        .rf-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 4px; }
        .rf-label { font-size: 10px; font-weight: 700; letter-spacing: 0.07em; text-transform: uppercase; color: var(--w-muted); }
        .rf-pills { display: flex; gap: 5px; flex-wrap: wrap; }
        .rf-pill { font-family: var(--font-mono, monospace); font-size: 10px; padding: 2px 7px; border-radius: 999px; border: 1px solid var(--w-line); color: var(--w-text); }
        .rf-svg { display: block; width: 100%; max-width: 100%; height: auto; }
        .diag-rail { display: grid; grid-template-columns: repeat(auto-fit, minmax(72px, 1fr)); gap: 6px; margin: 8px 0 10px; }
        .diag-node { display: grid; gap: 2px; padding: 7px 8px; border: 1px solid var(--w-line); border-radius: 6px; font-size: 10px; }
        .diag-node[data-tone="ok"] { border-color: var(--w-ok); }
        .diag-node[data-tone="danger"] { border-color: var(--w-danger); }
        .diag-node[data-tone="warn"] { border-color: var(--w-warn); }
        .diag-node[data-tone="untested"] { border-style: dashed; color: var(--w-muted); }
        .diag-dot { width: 7px; height: 7px; border-radius: 999px; background: var(--w-muted); }
        .diag-node[data-tone="ok"] .diag-dot { background: var(--w-ok); }
        .diag-node[data-tone="danger"] .diag-dot { background: var(--w-danger); }
        .diag-node[data-tone="warn"] .diag-dot { background: var(--w-warn); }
        .diag-name { font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
        .diag-state { font-family: var(--font-mono, monospace); font-size: 10px; color: var(--w-muted); }
        .fleet-bar { display: flex; width: 100%; height: 10px; border-radius: 999px; overflow: hidden; border: 1px solid var(--w-line); margin: 4px 0 8px; }
        .fleet-seg { display: block; height: 100%; }
        .seg-ok { background: var(--w-primary); }
        .seg-warn { background: var(--w-warn); }
        .seg-muted { background: #94a3b8; }
        .seg-na { background: #e2e8f0; }
        .actions { display: flex; gap: 8px; flex-wrap: wrap; }
        .action-group { margin-bottom: 10px; }
        .target-fields { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; margin-bottom: 10px; }
        .target-fields label { display: grid; gap: 4px; flex: 1 1 150px; min-width: 0; font-size: 12px; color: var(--w-text); }
        .target-fields input, .target-fields select { min-width: 0; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--w-line); border-radius: var(--w-radius); background: var(--w-surface); color: inherit; font: inherit; }
        .target-fields [hidden] { display: none; }
        .target-fields input[type="checkbox"] { width: auto; min-height: auto; }
        .target-fields input:focus-visible, .target-fields select:focus-visible { outline: 2px solid var(--w-primary); outline-offset: 1px; }
        button { min-height: 44px; padding: 8px 14px; font: inherit; font-size: 12px; font-weight: 600; border-radius: var(--w-radius); border: 1px solid var(--w-line); background: var(--w-surface); color: var(--w-text); cursor: pointer; transition: border-color var(--w-motion), color var(--w-motion); }
        button:hover { border-color: var(--w-primary); }
        button[data-active="true"] { border-color: var(--w-primary); color: var(--w-primary); }
        button:focus-visible { outline: 2px solid var(--w-primary); outline-offset: 1px; }
        button[disabled] { opacity: 0.48; cursor: not-allowed; }
        .stage-btn { min-height: 44px; padding: 6px 10px; font-size: 11px; color: var(--w-primary); border-color: var(--w-line); }
        .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin: 0; }
        .fact { border-top: 1px solid var(--w-line); padding-top: 8px; min-width: 0; }
        .fact dt { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--w-muted); margin-bottom: 3px; }
        .fact dd { margin: 0; font-family: var(--font-mono, monospace); font-size: 13px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
        .note { margin: 8px 0 0; font-size: 12px; color: var(--w-muted); line-height: 1.45; }
        .detail-lead { margin: 0 0 8px; font-size: 13px; font-weight: 600; color: var(--w-text); }
        .error { margin: 0 0 10px; font-size: 12px; color: var(--w-danger); }
        .empty { margin: 0; font-size: 12px; color: var(--w-muted); }
        #detail-output { margin: 10px 0 0; padding: 12px; background: var(--w-surface); border: 1px solid var(--w-line); border-radius: var(--w-radius); font-size: 13px; max-height: 26rem; overflow: auto; }
        .table-wrap { overflow-x: auto; margin-top: 6px; }
        table { border-collapse: collapse; width: 100%; text-align: left; font-size: 12px; }
        th, td { padding: 9px 8px; border-bottom: 1px solid var(--w-line); overflow-wrap: anywhere; vertical-align: middle; }
        th { color: var(--w-muted); font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
        #detail-output dd { overflow-wrap: anywhere; }
        @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
      </style>
      <div class="stack">
        <section class="card" data-design-component="wifi-status-card" aria-labelledby="wifi-title">
          <div class="top">
            <div class="ident">
              <h2 id="wifi-title">Wi-Fi Link</h2>
              <span id="state" data-state="idle">Not read</span>
            </div>
            <div class="actions">
              <button type="button" id="refresh">Refresh</button>
              <button type="button" id="toggle-power" disabled>Toggle Radio</button>
            </div>
          </div>
          <div class="target-fields" aria-label="Inspection target">
            <label>Mesh node (blank = local)<input id="target-node" maxlength="64" autocomplete="off" placeholder="Local host"></label>
            <label>Interface (blank = automatic)<input id="target-interface" maxlength="32" autocomplete="off" placeholder="Automatic"></label>
            <button type="button" id="apply-target">Inspect target</button>
          </div>
          <p id="active-target" class="note" role="status"></p>
          <p class="note">Remote inspection is read-only. Radio, Auth-mediated connect, and signed observation controls require the local host.</p>
          <p id="target-error" class="error" role="alert"></p>
          <p class="error" id="error" role="alert" hidden></p>
          <div id="body"></div>
        </section>

        <section class="card" data-design-component="wifi-action-bar" aria-label="Wi-Fi inspection actions">
          <div class="action-group">
            <h3>Discovery &amp; Fleet</h3>
            <div class="actions">
              <button type="button" id="btn-scan" data-cmd="scan">Scan Nearby Networks</button>
              <button type="button" id="btn-preferred" data-cmd="preferred">Saved Profiles</button>
              <button type="button" id="btn-fleet" data-cmd="fleet">Mesh Fleet Status</button>
            </div>
          </div>
          <div class="action-group">
            <h3>Diagnostics, Readiness &amp; SSSS</h3>
            <div class="actions">
              <button type="button" id="btn-diagnose" data-cmd="diagnose">Diagnose</button>
              <button type="button" id="btn-health" data-cmd="health">Link Health</button>
              <button type="button" id="btn-recovery" data-cmd="recovery">Recovery Readiness</button>
              <button type="button" id="btn-evidence" data-cmd="evidence-status">Signing Readiness</button>
              <button type="button" id="btn-helper" data-cmd="helper-status">Native Helper Readiness</button>
              <button type="button" id="btn-observe" data-cmd="observe">Record Signed Observation</button>
            </div>
          </div>
          <p class="note">Recording is explicit and requires configured SSSS signing. Status refreshes never persist observations.</p>
          <div id="detail-output" role="status" aria-live="polite"></div>
        </section>

        <section class="card" aria-labelledby="join-title">
          <h2 id="join-title">Connect to Wi-Fi</h2>
          <p class="note">Local execution host only. Credentials route strictly through Present Auth (<code>--secret-key</code>) or explicit open-network mode. Tap <strong>Stage</strong> on any scanned network or enter an SSID below.</p>
          <form id="join-form" class="target-fields">
            <label>Network name<input id="join-ssid" list="join-networks" maxlength="32" autocomplete="off"><datalist id="join-networks"></datalist></label>
            <label>Credential<select id="join-mode"><option value="auth">Saved Auth credential</option><option value="open">Open network</option></select></label>
            <label id="join-key-label">Auth credential name<input id="join-key" maxlength="128" autocomplete="off" placeholder="WIFI_HOME_PASS"></label>
            <label><span><input type="checkbox" id="join-confirm"> I approve connecting this host to the selected network.</span></label>
            <button type="submit" id="join-submit" disabled>Connect</button>
          </form>
          <button type="button" id="btn-prepare">Prepare native helper</button>
          <p id="join-result" class="note" role="status" aria-live="polite"></p>
        </section>
      </div>
    `;

    this.shadowRoot.querySelector("#detail-output").addEventListener("click", (event) => {
      const btn = event.target?.closest?.("[data-stage-ssid]");
      if (btn) {
        this.stageNetwork(btn.getAttribute("data-stage-ssid"));
      }
    });
    this.shadowRoot.querySelector("#join-form").addEventListener("submit", (event) => {
      event.preventDefault();
      void this.joinNetwork();
    });
    this.shadowRoot.querySelector("#join-confirm").addEventListener("change", () => this.paintJoin());
    this.shadowRoot.querySelector("#join-mode").addEventListener("change", () => {
      this.shadowRoot.querySelector("#join-confirm").checked = false;
      this.paintJoin();
    });
    for (const id of ["#join-ssid", "#join-key"]) {
      this.shadowRoot.querySelector(id).addEventListener("input", () => {
        this.shadowRoot.querySelector("#join-confirm").checked = false;
        this.paintJoin();
      });
    }
    this.shadowRoot.querySelector("#btn-prepare").addEventListener("click", () => void this.prepareHelper());
    this.shadowRoot.querySelector("#apply-target")?.addEventListener("click", () => void this.applyTarget());
    this.shadowRoot.querySelector("#refresh")?.addEventListener("click", () => void this.readStatus());
    this.shadowRoot.querySelector("#toggle-power")?.addEventListener("click", () => void this.togglePower());
    this.shadowRoot.querySelector("#btn-scan")?.addEventListener("click", () => void this.runDetail("scan", "Scanning nearby networks"));
    this.shadowRoot.querySelector("#btn-preferred")?.addEventListener("click", () => void this.runDetail("preferred", "Reading saved profiles"));
    this.shadowRoot.querySelector("#btn-fleet")?.addEventListener("click", () => void this.runDetail("fleet", "Checking mesh fleet Wi-Fi"));
    this.shadowRoot.querySelector("#btn-diagnose")?.addEventListener("click", () => void this.runDetail("diagnose", "Assessing passive link evidence"));
    this.shadowRoot.querySelector("#btn-recovery")?.addEventListener("click", () => void this.runDetail("recovery", "Checking recovery prerequisites"));
    this.shadowRoot.querySelector("#btn-health")?.addEventListener("click", () => void this.runDetail("health", "Reading passive health"));
    this.shadowRoot.querySelector("#btn-evidence")?.addEventListener("click", () => void this.runDetail("evidence-status", "Checking signing readiness"));
    this.shadowRoot.querySelector("#btn-helper")?.addEventListener("click", () => void this.runDetail("helper-status", "Checking native helper"));
    this.shadowRoot.querySelector("#btn-observe")?.addEventListener("click", () => void this.runDetail("observe", "Recording signed observation"));
    this.paint();
  }
}

if (!customElements.get("tr-wifi-home")) {
  customElements.define("tr-wifi-home", WifiHome);
}
