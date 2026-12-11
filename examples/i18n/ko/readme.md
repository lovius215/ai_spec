# 시스템 분석 사양 워크스페이스

이 프로젝트는 `@loviusc/sa-spec`으로 관리됩니다. 전체 분석 규칙과 절차는 `sa-spec` CLI에서 동적으로 제공됩니다(`skills/`, `rules/` 폴더 미생성).

- `AGENTS.md`: AI 협업 진입점 및 핵심 제약 규칙.
- `project/system-spec.md`: 시스템 개요, 고정 언어 및 사양 버전.
- `project/index.md`: 요구사항 목록(`sa-spec reindex`로 재구축 가능).
- `project/REQ-xxx-<name>/`: 확정된 요구사항 패키지.

## 주요 명령어

- `sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map>`: 현재 워크스페이스 컨텍스트와 단계별 지침 조회
- `sa-spec rules [name|all]`: 내장 규칙 조회
- `sa-spec templates [name] [--lang <code>]`: 내장 문서 템플릿 조회
- `sa-spec check`: 필수 구조, 사양 버전, 산출물 무결성 및 중복 번호 검증
- `sa-spec map [--focus <target>] [--puml] [--html]`: 프로젝트 전체 연관 및 1-hop/2-hop 리스크 맵 조회
- `sa-spec pdf <REQ-001|file.md>`: 사양서 PDF 내보내기
