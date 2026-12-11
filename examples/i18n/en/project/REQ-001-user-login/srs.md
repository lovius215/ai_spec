# REQ-001 Member Email & Password Login

- Status: Approved
- Version: 1.0.0
- External Ref: [AUTH-101](https://your-org.atlassian.net/browse/AUTH-101)

## Summary
Allow registered members to log in with Email and password, issue a short-lived JWT Access Token upon verification, and record login audit logs.

## Users & Roles
- **Registered Member**: May submit Email and password to log in.
- **Disabled / Unverified Account**: Cannot log in and must receive an explicit error code.

## Functional Requirements
1. The member enters `email` and `password` on the login screen and submits the login request.
2. The backend queries `users` by `email`, verifies the bcrypt password hash, and checks that status is `active`.
3. On success, insert a row into `login_audit_logs` (`result = 'SUCCESS'`) and issue a JWT valid for 15 minutes.
4. On failure, record a failed audit log; lock the account for 15 minutes after 5 consecutive failures.

## Non-Functional Requirements
- Passwords must never be stored or logged in plaintext.
- Login REST API P95 latency must be under 300ms.

## Acceptance Criteria
- [x] Valid credentials return HTTP `200` with `accessToken`.
- [x] Invalid password returns HTTP `401` (`AUTH_INVALID_CREDENTIALS`).
- [x] Disabled account returns HTTP `403` (`AUTH_ACCOUNT_DISABLED`).
- [x] 5 consecutive failures return HTTP `429` (`AUTH_RATE_LIMITED`).
