# concept-board

Claude Code가 개념을 설명하면, 그 내용을 다이어그램으로 만들어 터미널 옆에 표시하는 보드입니다.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Claude Code mod](https://img.shields.io/badge/Claude%20Code-mod-d97757)](#claude-code-모드)
[![Orca plugin](https://img.shields.io/badge/Orca-plugin-6b7280)](#orca-플러그인)
![Windows 11](https://img.shields.io/badge/tested-Windows%2011-0078d4)

[English](README.md) | 한국어

![왼쪽 터미널에서 Claude Code에 훅이 위험한 명령을 어떻게 막는지 묻자, 오른쪽 보드에 그 흐름이 손그림으로 뜨는 모습](docs/media/hero.gif)

<sub>README에 나오는 세션, 질문, 터미널은 가상의 예시이며, 보드는 실제 웹 보드 화면입니다.</sub>

## 만든 이유

Claude Code에게 개념을 물으면 답은 글로만 옵니다. 흐름이나 구조는 글로 읽어서는 잘 와닿지 않아서, 저는 "다시 쉽게 설명해 줘"라고 자주 물었습니다. 게다가 세션을 여러 개 동시에 쓰다 보니, 다른 세션에 다녀오면 방금 들은 설명도 잊곤 했습니다.

그래서 설명마다 그림이 함께 뜨고, 모든 세션의 그림이 한곳에 모이도록 만들었습니다.

에이전트가 그림을 제출하지 않으면 모드가 답변을 바탕으로 그림을 생성하도록 했습니다.

## 기능

### 흐름 재생

"▶ 흐름 재생"을 누르면 화살표 순서대로 상자가 하나씩 밝아지고, 그림 아래에 그 단계의 설명이 나옵니다.

![흐름 재생 중 번호 순서대로 상자가 강조되고 화살표를 따라 점이 움직입니다](docs/media/flow.gif)

### 구성 요소 설명 카드

그림의 상자 하나는 도구, 훅, 스크립트, 파일 같은 구성 요소 하나입니다. 그림 옆 목록에는 각 상자의 단계 번호와 한 줄 설명이 표시됩니다. 항목을 선택하면 상세 정보가 펼쳐집니다.

- 데이터를 주고받는 구성 요소
- 호출 주체
- 입력과 출력
- 파일 또는 구성 요소 경로
- 설명의 근거

한 줄 설명이 말줄임표로 잘린 상자에 마우스를 약 0.3초 올려 두면 전체 문장이 보입니다.

목록에서 항목을 펼치면 해당 상자와 연결된 상자가 강조됩니다. 같은 구성 요소가 다른 그림에 나오면 설명 카드도 공유합니다.

![목록에서 항목을 펼치면 해당 상자와 연결된 상자가 강조됩니다](docs/media/list.gif)

### 용어 풀이

그림을 제출할 때 `terms`에 기술 용어와 쉬운 뜻을 붙일 수 있습니다. 상자 속 점선 밑줄에 마우스를 올리면 뜻이 뜹니다. **용어** 탭은 모든 세션에서 나온 용어의 최신 뜻과 출처 그림을 모아 보여 줍니다. **알아요**를 누르면 해당 용어의 밑줄과 말풍선이 사라지고 다시 누르면 돌아옵니다.

### 실행 환경별 레인과 표시 스타일

다이어그램의 상자는 실행 환경이나 소속에 따라 레인으로 묶입니다. 각 레인에는 Claude Code 세션, 별도 프로그램, 파일 시스템, MCP 서버, Orca 등의 이름이 표시됩니다. 보드 오른쪽 위에서 깔끔, 손그림, 칠판 스타일 중 하나를 선택할 수 있습니다. 선택한 스타일은 저장됩니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/styles-dark.png">
  <img alt="같은 다이어그램을 깔끔, 손그림, 칠판 스타일로 표시한 예시. 상자는 실행 환경이나 소속에 따라 레인으로 묶입니다" src="docs/media/styles-light.png">
</picture>

### 재설명 요청

"이해가 안 돼"나 "다시 쉽게"처럼 재설명을 요청하면 해당 그림에 "다시 물어본 그림" 표시가 붙습니다. 다시 보고 싶은 설명은 아래 "모아 보기"의 첫 번째 그룹에서 찾을 수 있습니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/reask-dark.png">
  <img alt="모아 보기의 첫 번째 그룹에 표시되는 재설명 요청 그림과 세션별 썸네일" src="docs/media/reask-light.png">
</picture>

### 대체 생성

턴이 끝날 때까지 그림 제출이 없으면 모드가 답변을 바탕으로 Haiku에서 그림을 생성합니다. 대체 생성한 그림에는 제목 옆에 "대신 그림" 배지가 붙습니다. 각 상자의 점선 테두리와 "?" 배지는 답변을 바탕으로 추정한 내용임을 표시합니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/guess-dark.png">
  <img alt="대체 생성한 그림에는 제목 옆에 ‘대신 그림’ 배지가 있고, 상자마다 점선 테두리와 ‘?’ 배지가 있습니다" src="docs/media/guess-light.png">
</picture>

### 지금 보는 세션 따라가기

터미널 창을 전환하면 웹 보드에 활성 세션의 최신 그림이 표시됩니다. 다른 세션에 새 그림이 추가되면 해당 세션에 "새 그림" 배지가 붙습니다. 특정 세션을 계속 보려면 상단 메뉴에서 "고정: (세션 이름)"을 선택합니다.

![세 터미널 창을 전환할 때 웹 보드에 활성 세션의 그림이 표시됩니다](docs/media/follow.gif)

### 밝은 테마와 어두운 테마

웹 보드는 시스템 테마를, Orca 패널은 Orca 테마를 따릅니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/board-dark.png">
  <img alt="개념 보드 전체 화면" src="docs/media/board-light.png">
</picture>

### 토큰 사용량과 절약 모드

보드 상단 표시줄의 `토큰 ≈6.3k`는 개념 보드가 오늘 추가로 사용한 토큰의 추정치입니다. 마우스를 올리면 항목별 사용량이 표시됩니다.

- 판별. 작은 모델로 그림이 필요한지 확인하며, 토큰 수는 글자 수를 기준으로 추정합니다.
- 대체 생성(화면에는 "대신 그리기"로 표시). 모델이 반환한 토큰 사용량을 기록합니다.
- 그림 데이터. 에이전트가 제출한 그림 데이터의 토큰 수를 글자 수를 기준으로 추정합니다.

작은 모델에 보내는 질문 본문은 약 1,000토큰으로 제한합니다. 더 긴 입력은 앞부분과 뒷부분만 남기며, 붙여 넣은 텍스트 뒤에 있는 질문을 보존하도록 뒷부분에 더 많은 토큰을 할당합니다. 판별 사용량은 모델에 전송한 본문과 분류 레이블을 기준으로 추정합니다.

`/` 명령, `!` 셸 명령, 그리고 물음표나 "왜", "어떻게" 같은 질문을 나타내는 단어가 없는 14자 이하의 짧은 지시는 판별하지 않습니다. 절약 모드를 켜면 처음 묻는 질문도 판별하지 않고, 재설명 요청에만 그림 제출을 요구합니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/usage-dark.png">
  <img alt="보드 맨 위 줄: 그림 5개, 세션 3개, 토큰 ≈6.3k, 절약 모드" src="docs/media/usage-light.png">
</picture>

## 동작 방식

아래 그림은 개념 보드가 자기 구조를 직접 그린 것입니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/arch-dark.png">
  <img alt="판별 훅이 그림 제출을 요청하면 에이전트가 submit_diagram으로 inbox에 그림을 저장합니다. 제출이 없으면 대체 생성 훅이 그림을 저장합니다. 웹 보드와 Orca 플러그인은 inbox의 그림을 board 폴더에 저장합니다" src="docs/media/arch-light.png">
</picture>

1. Claude Code 모드가 질문을 받으면 `classify`로 그림이 필요한지 판별합니다. 그림이 필요하다고 판별되면 해당 턴에만 그림 제출 도구(`submit_diagram`)를 호출하도록 지시합니다. 제출된 그림은 형식을 검증한 뒤 파일로 저장합니다. 제출 없이 턴이 끝나면 답변을 바탕으로 그림을 생성합니다.
2. 그림 파일(JSON)은 `%USERPROFILE%\.orca-concept-board\inbox\`에 저장됩니다. 파일 형식은 [`docs/format-v2.md`](docs/format-v2.md)에 있습니다.
3. Orca 플러그인이나 웹 보드 서버가 2초마다 이 폴더에 새 파일이 있는지 확인합니다. 파일을 다시 검증해 `board\`에 저장한 뒤 화면을 갱신합니다. 저장할 때 보드 폴더에 잠금을 사용해 두 보드를 함께 실행해도 중복 저장과 데이터 손실을 방지합니다.

## 설치

요구 사항

- [Claude Code](https://claude.com/claude-code) 2.1.333 이상
- 웹 보드를 쓰려면 [Node.js](https://nodejs.org) 20 이상. `node`가 `PATH`에 있어야 합니다(Node.js 26에서 확인).
- Orca 패널을 쓰려면 [Orca](https://github.com/stablyai/orca) 1.4.248 이상

보드는 웹 보드와 Orca 패널 중 하나만 있어도 되고, 둘 다 써도 됩니다.

### Claude Code 모드

Orca 패널과 웹 보드 모두 Claude Code 모드가 필요합니다.

```sh
claude plugin marketplace add wkdwlgus/concept-board
claude plugin install concept-board@concept-board
```

설치 과정에서 "userConfig option not yet set"이 나오면 절약 모드 설정이 비어 있다는 뜻이고, 그대로 두면 꺼진 상태로 동작합니다. 새로 여는 세션부터 적용됩니다.

### Orca 플러그인

Orca를 쓸 때만 설치합니다.

```sh
orca plugin install wkdwlgus/concept-board@orca-plugin
```

코드를 실행하는 플러그인이라 처음에는 `approval_required`로 멈추고, 요청하는 권한(`storage:own`, `workspace:read`)과 `--approve <fingerprint>`가 붙은 명령을 보여 줍니다. 내용을 확인한 뒤 그 명령을 그대로 다시 실행하고, 오른쪽 사이드바나 상태 표시줄의 "개념 보드"를 누르면 됩니다.

`@orca-plugin`은 `orca-plugin/` 폴더만 담은 브랜치입니다. Orca는 저장소 루트에 있는 플러그인만 설치하기 때문에 따로 나눠 두었습니다.

### 웹 보드

따로 설치하지 않습니다. Orca 밖의 세션에서 첫 그림이 나오면 모드가 서버를 시작하고, 주소를 알림과 상태 표시줄에 한 번 보여 줍니다. 이 주소를 브라우저에 열어 두면 됩니다.

```text
http://127.0.0.1:47615/
```

## 사용법

평소처럼 물으면 됩니다. "이 훅은 언제 실행돼?"나 "MCP 서버 도구는 어떻게 호출돼?"처럼 개념이나 흐름을 묻는 질문에는 그림이 함께 나오고, 코드 수정 요청에는 그림이 추가되지 않습니다.

| 세션 | 그림이 표시되는 보드 |
|---|---|
| Orca 작업공간의 터미널, 작업공간 채팅, 봇 채팅 | Orca 패널 |
| 그 밖의 터미널(Windows Terminal 등), Claude 데스크톱 앱의 Code 탭 | 웹 보드 |

- `/concept-board`를 실행하면 웹 보드 서버를 시작하고 주소를 다시 보여 줍니다.
- 웹 보드 맨 위 목록에서 "고정: (세션 이름)"을 고르면 그 세션만 보여 주고, "지금 보는 세션 따라가기"를 고르면 활성 세션에 맞춰 갱신합니다.
- 아래쪽 "모아 보기"의 "그림" 탭은 그림을 세션별로, "부품" 탭은 구성 요소를 종류별로 모아 보여 줍니다.
- 절약 모드는 Claude Code의 `/config`에서 "개념 보드 절약 모드"를 켜면 됩니다. 기본은 꺼져 있습니다.

## 설정

| 항목 | 방법 |
|---|---|
| 웹 보드 포트 | 환경 변수 `CONCEPT_BOARD_PORT`(기본 47615). 47615를 다른 프로그램이 쓰고 있으면 알림으로 알려 줍니다 |
| 웹 보드 끄기 | 열린 탭이 없으면 30분 안에 저절로 꺼집니다. 바로 끄려면 `curl.exe -X POST -H "Content-Type: application/json" -d "{}" http://127.0.0.1:47615/api/quit` |
| 표시 스타일 | 보드 오른쪽 위에서 깔끔, 손그림, 칠판 중 하나 |
| 절약 모드 | `/config`의 "개념 보드 절약 모드"(설정 이름 `saver`, 기본 꺼짐) |
| UI 문구와 모델 지시문 | 대부분 `orca-plugin/panel/texts.js`와 `mod/lib/texts.ts`에 있습니다 |

## 자주 묻는 질문

### 그림은 어디에 저장되나요?

모두 이 컴퓨터의 `%USERPROFILE%\.orca-concept-board\` 아래에 있습니다.

- `inbox\`: 새로 제출된 그림
- `board\`: 저장된 그림과 구성 요소 설명 카드
- `focus.json`: 마지막으로 활성화된 세션 기록
- `usage\`: 날짜별 토큰 사용량([형식](docs/format-v1.md) 7절)
- `web.log`: 웹 보드 서버 로그

플러그인을 지워도 그림은 남습니다.

### 외부로 전송하는 데이터가 있나요?

그림은 이 컴퓨터 밖으로 보내지 않습니다. 웹 보드는 `127.0.0.1`에서만 열리고, 다른 `Host` 헤더로 들어온 요청은 거부합니다.

모델 호출은 있습니다. 질문마다 Claude Code의 `classify`로 그림이 필요한지 한 번 묻고(2.5초 안에 답이 없으면 그 턴은 그리지 않습니다), 대체 생성에는 Haiku를 사용합니다. 짧은 지시와 명령, 절약 모드에서 처음 묻는 질문에는 `classify`를 부르지 않습니다. 이 호출은 Claude Code를 통해 이루어지며 사용자의 Claude 사용량에 포함됩니다.

### 어떤 세션에서 그림이 나오나요?

사용자가 직접 입력하는 세션(위 사용법 표의 세션)에서만 나옵니다. Orca 워커, `claude -p`, 하위 에이전트, 세션에서 시작한 `claude` 프로세스에서는 나오지 않습니다.

### 어떤 환경에서 확인했나요?

Windows 11, Claude Code 2.1.339, Orca 1.4.296, Node.js 26에서 확인했습니다. macOS와 Linux는 아직 확인하지 않았고, 경로를 `\`로 잇는 코드가 있어서 그대로는 동작하지 않을 수 있습니다.

"지금 보는 세션 따라가기"는 창 포커스 신호를 사용합니다. 신호는 앱마다 다르게 전달됩니다.

| 앱 | 초기 포커스 상태 | 창 전환 시 상태 | 세션 추적 기준 |
|---|---|---|---|
| Windows Terminal | 알 수 없음 | 변경(알 수 없음 → 포커스 해제 → 포커스 획득) | 포커스와 프롬프트 |
| Orca 터미널 | 포커스 획득 | 변경 | Orca 포커스 |
| Claude 데스크톱 앱의 Code 탭 | 알 수 없음 | 변경 없음 | 프롬프트 |

### 영어로 쓸 수 있나요?

아직은 한국어만 됩니다. UI 문구와 모델 지시문은 대부분 위 설정 표의 두 파일에 있지만, 웹 보드 상단 표시줄(`web/static/shim.js`), 재설명 요청 감지 규칙(`mod/lib/reask.ts`), 웹 보드 알림(`mod/lib/web.ts`)에도 한국어가 들어 있습니다. 영어로 쓰려면 이 파일들까지 함께 고쳐야 합니다.

## 성능 측정 및 테스트

아래 표는 지연 시간 측정값과 테스트 결과를 정리합니다. 이해도에 미치는 영향은 비교 실험으로 평가하지 않았습니다.

| 항목 | 결과 | 날짜 및 조건 |
|---|---|---|
| 그림 필요 여부 판별 지연 시간 | 평균 1.0~1.1초, 최대 2.6초(제한 2.5초) | 2026-12-01, 개발 전 질문 30개로 `classify` 호출 시간을 측정했습니다 |
| 그림 제출부터 보드 저장까지 | 0.4~2.0초 | 2026-12-03, Orca 플러그인. 실제 그림 14장(세션 7개)의 생성 시각과 보드 저장 시각의 차이를 측정했습니다 |
| 질문 입력부터 보드 저장까지 | 10.3~27.3초(4회) | 2026-12-03, Orca 안의 실제 `claude` 터미널 세션 2개. 응답 생성 도중 그림 제출 도구를 호출하기까지 걸린 시간을 포함합니다 |
| 테스트 | 모드 415 + 54, 플러그인 390 + Orca 테스트, 웹 보드 51 | 2026-12-08, 모두 통과 |
| 변이 테스트(Stryker) | 판정 로직의 생존 변이 0개 | 2026-12-08. 동등 변이는 코드에 근거를 기록하고 제외했습니다 |

웹 보드는 같은 2초 폴링 주기를 사용합니다. 웹 보드의 저장 지연 시간은 별도로 측정하지 않았습니다.

## 단일 사용자 관찰 기록

2026-12-02부터 2026-12-09까지 한 사람이 사용한 기록입니다. 2026-12-09 17:35:05 한국 표준시(UTC+09:00)에 보드를 집계했습니다.

| 항목 | 집계 |
|---|---:|
| 저장된 그림 | 116장 |
| 그림이 한 장 이상 있는 날 | 6일 |
| 그림이 한 장 이상 있는 세션 | 11개 |
| 에이전트가 제출한 그림 | 112장 (97%) |
| 대체 생성한 그림 | 4장 (3%) |
| 재설명 요청으로 표시된 그림 | 25장 (22%) |
| 그림당 상자 수 | 평균 6.8개 |
| 저장된 구성 요소 카드 | 156개 |

저장된 그림의 생성 날짜(한국 표준시)와 세션 값을 각각 중복 없이 셌습니다. 구성 요소 카드는 집계 시점에 보드에 저장된 개수입니다.

## 앞으로 할 일

- Codex 지원: 같은 형식으로 그림을 제출하는 MCP 서버를 추가합니다. Claude Code API(`$`)에 의존하지 않는 검증 모듈(`mod/lib/`)을 재사용할 수 있습니다.
- Claude 데스크톱 앱의 사이드 패널에 보드를 추가합니다.
- macOS와 Linux: 경로 처리를 수정하고 동작을 검증합니다.
- UI와 모델 지시문에 영어를 지원합니다.

## 기여

이슈와 Pull Request 모두 환영합니다. 변경한 뒤에는 아래 테스트가 통과하는지 확인해 주세요.

- 모드: `cd mod && npm ci && npm test`, 변이 테스트는 `npm run mutate:mod`
- 플러그인: 먼저 `orca plugin types orca-plugin`으로 Orca 타입 정의(`orca-plugin/.orca/`, Git 추적 제외)를 생성합니다. 타입 정의가 없으면 모든 테스트가 tsconfig 오류로 실패합니다. 그다음 `cd orca-plugin-dev && npm ci && npm test`와 `npm run typecheck`를 실행하고, 변이 테스트는 `npm run mutate:plugin`입니다(끝나면 `orca-plugin/stryker-setup-*.js`를 지웁니다). Orca 자체 테스트는 저장소 루트에서 `orca plugin test orca-plugin`으로 실행합니다.
- 웹 보드: 위의 Orca 타입이 필요합니다. `cd web && npm ci && npm test`와 `npm run typecheck`, 변이 테스트는 `npm run mutate:web`입니다. `web/`이나 `orca-plugin/`을 고쳤다면 `npm run build`로 `mod/web/`을 다시 만듭니다. 테스트가 빌드 결과와 `mod/web/`이 같은지 확인합니다.
- README 그림과 GIF: `node docs/media/make/record.mjs <작업 폴더>`를 실행한 다음 `python docs/media/make/gif.py <작업 폴더> docs/media`를 실행합니다. 가상의 예시 데이터는 `docs/media/make/diagrams.json`에 있습니다.

판별 규칙 테스트의 예문(`mod/lib/reask-cases.json`, `mod/lib/skip-cases.json`)은 실제 입력 패턴을 참고해 만든 가상 예시입니다. 레이아웃 테스트 데이터(`orca-plugin-dev/fixtures/layout-cases/`)은 실제 그림의 텍스트를 마스킹한 사본으로, 문자 유형과 길이만 보존합니다.

<details>
<summary>폴더 구조</summary>

- `mod/`: Claude Code 모드. 판별 훅, 그림 제출 도구, 대체 생성 훅, 웹 보드 실행 로직, 세션 추적 기록이 들어 있습니다. `mod/web/`은 `web/`을 빌드한 결과물이라 직접 고치지 않습니다.
- `orca-plugin/`: Orca 플러그인. 워커와 HTML 패널, 패널에 번들된 rough.js, dagre, Gaegu 글꼴 서브셋으로 구성됩니다.
- `web/`: 웹 보드 서버 소스. Orca 플러그인의 워커 모듈과 패널을 그대로 쓰고, Orca와 주고받던 요청과 이벤트만 HTTP와 SSE로 바꿉니다(`web/static/shim.js`).
- `orca-plugin-dev/`: 플러그인 배포본에서 제외되는 개발 및 테스트 도구입니다.
- `docs/format-v2.md`, `format/fixtures/cases.json`: 모드와 보드가 공유하는 그림 파일 명세와 테스트 케이스
- `docs/2026-12-01-concept-board-design.md`: 설계 문서

플러그인 브랜치 갱신(관리자용): `git subtree split --prefix orca-plugin -b orca-plugin` 다음 `git push origin orca-plugin`.

</details>

## 라이선스

MIT([`LICENSE`](LICENSE))입니다. 패널에 번들된 서드파티 파일의 라이선스는 [`orca-plugin/panel/vendor/LICENSES.md`](orca-plugin/panel/vendor/LICENSES.md)에 있습니다.

- [rough.js](https://github.com/rough-stuff/rough) (MIT): 손그림 스타일
- [dagre](https://github.com/dagrejs/dagre) (MIT): 다이어그램 레이아웃
- [Gaegu](https://fonts.google.com/specimen/Gaegu) (SIL OFL 1.1): 손글씨 글꼴 서브셋
