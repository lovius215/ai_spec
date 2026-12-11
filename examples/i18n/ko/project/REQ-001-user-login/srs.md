# REQ-001 회원 이메일 및 비밀번호 로그인

- 상태: 승인됨
- 버전: 1.0.0
- 외부 티켓: [AUTH-101](https://your-org.atlassian.net/browse/AUTH-101)

## 요약
등록된 회원이 Email과 비밀번호로 로그인하고, 검증 통과 후 단기 JWT Access Token을 발급하며 로그인 감사 로그를 기록합니다.

## 사용자 및 역할
- **일반 회원**: Email과 비밀번호를 입력해 로그인할 수 있습니다.
- **미인증 / 비활성 계정**: 로그인할 수 없으며 명확한 오류 코드를 반환해야 합니다.

## 기능 요구사항
1. 사용자는 로그인 화면에서 `email`과 `password`를 입력하고 로그인 요청을 전송합니다.
2. 백엔드는 `email`로 `users` 테이블을 조회하고 bcrypt 해시 검증 및 계정 상태가 `active`인지 확인합니다.
3. 검증 성공 시 `login_audit_logs`에 기록(`result = 'SUCCESS'`)하고 유효 기간 15분의 JWT를 발급합니다.
4. 검증 실패 시 실패 감사 로그를 기록하며, 5회 연속 실패 시 계정을 15분간 잠금 처리합니다.

## 비기능 요구사항
- 비밀번호는 평문으로 저장하거나 로그에 출력할 수 없습니다.
- 로그인 REST API P95 응답 시간은 300ms 미만이어야 합니다.

## 인수 조건
- [x] 올바른 계정 정보 입력 시 HTTP `200`과 `accessToken`을 반환한다.
- [x] 잘못된 비밀번호 입력 시 HTTP `401`(`AUTH_INVALID_CREDENTIALS`)을 반환한다.
- [x] 비활성 계정 요청 시 HTTP `403`(`AUTH_ACCOUNT_DISABLED`)을 반환한다.
- [x] 5회 연속 실패 시 HTTP `429`(`AUTH_RATE_LIMITED`)를 반환한다.
