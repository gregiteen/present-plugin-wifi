---
type: ui-chunk:chunk
plugin: wifi
id: wifi-readiness
title: Wi-Fi native helper and signed SSSS evidence
description: Check native association helper readiness, explicitly build the local macOS helper, inspect SSSS signing policy, and commit signed passive observations.
timestamp: "2026-12-27T10:50:00Z"
intents: [check wifi helper status, build wifi native helper, check wifi signing policy, record signed wifi observation]
surfaces: [page]
operations: [helper-status, helper-build, evidence-status, observe]
data:
  - helper-status:/readiness
  - helper-build:/readiness
  - evidence-status:/policy
  - evidence-status:/writer
  - observe:/eventId
  - observe:/committedAt
panel: wifi-home
---
<section data-design-component="wifi-action-bar">
  <h2>Native helper and SSSS evidence</h2>
  <p>Verify local native association helper provenance, build it explicitly when missing, inspect strict SSSS signing readiness, and persist privacy-minimized observations on demand.</p>
</section>
