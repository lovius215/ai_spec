# Master DB Schema (현행 테이블 스냅샷)

> `sa-spec`가 활성 `REQ-*` 순서로 자동 통합한 스냅샷입니다(폐기 요구사항 제외). 수동 편집 금지.

## 현행 테이블 요약

| Table | 컬럼 수 | 변경 출처 (REQ-*) | 최종 수정 |
|---|---|---|---|
| `login_audit_logs` | 4 | REQ-001 | REQ-001 |
| `users` | 5 | REQ-001 | REQ-001 |

## 최신 컬럼 정의 (As-Is Snapshot)

### `login_audit_logs`

- 변경 출처: REQ-001

| 컬럼 | 타입 | Nullable | 제약 | 설명 | 출처 |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL` | NO | PK | 감사 로그 기본 키 | REQ-001 |
| `user_id` | `UUID` | YES | FK -> users(id) | 관련 회원 | REQ-001 |
| `result` | `VARCHAR(20)` | NO | - | SUCCESS / FAILED | REQ-001 |
| `created_at` | `TIMESTAMPTZ` | NO | DEFAULT NOW() | 생성 시각 | REQ-001 |

### `users`

- 변경 출처: REQ-001

| 컬럼 | 타입 | Nullable | 제약 | 설명 | 출처 |
|---|---|---|---|---|---|
| `id` | `UUID` | NO | PK | 회원 기본 키 | REQ-001 |
| `email` | `VARCHAR(255)` | NO | UNIQUE | 로그인 Email | REQ-001 |
| `password_hash` | `VARCHAR(255)` | NO | - | bcrypt 해시 | REQ-001 |
| `status` | `VARCHAR(20)` | NO | DEFAULT 'active' | active / disabled / locked | REQ-001 |
| `failed_attempts` | `INTEGER` | NO | DEFAULT 0 | 연속 실패 횟수 | REQ-001 |
