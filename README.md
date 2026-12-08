# concept-board · 개념 그림 보드

**Claude Code 가 개념을 설명할 때, 그 개념을 그림으로 그려 옆 보드에 띄운다.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Claude Code mod](https://img.shields.io/badge/Claude%20Code-mod-d97757)](#1-claude-code-모드-꼭-필요)
[![Orca plugin](https://img.shields.io/badge/Orca-plugin-6b7280)](#2-orca-플러그인-orca-를-쓸-때만)
![Windows 11](https://img.shields.io/badge/tested-Windows%2011-0078d4)

![왼쪽 터미널에서 Claude Code 에 훅이 위험한 명령을 어떻게 막는지 묻자, 오른쪽 보드에 그 흐름이 손그림 다이어그램으로 뜬다](docs/media/hero.gif)

<sub>위 화면의 세션 · 질문 · 그림은 모두 꾸민 예시다. 왼쪽 터미널은 연출이고, 오른쪽 보드는 실제 웹 보드가 그 그림 파일을 받아 그린 것이다.</sub>

> **English.** A Claude Code mod plus a board. When a session explains a concept, the mod makes the agent submit a small diagram (boxes, arrows, and a card for each real part such as a tool, hook or file), and the board shows it next to your terminal within seconds. Every session's diagrams are collected in one place. Inside [Orca](https://github.com/stablyai/orca) the board is a sidebar panel; anywhere else it is a local web page on `http://127.0.0.1:47615/` that follows the session you are looking at. The UI and the model prompts are Korean only. Tested on Windows 11 only.

## 왜 만들었나

Claude Code 세션을 여러 개 동시에 돌리면, 세션마다 "이 훅은 언제 돌지?", "이 도구는 누가 부르지?" 같은 설명을 글로 듣게 된다. 글로만 들은 설명은 잘 와닿지 않아서 "다시 쉽게 설명해 줘"를 자주 되묻게 되고, 다른 세션에 다녀오면 무엇을 들었는지 잊는다.

개념 보드는 이 둘을 노린다.

- **설명을 그림으로 받는다.** 개념을 묻는 질문이면 그 턴에 그림이 반드시 나온다. 에이전트가 그림을 내지 않으면 답을 읽고 대신 그린다.
- **그림이 한곳에 쌓인다.** 모든 세션의 그림이 세션별로 모이고, 되물었던 그림은 따로 모인다. 그림 속 부품(도구 · 훅 · 파일 …)마다 무엇이고 어디 있고 누가 부르는지 설명 카드가 붙는다.

## 기능

### 흐름 재생

"흐름 재생"을 누르면 화살표 순서대로 한 단계씩 밝히고, 지나온 상자에서 점이 흘러 들어온다. 그림 아래에 그 단계의 설명이 나온다.

![흐름 재생: 번호 순서대로 상자가 하나씩 밝아지고 화살표 위로 점이 흐른다](docs/media/flow.gif)

### 늘 보이는 부품 목록

그림 옆에 상자마다 흐름 순서 번호와 한 줄 정체가 늘 보인다. 줄을 누르면 그 자리에서 펼쳐져 받는 곳 · 넘기는 곳 · 누가 부르나 · 인풋과 아웃풋 · 소속 경로 · 근거가 나오고, 그림에서는 그 상자와 이어진 것만 밝아진다. 같은 부품은 어느 그림에서든 같은 설명 카드를 쓴다.

![부품 목록의 줄을 누르면 펼쳐지고 그림에서 그 상자와 이어진 상자만 밝아진다](docs/media/list.gif)

### 사는 곳별 줄(레인)

상자를 그 부품이 실제로 사는 곳(Claude Code 세션 · 프로그램 · 파일 시스템 · MCP 서버 · Orca …)별 띠로 묶는다. 무엇이 어디서 도는지가 한눈에 보인다.

### 그리기 스타일 세 가지

깔끔 · 손그림 · 칠판 중에서 고른다. 고른 값은 기억한다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/styles-dark.png">
  <img alt="같은 그림을 깔끔 · 손그림 · 칠판 스타일로 나란히 그린 모습. 상자는 사는 곳별 띠로 묶여 있다" src="docs/media/styles-light.png">
</picture>

### 다시 물어본 그림, 추측 표시

"이해가 안 돼", "다시 쉽게" 같은 되묻기 턴의 그림은 **다시 물어본 그림** 표시가 붙고 모아 보기 맨 위에 따로 모인다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/reask-dark.png">
  <img alt="모아 보기 맨 위의 다시 물어본 그림 묶음과 세션별 썸네일" src="docs/media/reask-light.png">
</picture>

에이전트가 그림을 내지 않아 모드가 답을 읽고 **대신 그린 그림**은 제목 옆에 표시가 붙고, 부품은 모두 점선 테두리와 "?" 배지로 "추측"임을 드러낸다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/guess-dark.png">
  <img alt="대신 그린 그림: 제목 옆에 대신 그림 표시, 부품 상자는 점선 테두리에 스킬 ? 배지" src="docs/media/guess-light.png">
</picture>

### 지금 보는 세션 따라가기

웹 보드는 사람이 지금 보고 있는 세션의 최근 그림을 크게 보여 준다. 세션 창을 바꾸거나 그 세션에 질문하면 보드가 따라 바뀐다. 다른 세션에 새 그림이 오면 "새 그림" 표시만 붙는다. 맨 위 줄에서 세션을 고정할 수도 있다.

![세 터미널 창 사이를 옮겨 다니면 오른쪽 보드의 지금 그림이 그 세션 것으로 바뀐다](docs/media/follow.gif)

<sub>창을 옮기는 장면은 연출이다. 보드가 바뀌는 것은 실제 웹 보드가 따라가기 기록을 읽고 바꾼 것이다.</sub>

### 밝은 · 어두운 테마

웹 보드는 시스템 테마를, Orca 패널은 Orca 테마를 따른다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/board-dark.png">
  <img alt="개념 보드 전체 화면" src="docs/media/board-light.png">
</picture>

### 토큰 하루 합계와 절약 모드

보드 맨 위 줄에 개념 보드가 오늘 더 쓴 토큰의 어림(`토큰 ≈N`)이 보인다. 마우스를 올리면 판별 · 대신 그리기 · 그림 데이터로 나눈 풀이가 나온다. 판별과 그림 데이터는 글자 수로 어림한 값이고, 대신 그리기는 모델이 돌려준 실제 값이다.

짧은 지시(질문 표시가 없는 14자 이하), `/` 명령, `!` 셸 명령은 판별하지 않는다. 절약 모드를 켜면 처음 묻는 질문은 판별하지 않고, "이해가 안 돼"처럼 다시 물을 때만 그림을 강제한다. 켜져 있으면 맨 위 줄에 "절약 모드"가 보인다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/usage-dark.png">
  <img alt="보드 맨 위 줄: 그림 5개 · 세션 3개 · 토큰 ≈6.3k · 절약 모드" src="docs/media/usage-light.png">
</picture>

<sub>그림 속 숫자는 꾸민 기록이다.</sub>

## 어떻게 동작하나

아래 그림은 개념 보드가 자기 구조를 자기 렌더러로 그린 것이다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/arch-dark.png">
  <img alt="판별 훅이 세션 에이전트에게 그리라고 하고, 에이전트가 submit_diagram 으로 inbox 폴더에 그림 파일을 쓴다. 안 냈으면 대신 그리기 훅이 쓴다. 웹 보드 서버와 Orca 플러그인이 inbox 를 읽어 잠그고 board 폴더에 모은다" src="docs/media/arch-light.png">
</picture>

1. **내는 쪽 (Claude Code 모드).** 질문이 오면 판별 훅이 "그림이 필요한 질문인가"를 가린다. 필요하면 이번 턴에만 "그림 제출 도구를 불러라" 한 줄을 붙인다. 에이전트는 `submit_diagram` 도구로 그림을 내고, 모드가 형식을 검사해 파일로 쓴다. 턴이 끝났는데 그림이 없으면 대신 그리기 훅이 답을 읽고 그린다.
2. **공용 폴더.** `%USERPROFILE%\.orca-concept-board\inbox\` 에 그림 파일(JSON)이 쌓인다. 형식은 [`docs/format-v1.md`](docs/format-v1.md).
3. **보는 쪽 (Orca 플러그인 또는 웹 보드 서버).** 2초마다 inbox 를 읽어 다시 검사하고 `…\board\` 에 모은 뒤 패널에 알린다. 둘이 함께 돌아도 보드 폴더를 잠그고 쓰므로 그림이 겹치거나 사라지지 않는다.

## 설치

필요한 것: [Claude Code](https://claude.com/claude-code) 2.1.333 이상. 보드는 둘 중 하나 또는 둘 다.

- 웹 보드: [Node.js](https://nodejs.org) 20 이상(`node` 가 PATH 에 있어야 한다, 확인은 26 에서). 따로 설치할 것은 없다(모드에 들어 있다).
- Orca 패널: [Orca](https://github.com/stablyai/orca) 1.4.248 이상.

### 1. Claude Code 모드 (꼭 필요)

```sh
claude plugin install concept-board --marketplace wkdwlgus/concept-board
```

Claude Code 안에서는 이렇게 한다.

```text
/plugin marketplace add wkdwlgus/concept-board
/plugin install concept-board@concept-board
```

설치한 뒤 새로 연 세션부터 동작한다.

### 2. Orca 플러그인 (Orca 를 쓸 때만)

```sh
orca plugin install wkdwlgus/concept-board@orca-plugin
```

처음에는 코드를 돌리는 플러그인이라 `approval_required` 로 멈추고, 받을 권한(`storage:own`, `workspace:read`)과 다시 칠 명령(`--approve <fingerprint>` 가 붙은 것)을 보여 준다. 내용을 확인하고 그 명령을 그대로 다시 친다. 그다음 오른쪽 사이드바나 상태 표시줄의 **개념 보드** 를 누른다.

`@orca-plugin` 은 `orca-plugin/` 폴더만 담은 가지다(Orca 는 저장소 루트의 플러그인만 설치한다).

### 3. 로컬 웹 보드 (Orca 밖에서)

설치할 것이 없다. Orca 밖 세션에서 첫 그림이 나오면 모드가 서버를 띄우고 주소를 알림과 상태 줄에 한 번 보여 준다. 그 주소를 브라우저에서 열어 둔다.

```text
http://127.0.0.1:47615/
```

## 쓰는 법

그냥 평소처럼 묻는다. "이 훅은 언제 돌아?", "MCP 서버 도구는 어떻게 불려?"처럼 개념이나 흐름을 묻는 질문이면 그 턴에 그림이 나온다. 코드를 고치라는 요청처럼 그림이 필요 없는 질문에는 아무것도 붙지 않는다.

| 세션 | 그림이 뜨는 곳 |
|---|---|
| Orca 작업공간 터미널 · 작업공간 채팅 · 봇 채팅 | Orca 패널 |
| 그 밖의 터미널(Windows Terminal 등) · Claude 데스크톱 앱 Code 탭 | 웹 보드 |

- **`/concept-board`** : 웹 보드 서버를 띄우고 주소를 다시 보여 준다.
- **세션 고정** : 웹 보드 맨 위 줄의 고르기에서 세션을 고르면 따라가기를 멈춘다. "지금 보는 세션 따라가기"를 고르면 다시 따라간다.
- **그림 · 부품 탭** : 아래쪽 모아 보기에서 그림을 세션별로, 또는 부품을 종류별로 본다.
- **절약 모드** : Claude Code 의 `/config` 에서 "개념 보드 절약 모드"를 켠다(기본 꺼짐). 다시 물을 때만 그림이 나온다.

## 설정

| 무엇 | 방법 |
|---|---|
| 웹 보드 포트 | 환경 변수 `CONCEPT_BOARD_PORT` (기본 47615). 다른 프로그램이 47615 를 쓰고 있으면 그렇게 하라는 알림이 뜬다 |
| 웹 보드 끄기 | 열린 탭이 없으면 30분 안에 저절로 꺼진다. 바로 끄려면 `curl.exe -X POST -H "Content-Type: application/json" -d "{}" http://127.0.0.1:47615/api/quit` |
| 그리기 스타일 | 보드 오른쪽 위 깔끔 · 손그림 · 칠판 |
| 절약 모드 | `/config` 의 "개념 보드 절약 모드" (모드 설정 `saver`, 기본 꺼짐) |
| 화면 글자 · 모델에게 주는 글 | `orca-plugin/panel/texts.js`, `mod/lib/texts.ts` 한 파일씩에 모여 있다 |

## 자주 묻는 것

**그림은 어디에 저장되나?**
이 컴퓨터의 `%USERPROFILE%\.orca-concept-board\` 아래다. `inbox\` 에 새 그림, `board\` 에 모은 그림과 부품 카드, `focus.json` 에 따라가기 기록, `usage\` 에 날짜별 토큰 기록([형식](docs/format-v1.md) 7절), `web.log` 에 웹 보드 서버 기록이 있다. 플러그인을 지워도 그림은 남는다.

**밖으로 나가는 것이 있나?**
그림은 이 컴퓨터 밖으로 보내지 않는다. 웹 보드는 `127.0.0.1` 에만 묶고, 다른 주소(Host)로 온 요청은 거절한다. 다만 질문마다 작은 모델을 한 번 부른다(짧은 지시 · 명령과 절약 모드에서 처음 묻는 질문은 빼고): 그림이 필요한지 가리는 데 Claude Code 의 `classify`(2.5초 안에 답이 없으면 그 턴은 그리지 않는다)를, 대신 그리기에 Haiku 를 쓴다. 이 호출은 Claude Code 를 거치며 쓰는 사람의 Claude 사용량에 들어간다.

**어떤 세션이 그림을 내나?**
사람이 쓰는 맨 위 세션(위 표의 세션)만 낸다. Orca 워커 · `claude -p` · 하위 에이전트 · 세션이 띄운 `claude` 는 내지 않는다.

**어디서 확인했나?**
Windows 11, Claude Code 2.1.339, Orca 1.4.296, Node.js 26 에서 확인했다. macOS · Linux 는 확인하지 않았다(경로를 `\` 로 잇는 곳이 있어 그대로는 안 될 수 있다). "지금 보는 세션 따라가기"에 쓰는 창 포커스는 곳마다 달랐다.

| 어디서 | 포커스 처음 값 | 창을 오갈 때 | 따라가는 방법 |
|---|---|---|---|
| Windows Terminal | 모름 | 바뀐다(모름 → 잃음 → 얻음) | 포커스 + 질문 |
| Orca 터미널 | 얻음 | 바뀐다 | Orca 패널이 Orca 포커스를 쓴다 |
| Claude 데스크톱 앱 Code 탭 | 모름 | 바뀌지 않는다 | 질문만 |

**영어로 쓸 수 있나?**
아직 아니다. 화면과 모델에게 주는 글이 한국어뿐이다. 두 글 파일(위 설정 표)을 옮기면 된다.

## 잰 값

효과(이해가 더 잘 된다 같은 것)는 재지 않았다. 대조 실험을 한 적이 없다. 아래는 잰 것만이다.

| 무엇 | 값 | 언제 · 어떤 조건 |
|---|---|---|
| 그림 판별 시간 | 평균 1.0~1.1초, 최대 2.6초 (제한 2.5초) | 2026-12-01, 개발 전 확인. 질문 30개로 `classify` 를 부른 시간 |
| 그림을 낸 뒤 보드에 저장되기까지 | 0.4~2.0초 | 2026-12-03, Orca 플러그인. 실제 그림 14장(세션 7곳)의 만든 시각에서 보드 파일이 쓰인 시각까지 |
| 질문에서 보드에 저장되기까지 | 10.3~27.3초 (4번) | 2026-12-03, Orca 의 실제 `claude` 터미널 두 곳. 답을 쓰는 시간이 들어 있다(그림은 답 도중 도구로 낸다) |
| 시험 | 모드 415 + 54, 플러그인 390 + Orca 시험, 웹 보드 51 | 2026-12-08, 모두 통과 |
| 변이 시험 (Stryker) | 판단 코드에서 살아남은 변이 0 | 2026-12-08. 동등 변이는 코드에 이유를 적고 뺐다 |

웹 보드에서 보드에 저장되기까지는 따로 재지 않았다(같은 2초 주기 코드를 쓴다).

## 1인 사용 관찰

<!-- 아직 비워 둔다. 숫자를 넣을 때는 기간 · 세션 수 · 센 방법을 함께 적고, 개수만 적는다(제목 · 내용 · 세션 이름은 적지 않는다). -->

준비 중이다.

## 로드맵

- **Codex** : 같은 그림 형식을 내는 MCP 서버. 형식 검사 모듈(`mod/lib/`)은 `$` 를 몰라서 그대로 감쌀 수 있다.
- **Claude 데스크톱 앱 옆 창(Pane)** : 웹 탭 대신 앱 안에 보드를 띄운다.
- **macOS · Linux** : 경로 결합을 고치고 확인한다.

## 기여

이슈와 풀 리퀘스트를 환영한다. 고치기 전에 아래 시험이 통과하는지 본다.

- 모드: `cd mod && npm ci && npm test`, 변이 시험 `npm run mutate:mod`
- 플러그인: 먼저 `orca plugin types orca-plugin` 로 Orca 타입(`orca-plugin/.orca/`, git 밖)을 만든다. 없으면 시험이 모두 tsconfig 오류로 실패한다. 그다음 `cd orca-plugin-dev && npm ci && npm test`, `npm run typecheck`, 변이 시험 `npm run mutate:plugin`(끝나면 `orca-plugin/stryker-setup-*.js` 를 지운다). Orca 쪽 시험은 저장소 루트에서 `orca plugin test orca-plugin`.
- 웹 보드: Orca 타입이 있어야 한다(위와 같다). `cd web && npm ci && npm test`, `npm run typecheck`, 변이 시험 `npm run mutate:web`. `web/` 나 `orca-plugin/` 을 고쳤으면 `npm run build` 로 `mod/web/` 를 다시 만든다(시험이 빌드 결과와 `mod/web/` 가 같은지 본다).
- README 그림 · GIF: `node docs/media/make/record.mjs <작업 폴더>` 다음 `python docs/media/make/gif.py <작업 폴더> docs/media`. 꾸민 예시는 `docs/media/make/diagrams.json`.

판별 규칙 시험의 예문(`mod/lib/reask-cases.json`)은 실제 문장과 같은 모양으로 꾸민 것이고, 배치 시험의 그림(`orca-plugin-dev/fixtures/layout-cases/`)은 실제 그림의 글을 글자 종류와 길이만 남기고 가린 사본이다.

<details>
<summary>폴더 구조</summary>

- `mod/` : Claude Code 모드(판별 훅, 그림 제출 도구, 대신 그리기 훅, 웹 보드 띄우기, 따라가기 기록). `mod/web/` 는 `web/` 를 빌드한 결과물이다(손대지 않는다).
- `orca-plugin/` : Orca 플러그인(워커 + HTML 패널, rough.js · dagre · Gaegu 부분집합 내장).
- `web/` : 웹 보드 서버 원본. Orca 플러그인의 워커 모듈과 패널을 그대로 쓰고, Orca 요청 · 이벤트 길만 HTTP · SSE 로 바꾼다(`web/static/shim.js`).
- `orca-plugin-dev/` : 플러그인 시험 도구(설치물에 실리지 않게 밖에 둔다).
- `docs/format-v1.md`, `format/fixtures/cases.json` : 두 쪽이 지키는 그림 형식 약속과 공용 시험 사례.
- `docs/2026-12-01-concept-board-design.md` : 설계서.

플러그인 가지 갱신(관리하는 사람용): `git subtree split --prefix orca-plugin -b orca-plugin` 다음 `git push origin orca-plugin`.

</details>

## 라이선스와 함께 쓴 것

MIT ([`LICENSE`](LICENSE)). 패널에 내장한 제3자 파일은 [`orca-plugin/panel/vendor/LICENSES.md`](orca-plugin/panel/vendor/LICENSES.md) 에 있다.

- [rough.js](https://github.com/rough-stuff/rough) (MIT): 손그림 스타일
- [dagre](https://github.com/dagrejs/dagre) (MIT): 상자 배치
- [Gaegu](https://fonts.google.com/specimen/Gaegu) (SIL OFL 1.1): 손글씨 글꼴, 쓰는 글자만 남긴 부분집합
