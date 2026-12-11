# REQ-001 개발 인수인계 요약 (Handoff)

- 상태: 승인됨

## 1. 개발 목표
회원의 Email + 비밀번호 로그인 흐름 및 JWT Access Token 발급 기능을 구현합니다.

## 2. 개발 범위
- `POST /api/v1/auth/login` REST API 엔드포인트 및 입력값 검증.
- `users` bcrypt 비밀번호 검증, 실패 잠금 카운터 및 `login_audit_logs` 감사 로그 기록.
- `uml/wireframe.puml` 기준 로그인 폼 및 오류 상태 화면 구현.

## 3. 제외 범위
- 회원가입, 비밀번호 재설정 및 서드파티 OAuth 로그인은 본 요구사항에 포함되지 않습니다.

## 4. 원본 문서 목록
- `srs.md`
- `uml/sequence.puml`
- `uml/wireframe.puml`
- `openapi.yaml`
- `db-schema.md`

## 5. 역할 및 권한
- `status = 'active'`인 회원만 JWT를 발급받을 수 있으며, `disabled` 상태는 HTTP `403`을 반환합니다.

## 6. API 계약
- `POST /api/v1/auth/login`: `openapi.yaml` 참조. 성공 시 `200`(`accessToken`, `expiresIn`), 실패 시 `401` / `403` / `429`를 반환합니다.

## 7. DB 변경 사항
- `users` 및 `login_audit_logs` 테이블 생성 또는 확인(`db-schema.md` 참조).

## 8. UI / 화면 명세
- `uml/wireframe.puml`에 따라 로그인 폼 레이아웃과 유효성 검증 메시지를 구현합니다.

## 9. 인수 조건
- 정상 로그인 시 `200`, 비밀번호 불일치 시 `401`, 비활성 계정 시 `403`, 5회 연속 실패 시 `429`를 반환해야 합니다.

## 10. 개발 제한 사항
- 비밀번호와 JWT Secret은 소스 코드에 하드코딩하거나 로그에 출력할 수 없습니다.

## 11. 권장 구현 순서
- 백엔드 `AuthService` 및 단위 테스트를 먼저 구현한 뒤 프론트엔드 로그인 폼을 연동합니다.
