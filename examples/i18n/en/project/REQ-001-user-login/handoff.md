# REQ-001 Developer Handoff

- Status: Approved

## 1. Goal
Implement member Email + password login flow and JWT Access Token issuance.

## 2. What to Build
- `POST /api/v1/auth/login` REST API endpoint and input validation.
- `users` bcrypt verification, failed attempt lockout counter, and `login_audit_logs` insertion.
- Login form and error states per `uml/wireframe.puml`.

## 3. Out of Scope
- Registration, password reset, and third-party OAuth login are excluded.

## 4. Source Specifications
- `srs.md`
- `uml/sequence.puml`
- `uml/wireframe.puml`
- `openapi.yaml`
- `db-schema.md`

## 5. Roles & Permissions
- Only members with `status = 'active'` may receive a JWT; `disabled` returns HTTP `403`.

## 6. API Contract
- `POST /api/v1/auth/login`: See `openapi.yaml`. Returns HTTP `200` (`accessToken`, `expiresIn`) on success and `401` / `403` / `429` on failure.

## 7. DB Changes
- Provision or verify `users` and `login_audit_logs` tables (see `db-schema.md`).

## 8. UI / Wireframe
- Follow `uml/wireframe.puml` for the login form layout and validation messages.

## 9. Acceptance Criteria
- Valid credentials return `200`; invalid password returns `401`; disabled returns `403`; 5 consecutive failures return `429`.

## 10. Constraints
- Never hardcode passwords or JWT secrets in source code or write them to logs.

## 11. Suggested Implementation Scope
- Implement backend `AuthService` and unit tests first, then integrate the frontend login form.
