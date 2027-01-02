# sa-spec - 시스템 분석 AI 워크스페이스

[![npm version](https://img.shields.io/npm/v/@loviusc/sa-spec.svg)](https://www.npmjs.com/package/@loviusc/sa-spec)
[![Companion: @loviusc/sa-qa](https://img.shields.io/npm/v/@loviusc/sa-qa.svg?label=sa-qa)](https://www.npmjs.com/package/@loviusc/sa-qa)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

> 요구사항과 아이디어를 검증 가능하고, 감사 가능하며, 충돌 검사가 완료된 엔지니어링 기술 사양서로 정리하는 AI 기반 개발용 시스템 분석(SA) 문서 워크스페이스입니다.

<p align="center">
  <b>🌐 언어 선택 (Languages):</b>
  <a href="./README.en.md"><b>English</b></a> |
  <a href="./README.zh-TW.md"><b>繁體中文</b></a> |
  <a href="./README.zh-CN.md"><b>简体中文</b></a> |
  <a href="./README.ja.md"><b>日本語</b></a> |
  <a href="./README.ko.md"><b>한국어</b></a>
</p>

---

## 개요

`sa-spec`은 단순한 AI 문서 생성 도구가 아니라, **AI 개발 착수 전의 "시스템 분석(System Analysis) 워크스페이스"** 입니다.

OpenSpec, Claude Code, OpenAI Codex, Gemini CLI 등 코드 생성 AI 도구가 구현을 시작하기 전에, 요구사항의 범위, 경계, 데이터 모델, API 인터페이스, 권한 매트릭스, 인수 조건을 사전에 명확히 정의하여 후속 개발이 안전하고 명확한 경계 내에서 진행되도록 보장합니다.

> **예제 프로젝트**: `sa-spec check --strict`를 통과하는 한국어 전체 예제는 [`examples/i18n/ko/`](examples/i18n/ko/)에서 확인할 수 있습니다. 또한 [`examples/basic-login/`](examples/basic-login/)(`zh-TW` 전체 기능 쇼케이스)에는 승인된 요구사항(`REQ-001`), 충돌 초안(`passwordless-login`), `_deprecated/`, `refs.md`, `master-schema.md`, `.sa-spec/rules/` 및 [`CONFLICT-DEMO.md`](examples/basic-login/CONFLICT-DEMO.md)가 포함되어 있습니다. 다른 언어 예제: [`en`](examples/i18n/en/), [`zh-CN`](examples/i18n/zh-CN/), [`ja`](examples/i18n/ja/).

일상 작업에서 터미널에는 **`sa-spec init`** 과 **`sa-spec upgrade`** 두 가지만 필요하며, 나머지는 AI Chat에서 아래 **8개 단축키**로 실행합니다:

| 표준 명령어 | 별칭 | 단계 | 설명 |
|---|---|---|---|
| `spec:init` | `sci` | 초기화 | `AGENTS.md`와 CLI 내장 규범(`sa-spec instructions init`)을 로드하고 프로젝트 언어를 확정합니다. |
| `spec:propose` | `scp` | 제안 및 수정 | 신규 요구사항 제안 또는 기존 `REQ-xxx` 수정(브랜치 생성·push·리스크 사전 점검 자동 실행). |
| `spec:analyze` | `sca` | 분석 및 초안 작성 | `impact` / `riskMap`으로 충돌 여부를 검사하고 SRS, UML, OpenAPI, DB Schema 초안을 작성합니다. |
| `spec:commit` | `scc` | 확인 및 보관 | 승인된 버전을 아카이빙하고 메인 브랜치 자동 병합·push·feature 브랜치 삭제를 수행합니다. |
| `spec:deprecate` | `scd` | 폐기 및 백업 | 확정된 `REQ-xxx`를 `project/_deprecated/`로 백업(번호 영구 보존, `handoff.md`에 AI 제거 및 사람 DB 개입 가이드 기록; 초안은 직접 삭제). |
| `spec:restore` | `scr` | 복구 및 재활성화 | `project/_deprecated/`의 요구사항을 `project/`로 복구합니다(번호 유지·확인 대기로 재설정). |
| `spec:pdf` | `spd` | PDF 내보내기 | 지정한 `.md` 파일이나 요구사항 폴더(`REQ-001` 등)를 PDF 사양서로 변환합니다. |
| `spec:map` | `spm` | 연관·리스크 재점검 | 평소 `scp`/`sca`/`scc`에서 자동 실행되며, 채팅에서 `spm`을 호출해 1-hop/2-hop 영향을 재점검·수정할 수 있습니다. |

보관된 각 요구사항은 독립적이고 완전한 폴더로 구성됩니다:

```text
project/
  index.md            # 활성 요구사항 목록 인덱스
  refs.md             # Table / API <-> 기능 양방향 참조 매핑표(자동 유지)
  master-schema.md    # 현행 시스템 DB 스키마 최신 컬럼 스냅샷(As-Is Snapshot)
  _deprecated/        # 폐기된 요구사항 백업(별도 index.md 및 일자·사유 포함 refs.md 제공)
  REQ-001-login/
    srs.md           # 소프트웨어 요구사항 명세서 (SRS)
    uml/
      sequence.puml  # 독립 PlantUML 다이어그램 (파일당 1개 다이어그램 원칙)
    openapi.yaml     # OpenAPI 3.0 사양 초안
    db-schema.md     # 데이터베이스 스키마 및 마이그레이션 정의
    handoff.md       # AI 개발 도구 인수인계 요약 (OpenSpec / Claude Code 진입점)
    history.md       # 버전 이력 및 설계 결정 감사 로그
```

> **프로젝트 맞춤 규칙 확장(선택)**: 팀 고유의 네이밍, 보안 또는 오류 코드 규칙이 필요한 경우 `.sa-spec/rules/*.md`에 규칙 파일(또는 내장 규칙과 동일 이름의 확장 파일)을 추가하세요. `sa-spec rules`와 `sa-spec instructions`가 자동으로 불러오며 `sa-spec upgrade` 실행 시에도 유지됩니다.

---

## 설계 철학

```text
@loviusc/sa-spec (시스템 분석 및 사양 산출) -> AI 개발 구현 (OpenSpec / Claude Code / Codex / Gemini) -> @loviusc/sa-qa (QA 테스트 설계 및 인수 검증)
```

`sa-spec`이 요구사항과 경계를 명확히 정의하고, AI 개발 도구가 올바르게 구현한 뒤, 하위 자매 패키지인 [`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa)가 확정된 사양을 바탕으로 추적 가능한 테스트 케이스와 인수 보고서를 생성합니다.

1. **방어적 영향도 평가**: `spec:analyze`는 충돌 검사를 강제합니다. 새로운 요구사항이 기존의 역할, 권한, API 서명, 데이터베이스 테이블을 무단으로 변경하지 않는지 사전에 철저히 검증합니다.
2. **결정론적 상태 머신**: `propose -> analyze -> commit` 흐름을 엄격히 준수합니다. AI가 확인되지 않은 비즈니스 가설이나 테이블 컬럼을 임의로 날조(환각)하는 것을 방지하며, 충돌 발생 시 즉시 생성을 중단하고 사용자 확인을 요청합니다.
3. **AI 개발 인수인계서 (`handoff.md`)**: 구현해야 할 내용, 변경해서는 안 되는 경계, API 계약 및 인수 조건을 간결하게 정리하여 개발 AI 도구의 안전한 나침반 역할을 수행합니다.

---

## 설치 및 준비

### 필수 환경
- Node.js 18 이상
- npm
- Git

### 크로스 플랫폼 독립 스크립트 (`.sh` / `.bat`)

```bash
# macOS / Linux
./install.sh          # 설치 (install)
./update.sh           # 최신 버전 업데이트 (update)
./uninstall.sh        # 제거 (uninstall)

# Windows (더블클릭 또는 CMD / PowerShell 실행)
install.bat
update.bat
uninstall.bat
```

### npm 글로벌 설치

```bash
npm install -g @loviusc/sa-spec
```

설치 확인:

```bash
sa-spec help
sa-spec --version
```

---

## CLI 명령어 (일상에서는 `init`과 `upgrade`만 사용)

일상적인 터미널 작업에는 **`sa-spec init`** 과 **`sa-spec upgrade`** 두 가지만 사용하며, 나머지 명령은 AI Chat(`sci` / `scp` / `sca` / `scc` / `spd` / `spm`)이나 CI에서 자동으로 호출됩니다:

| 명령어 | 설명 |
|---|---|
| `sa-spec init [--full] [--hooks] [--lang <lang>]` | 프로젝트 디렉토리에 `skills/`·`rules/`를 노출하지 않고 깔끔한 워크스페이스 골격을 생성합니다 (`--full`은 하위 호환용, `--hooks`로 Git `pre-commit` 가드레일 설치, 5개 언어 지원). |
| `sa-spec upgrade [--dry-run] [--keep-legacy]` | `AGENTS.md`를 업데이트하고 구버전 패키지 관리 `skills/`·`rules/`를 삭제(사용자 정의 파일 및 언어 설정 보존)하며 구버전 `uml.puml`을 마이그레이션합니다. 별칭: `sa-spec update`. |

<details>
<summary>고급: AI 내부 호출 및 CI용 CLI 명령어</summary>

| 명령어 | 설명 |
|---|---|
| `sa-spec new [--id REQ-001] --name login [--slug login] [--branch] [--no-ui]` | 요구사항 템플릿을 생성합니다(비 ASCII 이름은 `--slug <ascii-slug>`, `--no-ui`는 백엔드 전용). `--id` 생략 시 `feat/<slug>` 초안 브랜치로 시작합니다. |
| `sa-spec revise --id REQ-001 [--no-branch]` | 확정된 요구사항 수정을 위해 최신 메인 브랜치에서 `feat/REQ-001-<slug>` 브랜치를 생성합니다(remote 자동 push, 상태를 확인 대기로 초기화하고 기존 `REQ-001` 번호 유지). |
| `sa-spec finalize --name <login\|REQ-001> [--slug login] [--auto-merge \| --pr \| --no-merge] [--keep-branch]` | 번호를 확정하고(수정 시 기존 `REQ-xxx` 유지) 기본값으로 메인 브랜치 자동 병합·push 후 feature 브랜치를 삭제합니다(메인 브랜치 보호 시 자동 복구 후 브랜치 유지; PR 모드는 `--pr` 지정). |
| `sa-spec deprecate --id REQ-001 [--reason "..."] [--superseded-by REQ-002] [--force] [--auto-merge \| --pr \| --no-merge]` | 확정된 요구사항을 `project/_deprecated/`로 폐기 백업합니다(`REQ-001` 번호는 영구 예약, 미확정 초안은 거부), `handoff.md`에 AI 코드 제거·마이그레이션 가이드를 자동 주입하며 1-hop 의존성이 있으면 `--force` 없이 차단합니다. |
| `sa-spec restore --id REQ-001 [--auto-merge \| --pr \| --no-merge]` | `project/_deprecated/`의 폐기된 요구사항을 `project/`로 복원합니다(기존 ID 유지, 폐기 블록 제거 및 상태를 확인 대기로 재설정). |
| `sa-spec instructions [stage] [--with-rules] [--json]` | 현재 워크스페이스 상태, 언어 지시문 및 단계별 내장 분석 규범을 출력합니다(`init` / `propose` / `analyze` / `commit` / `deprecate` / `restore` / `pdf` / `map`). |
| `sa-spec rules [name\|all] [--list] [--json]` | 패키지에 내장된 보조 규칙 문서를 조회하거나 목록을 출력합니다. |
| `sa-spec templates [name] [--lang <code>] [--list] [--json]` | 프로젝트 언어 또는 `--lang`에 맞춰 현지화된 문서 및 PlantUML 템플릿을 조회합니다. |
| `sa-spec pdf <target> [--split] [--html] [--output out.pdf] [--browser <path>] [--online-uml \| --no-uml-render]` | 지정한 `.md` 또는 요구사항(`REQ-001`)을 PDF로 변환합니다(`--html`로 브라우저 없는 독립 HTML 출력 지원, 기본값은 로컬 `plantuml`만 사용). |
| `sa-spec impact [--json]` | `project/`를 스캔해 요구사항 간 API / DB 영향 매트릭스와 중복 충돌 후보를 경량 출력합니다(`instructions analyze`에도 자동 포함). |
| `sa-spec map [--focus <REQ-001\|table\|api>] [--puml] [--html] [--output <path>] [--json]` | 요구사항 간 **연관·리스크 마인드맵**을 생성합니다(1-hop 직접 영향, 2-hop 연쇄 폭발 반경, HIGH/MEDIUM/LOW 위험 등급, PlantUML `@startmindmap` 및 오프라인 대화형 HTML 지원; `new`/`revise`/`instructions analyze`에서 자동 점검). |
| `sa-spec ui [--port 4310] [--no-open] [--export [dir]] [--online-uml]` | 로컬 **Web 사양 스튜디오**를 실행합니다(루트의 `ui.sh` / `ui.bat`로 Node.js 18+ 확인 후 실행 가능). 다중 워크스페이스 전환, SRS·UML·OpenAPI·DB Schema·Risk Map 조회, `REQ-xxx`·`refs.md` 하이퍼링크, `master-schema` 테이블 빠른 이동, `TOP` 버튼을 지원하며 `--export [dir]`로 GitHub / GitLab / Bitbucket Pages용 정적 사이트를 내보냅니다. |
| `sa-spec pages [--provider github\|gitlab\|bitbucket\|none]` | **Pages 자동 배포** 설정(`project/system-spec.md`)을 조회·변경하고 CI 워크플로를 생성합니다. 첫 `scc`(`spec:commit`) 전에 한 번만 질문해 기억하며 이후에는 반복 질문하지 않습니다(`finalize --pages`로도 지정 가능). |
| `sa-spec reindex` | `project/REQ-*`를 스캔하고 SRS 제목·요약을 추출해 `project/index.md`를 동적으로 재구축합니다. |
| `sa-spec check [--strict] [--json] [--allow-multi-req]` | 필수 파일, 중복 번호, 문서 간 정합성, OpenAPI YAML 구조, 산출물 무결성을 검증합니다(`--json`으로 구조화된 수정 힌트 출력, `--strict`는 버전 불일치·구버전 `skills/`/`rules/`·다중 `REQ-*` 동시 수정도 실패 처리하며 `--allow-multi-req`로 허용 가능). |
| `sa-spec hooks [install\|remove\|status] [--force]` | 커밋 전 `sa-spec check --strict`를 자동 실행하는 Git `pre-commit` hook을 설치·제거·조회합니다(기존 커스텀 hook 보호). |
| `sa-spec status` | 요구사항 및 시스템 사양 현황을 확인합니다. |
| `sa-spec doctor` | 워크스페이스 무결성 및 필수 의존 파일을 진단합니다. |

</details>

> **CLI 결정적 보장 vs. AI 가이드라인**: CLI는 파일 구조, 번호 유일성, 인덱스 동기화, OpenAPI/YAML/PlantUML 구문 검사, 문서 간 정합성, 승인 완료 플레이스홀더 차단, 범위 잠금을 결정적으로 강제합니다. 비즈니스 의미 충돌 분석(`sa-spec impact` / `riskMap`으로 선별), 이중 체크리스트, 그리고 **리스크 임계값 Subagent 리뷰**(`LOW` / `MEDIUM` 리스크 및 연관 요구사항 3개 미만은 메인 대화에서 직접 점검, HIGH 또는 연관 요구사항 3개 이상일 때만 읽기 전용 Subagent 1개 투입)는 AI 워크플로 규범으로 작동합니다.

---

## 로컬 Web 사양 스튜디오 (`sa-spec ui`) 및 Pages 배포

편집기에서 여러 Markdown과 `.puml` 파일을 오가지 않고 내장 로컬 Web UI로 전체 사양을 한눈에 볼 수 있습니다:

- **실행 방법**: 프로젝트 폴더에서 `sa-spec ui`(기본 `http://127.0.0.1:4310`, `--port` / `--no-open` 지원)를 실행하거나, 루트의 `./ui.sh`(macOS/Linux) · `ui.bat`(Windows, Node.js 18+ 자동 확인)를 실행합니다. `init` / `upgrade` 시 워크스페이스가 자동 등록됩니다.
- **주요 기능 및 빠른 이동**:
  - 여러 로컬 `sa-spec` 프로젝트를 전환하거나 OS 폴더 선택기로 추가할 수 있습니다.
  - 문서 내 `REQ-xxx` 번호를 클릭하면 해당 **SRS**로 바로 이동하며, `refs.md` 하이퍼링크, `master-schema` 테이블 선택 시 즉시 스크롤·하이라이트, 하단/우측 하단 `↑ TOP` 버튼을 제공합니다.
  - `SRS`, `UML`(SVG), `OpenAPI`, `DB Schema`, `Handoff`, `History`, 대화형 `Risk Map` 조회와 상단 바의 `Check --strict`, `Reindex`, PDF 내보내기를 지원합니다.
- **정적 Pages 자동 배포 (GitHub / GitLab / Bitbucket)**:
  - 첫 `scc`(`spec:commit`) 전에 AI가 한 번만 Pages 자동 배포 여부를 묻고 `project/system-spec.md`에 기록하며 이후에는 다시 묻지 않습니다. 메인 브랜치 병합 시 CI가 `sa-spec ui --export`를 자동 실행합니다(수동 실행은 `sa-spec ui --export [dir]` / `sa-spec pages --provider <...>`).

---

## 팀 협업 및 Git-Flow (지연 바인딩 아키텍처)

팀 내 동시 병렬 개발 시 발생하는 "일련번호 충돌" 및 "Git 머지 컨플릭트"를 해결하기 위해 **Feature Branch 격리 + 지연 바인딩(Late-Binding ID)** 방식을 적용했습니다:

![sa-spec 엔드투엔드 워크플로우 (한국어)](https://raw.githubusercontent.com/lovius215/ai_spec/master/docs/workflow.ko.svg)

1. **초안 단계 번호 미선점**: `scp` 또는 `sa-spec new --branch` 명령으로 독립 브랜치를 생성하고(Git remote가 설정되어 있으면 자동으로 remote에 push) `project/cart/`와 `{{REQ_ID}}` 플레이스홀더를 사용합니다. 요구사항이 중도 폐기되어도 브랜치만 삭제하면 되며, 결번(고스트 번호)이 발생하지 않습니다.
2. **사양 기준선 동기화**: `spec:analyze` 실행 전 master의 최신 상태를 동기화하여 다른 팀원이 머지한 API나 테이블과의 충돌 누락을 방지합니다.
3. **선행 push, 자동 신규 번호 채번 및 메인 브랜치 자동 머지**: `scc` 또는 `sa-spec finalize` 실행 시 remote가 있으면 **먼저 현재 브랜치를 remote에 push하고 최신 상태를 동기화**한 뒤, **master에서 다음 번호를 자동 조회하여 채번·치환·커밋**하고, **master 브랜치로 자동 전환 후 자동 머지 및 remote push**를 수행하며 `project/index.md`를 최신 상태로 정렬 재생성합니다.
4. **인덱스 머지 충돌 제거**: `sa-spec reindex` 명령으로 디렉토리 상태에서 `project/index.md`를 언제든 완벽하게 재생성합니다.

---

## 국제화 (i18n) 지원

`sa-spec`은 5가지 주요 언어를 지원합니다:

| 코드 | 언어 | 텍스트 및 스타일 규격 | 전문 기술 용어 원칙 |
|---|---|---|---|
| `ko` | **한국어** | 한국어 전문 기술 문체 및 경어 | 업계 표준 영어 용어 유지 (`REST API`, `Webhook`, `JWT`) |
| `en` | **English** | 100% 표준 기술 영어 | 원문 표준 영어 |
| `zh-TW` | **繁體中文** (기본값) | 대만 표준 기술 용어 | 업계 표준 영어 용어 유지 (`REST API`, `Webhook`, `JWT`) |
| `zh-CN` | **简体中文** | 중국 본토 표준 기술 용어 | 업계 표준 영어 용어 유지 (`REST API`, `Webhook`, `JWT`) |
| `ja` | **日本語** | 일본어 기술 문체 및 가타카나 외래어 | 업계 표준 영어 용어 유지 (`REST API`, `Webhook`, `JWT`) |

### 핵심 원칙:
1. **초기화 시점 언어 고정**: `sa-spec init --lang ko` 또는 `spec:init` 시점에 대화형으로 선택하여 `project/system-spec.md`에 기록합니다.
2. **단일 언어의 순수성**: 프로젝트 내의 모든 사양 문서는 선택된 언어로 100% 통일됩니다.
3. **기술 전문 용어의 영어 유지**: 비영어권 모드에서도 업계 표준 기술 용어(`REST API`, `Webhook`, `JWT`, `OAuth 2.0`, `Payload`, `Idempotency Key`, `Redis` 등)는 억지 번역을 지양하고 **원문 영어를 강제 유지**합니다.
4. **업그레이드 보호**: `sa-spec upgrade` 실행 시 기존 프로젝트의 언어 설정을 자동으로 감지하여 유지합니다.

---

## 선택형 MCP 프로젝트 관리 연동 (Jira / Trello 등)

`sa-spec`은 외부 프로젝트 관리 도구에 의존하지 않으며 **별도 설정 없이 100% 로컬로 동작**합니다. 팀에서 **Jira, Trello, Linear, GitHub Issues** 등을 사용하고 AI 도구에 해당 **MCP Server**(예: Atlassian 공식 Jira / Trello MCP 또는 AI 도구 플러그인 마켓)가 활성화되어 있다면, 채팅에서 바로 연동할 수 있습니다:

* **티켓 기반 제안 (`scp`)**: 채팅에 외부 티켓 번호나 URL(예: `scp PROJ-123` 또는 Jira/Trello URL)을 입력하면 AI가 MCP를 통해 내용을 읽어 초안을 작성하고 `srs.md`에 출처를 기록합니다(`외부 티켓`, `External Ref`, `Jira`, `Trello` 등의 접두사 지원, 예: `- 외부 티켓: [PROJ-123](https://...)`).
* **확정 및 폐기 시 역동기화 (`scc` / `scd`)**: 아카이브 또는 폐기 완료 후 `srs.md`에 외부 티켓이 기록되어 있으면, AI가 MCP를 통해 `handoff.md` 요약, 상태 또는 폐기 안내를 해당 티켓에 기록할 수 있습니다.
* **인덱스에 전체 URL 보존**: `sa-spec reindex`와 `finalize`는 `srs.md`에서 외부 티켓의 전체 URL을 자동 추출해 `project/index.md` 설명란에(80자 요약 잘림 없이) 유지하므로, 나중에 언제든 클릭하여 원 티켓을 추적할 수 있습니다:
  ```markdown
  | REQ-001 | OAuth 로그인 | [PROJ-123](https://your-org.atlassian.net/browse/PROJ-123) 소셜 로그인 연동 | 승인됨 | ... |
  ```

---

## 하위 연계 도구: [`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa) (QA 테스트 설계 및 검증 워크벤치)

[`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa)는 `@loviusc/sa-spec`의 외부 의존성 없는 하위 자매 패키지로, **구현 완료 후 QA 테스트 설계 및 수동 인수 테스트**를 담당하여 `sa-spec`과 함께 "요구사항 분석 -> 코드 구현 -> 테스트 인수"의 완전한 사이클을 완성합니다:

- **상위 / 하위 관계**:
  - **상위 `@loviusc/sa-spec`**: 충돌 검사 및 번호 확정을 거친 시스템 사양(`project/index.md`, `system-spec.md`, `REQ-*`, `refs.md`, `_deprecated/`)을 산출하고 `handoff.md`를 통해 AI 개발 도구에 구현 가이드를 전달합니다.
  - **하위 `@loviusc/sa-qa`**: `sa-spec` 프로젝트 디렉토리를 단일 진실 공급원(Single Source of Truth)으로 직접 읽어 `REQ-xxx`까지 추적 가능한 테스트 케이스를 생성하며, 테스트 범위와 최신 사양의 일치를 유지합니다.
- **핵심 연계 기능**:
  - **5대 테스트 분류 + `REG` 회귀 테스트**: `sa-spec` 사양을 기반으로 `UI` / `BIZ` / `FLOW` / `EDGE` / `PERM` 테스트 케이스를 생성하고, `sa-spec`의 공유 API / DB 연관 정보를 반영해 `REG` 회귀 테스트를 자동 태깅합니다(백엔드 전용 `--no-ui` 요구사항은 `UI`를 자동으로 `N/A` 처리).
  - **상위 사양 변경 및 폐기 감지 (`sa-qa diff`)**: `sa-spec` 변경 사항 및 `project/_deprecated/`와 비교하여 노후화된 테스트(`STALE`), 미커버 요구사항(`UNCOVERED`), 폐기된 요구사항(`DEPRECATED`)을 정밀하게 감지합니다.
  - **케이스 저장소와 실행 회차 분리 및 다중 형식 내보내기**: 정적 테스트 케이스(`qa/test-cases/`)와 각 SIT / UAT 실행 회차(`qa/test-runs/`)를 분리 관리하며, 오프라인 대화형 HTML 테스트 보드, CSV(Excel / Jira 호환), A4 PDF 인수 보고서, Markdown 내보내기를 지원합니다.
  - **동일한 5개 언어 및 미니멀 워크스페이스 구조**: `sa-spec`과 동일하게 `ko`, `en`, `zh-TW`, `zh-CN`, `ja`를 지원하며 워크스페이스에 `skills/` 및 `rules/` 폴더를 복제하지 않습니다.

```bash
# 설치 및 기존 sa-spec 워크스페이스 연결
npm install -g @loviusc/sa-qa
mkdir my-qa && cd my-qa
sa-qa init --spec-dir ../my-spec
```

---

## 라이선스

MIT © [lovius](https://github.com/lovius215)
