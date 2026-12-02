# sa-spec - 시스템 분석 AI 워크스페이스

[![npm version](https://img.shields.io/npm/v/@loviusc/sa-spec.svg)](https://www.npmjs.com/package/@loviusc/sa-spec)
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

> **예제 프로젝트**: [`examples/basic-login/`](examples/basic-login/)에서 승인 완료된 요구사항(`REQ-001-user-login`), 충돌 초안(`passwordless-login`), [`CONFLICT-DEMO.md`](examples/basic-login/CONFLICT-DEMO.md)를 확인할 수 있으며, `sa-spec check --strict` 및 `sa-spec impact --json`을 바로 실행해 볼 수 있습니다.

일상 작업에서 터미널에는 **`sa-spec init`** 과 **`sa-spec upgrade`** 두 가지만 필요하며, 나머지는 AI Chat에서 아래 **6개 단축키**로 실행합니다:

| 표준 명령어 | 별칭 | 단계 | 설명 |
|---|---|---|---|
| `spec:init` | `sci` | 초기화 | `AGENTS.md`와 CLI 내장 규범(`sa-spec instructions init`)을 로드하고 프로젝트 언어를 확정합니다. |
| `spec:propose` | `scp` | 제안 및 수정 | 신규 요구사항 제안 또는 기존 `REQ-xxx` 수정(브랜치 생성·push·리스크 사전 점검 자동 실행). |
| `spec:analyze` | `sca` | 분석 및 초안 작성 | `impact` / `riskMap`으로 충돌 여부를 검사하고 SRS, UML, OpenAPI, DB Schema 초안을 작성합니다. |
| `spec:commit` | `scc` | 확인 및 보관 | 승인된 버전을 아카이빙하고 메인 브랜치 자동 병합·push·feature 브랜치 삭제를 수행합니다. |
| `spec:pdf` | `spd` | PDF 내보내기 | 지정한 `.md` 파일이나 요구사항 폴더(`REQ-001` 등)를 PDF 사양서로 변환합니다. |
| `spec:map` | `spm` | 연관·리스크 재점검 | 평소 `scp`/`sca`/`scc`에서 자동 실행되며, 채팅에서 `spm`을 호출해 1-hop/2-hop 영향을 재점검·수정할 수 있습니다. |

보관된 각 요구사항은 독립적이고 완전한 폴더로 구성됩니다:

```text
project/
  REQ-001-login/
    srs.md           # 소프트웨어 요구사항 명세서 (SRS)
    uml/
      sequence.puml  # 독립 PlantUML 다이어그램 (파일당 1개 다이어그램 원칙)
    openapi.yaml     # OpenAPI 3.0 사양 초안
    db-schema.md     # 데이터베이스 스키마 및 마이그레이션 정의
    handoff.md       # AI 개발 도구 인수인계 요약 (OpenSpec / Claude Code 진입점)
    history.md       # 버전 이력 및 설계 결정 감사 로그
```

---

## 설계 철학

```text
sa-spec이 요구사항과 경계를 명확히 정의하고, AI 개발 도구가 올바르게 구현합니다.
```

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
| `sa-spec instructions [stage] [--with-rules] [--json]` | 현재 워크스페이스 상태, 언어 지시문 및 단계별 내장 분석 규범을 출력합니다(`init` / `propose` / `analyze` / `commit` / `pdf` / `map`). |
| `sa-spec rules [name\|all] [--list] [--json]` | 패키지에 내장된 보조 규칙 문서를 조회하거나 목록을 출력합니다. |
| `sa-spec templates [name] [--lang <code>] [--list] [--json]` | 프로젝트 언어 또는 `--lang`에 맞춰 현지화된 문서 및 PlantUML 템플릿을 조회합니다. |
| `sa-spec pdf <target> [--split] [--html] [--output out.pdf] [--browser <path>] [--online-uml \| --no-uml-render]` | 지정한 `.md` 또는 요구사항(`REQ-001`)을 PDF로 변환합니다(`--html`로 브라우저 없는 독립 HTML 출력 지원, 기본값은 로컬 `plantuml`만 사용). |
| `sa-spec impact [--json]` | `project/`를 스캔해 요구사항 간 API / DB 영향 매트릭스와 중복 충돌 후보를 경량 출력합니다(`instructions analyze`에도 자동 포함). |
| `sa-spec map [--focus <REQ-001\|table\|api>] [--puml] [--html] [--output <path>] [--json]` | 요구사항 간 **연관·리스크 마인드맵**을 생성합니다(1-hop 직접 영향, 2-hop 연쇄 폭발 반경, HIGH/MEDIUM/LOW 위험 등급, PlantUML `@startmindmap` 및 오프라인 대화형 HTML 지원; `new`/`revise`/`instructions analyze`에서 자동 점검). |
| `sa-spec reindex` | `project/REQ-*`를 스캔하고 SRS 제목·요약을 추출해 `project/index.md`를 동적으로 재구축합니다. |
| `sa-spec check [--strict] [--json] [--allow-multi-req]` | 필수 파일, 중복 번호, 문서 간 정합성, OpenAPI YAML 구조, 산출물 무결성을 검증합니다(`--json`으로 구조화된 수정 힌트 출력, `--strict`는 버전 불일치·구버전 `skills/`/`rules/`·다중 `REQ-*` 동시 수정도 실패 처리하며 `--allow-multi-req`로 허용 가능). |
| `sa-spec hooks [install\|remove\|status] [--force]` | 커밋 전 `sa-spec check --strict`를 자동 실행하는 Git `pre-commit` hook을 설치·제거·조회합니다(기존 커스텀 hook 보호). |
| `sa-spec status` | 요구사항 및 시스템 사양 현황을 확인합니다. |
| `sa-spec doctor` | 워크스페이스 무결성 및 필수 의존 파일을 진단합니다. |

</details>

> **CLI 결정적 보장 vs. AI 가이드라인**: CLI는 파일 구조, 번호 유일성, 인덱스 동기화, OpenAPI/YAML/PlantUML 구문 검사, 문서 간 정합성, 승인 완료 플레이스홀더 차단, 범위 잠금을 결정적으로 강제합니다. 비즈니스 의미 충돌 분석(`sa-spec impact` / `riskMap`으로 선별), 이중 체크리스트, 그리고 **리스크 임계값 Subagent 리뷰**(LOW는 메인 대화에서 직접 점검, HIGH 또는 연관 요구사항 3개 이상일 때만 읽기 전용 Subagent 1개 투입)는 AI 워크플로 규범으로 작동합니다.

---

## 팀 협업 및 Git-Flow (지연 바인딩 아키텍처)

팀 내 동시 병렬 개발 시 발생하는 "일련번호 충돌" 및 "Git 머지 컨플릭트"를 해결하기 위해 **Feature Branch 격리 + 지연 바인딩(Late-Binding ID)** 방식을 적용했습니다:

```mermaid
flowchart TD
    Init["1. init (sci)<br/>언어 고정 + Git 초기화 + hooks 설치"] --> Choice{"신규 요구사항 or 기존 요구사항 수정?"}

    Choice -- "신규 (scp)" --> New["sa-spec new --name &lt;slug&gt; --branch [--no-ui]<br/>feat/&lt;slug&gt; 전환 &amp; remote 자동 push<br/>project/&lt;slug&gt;/ ({{REQ_ID}}) 생성<br/>[연관·리스크 사전 점검] 자동 실행"]
    Choice -- "기존 REQ 수정 (scp / revise)" --> Revise["sa-spec revise --id REQ-xxx<br/>최신 메인에서 feat/REQ-xxx-&lt;slug&gt; 분기 &amp; push<br/>상태를 확인 대기 로 초기화<br/>[1-hop/2-hop 폭발 반경 점검] 자동 실행"]

    New --> Analyze
    Revise --> Analyze

    Analyze["2. analyze (sca)<br/>git fetch로 메인 기준선 동기화<br/>impactIndex + riskMap으로 관련 REQ-* 선별"] --> Conflict{"충돌 발견?"}

    Conflict -- "있음" --> Stop["설계 산출물 생성 중단<br/>충돌 원인 + 최대 3개 확인 질문 제시"]
    Stop -- "사용자 답변 후" --> Analyze

    Conflict -- "없음" --> Draft["승인 대기 초안 생성<br/>srs / uml/* / openapi / db-schema / handoff / history<br/>+ system-spec 제안 + 이중 체크리스트"]

    Draft --> RiskGate{"리스크 임계값 검토<br/>(sa-spec map 판정)"}
    RiskGate -- "LOW 리스크 / 독립" --> SelfReview["메인 대화에서 자체 검토<br/>(Subagent 미사용으로 토큰 절약)"]
    RiskGate -- "HIGH 리스크 또는 연관 ≥ 3" --> SubReview["읽기 전용 Subagent 1개 실행<br/>연관 REQ-* 와 초안만 교차 검증"]

    SelfReview --> Check
    SubReview --> Check

    Check["3. sa-spec check --strict<br/>필수 파일·단일 파일 단일 다이어그램·OpenAPI/YAML<br/>문서 간 정합성·승인 시 TBD 차단 검증<br/>(언제든 spm 으로 영향 재점검 가능)"]

    Check --> Commit["4. commit (scc)<br/>사용자 승인 후 승인됨 으로 변경<br/>sa-spec finalize --name &lt;slug|REQ-xxx&gt; 실행"]

    Commit --> Finalize["브랜치 선행 push &amp; remote fetch<br/>신규는 최신 REQ-xxx 채번 / 수정은 기존 REQ-xxx 유지<br/>index.md &amp; mindmap.puml 갱신"]

    Finalize --> Merge{"기본 auto-merge<br/>(또는 --pr / 메인 브랜치 보호)"}
    Merge -- "병합 &amp; push 성공" --> Clean["main/master 병합 &amp; push<br/>로컬·원격 feature 브랜치 자동 삭제"]
    Merge -- "메인 보호 / 오프라인 / --pr" --> Keep["로컬 메인 안전 복구<br/>PR용 feature 브랜치 유지"]

    Clean --> Next["5. 개발 인계 / 내보내기<br/>Coding Agent는 handoff.md 우선 읽기<br/>또는 sa-spec pdf / sa-spec map --html"]
```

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

## 라이선스

MIT © [lovius](https://github.com/lovius215)
