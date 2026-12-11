# Reference Map (Table / API ↔ Requirements)

> Auto-generated and maintained by `sa-spec` (active requirements & drafts only; see `project/_deprecated/refs.md` for retired specs). Do not edit manually.

## DB Table → Requirements

| Table | Requirements | Foreign Keys (FK) | Sharing |
|---|---|---|---|
| `login_audit_logs` | REQ-001 | - | Dedicated |
| `users` | REQ-001 | - | Dedicated |

## API Endpoint → Requirements

| API Endpoint | Requirements |
|---|---|
| `POST /api/v1/auth/login` | REQ-001 |

## Requirement (REQ-*) → Table / API Overview

| ID | Title | Status | Tables | APIs | Direct Neighbors (1-hop) |
|---|---|---|---|---|---|
| REQ-001 | Member Email & Password Login | Approved | `login_audit_logs`, `users` | `POST /api/v1/auth/login` | - |
