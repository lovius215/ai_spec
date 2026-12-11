# 참조 매핑표 (Table / API ↔ 요구사항)

> `sa-spec`에 의해 자동 생성·유지됩니다(활성 요구사항 및 초안만 포함; 폐기된 요구사항은 `project/_deprecated/refs.md` 참조). 수동 편집 금지.

## DB Table → 요구사항 매핑

| Table | 연관 요구사항 | 외래 키 (FK) | 공유 상태 |
|---|---|---|---|
| `login_audit_logs` | REQ-001 | - | 단독 |
| `users` | REQ-001 | - | 단독 |

## API Endpoint → 요구사항 매핑

| API Endpoint | 연관 요구사항 |
|---|---|
| `POST /api/v1/auth/login` | REQ-001 |

## 요구사항 (REQ-*) → Table / API 개요

| 번호 | 제목 | 상태 | Tables | APIs | 직접 연관 (1-hop) |
|---|---|---|---|---|---|
| REQ-001 | 회원 이메일 및 비밀번호 로그인 | 승인됨 | `login_audit_logs`, `users` | `POST /api/v1/auth/login` | - |
