---
type: ui-chunk:chunk
plugin: wifi
id: wifi-diagnostics
title: Wi-Fi diagnostics, health, and recovery readiness
description: Inspect passive link diagnostics, privacy-minimized health state, and native checkpoint recovery prerequisites.
timestamp: "2026-12-27T10:50:00Z"
intents: [diagnose wifi link, check wifi health, inspect wifi recovery readiness]
surfaces: [page]
operations: [diagnose, recovery, health]
data:
  - diagnose:/layers
  - diagnose:/rf
  - diagnose:/findings
  - recovery:/independentRecovery
  - recovery:/remoteDisruptiveAllowed
  - recovery:/checkpoint
  - health:/state
  - health:/signal
  - health:/freshness
panel: wifi-home
---
<section data-design-component="wifi-status-card">
  <h2>Wi-Fi diagnostics, health, and recovery</h2>
  <p>Assess passive radio, association, IP, and gateway layers without active probes, inspect privacy-minimized consumer health, and verify native checkpoint prerequisites.</p>
</section>
