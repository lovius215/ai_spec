# REQ-001 데이터베이스 설계 (DB Schema)

- 상태: 승인됨

## users
| 컬럼 | 타입 | Nullable | 제약 | 설명 |
|---|---|---|---|---|
| id | UUID | NO | PK | 회원 기본 키 |
| email | VARCHAR(255) | NO | UNIQUE | 로그인 Email |
| password_hash | VARCHAR(255) | NO | - | bcrypt 해시 |
| status | VARCHAR(20) | NO | DEFAULT 'active' | active / disabled / locked |
| failed_attempts | INTEGER | NO | DEFAULT 0 | 연속 실패 횟수 |

## login_audit_logs
| 컬럼 | 타입 | Nullable | 제약 | 설명 |
|---|---|---|---|---|
| id | BIGSERIAL | NO | PK | 감사 로그 기본 키 |
| user_id | UUID | YES | FK -> users(id) | 관련 회원 |
| result | VARCHAR(20) | NO | - | SUCCESS / FAILED |
| created_at | TIMESTAMPTZ | NO | DEFAULT NOW() | 생성 시각 |
