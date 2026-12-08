# concept-board

Claude Code가 개념을 설명하면, 그 내용을 그림으로 그려 옆에 띄워 주는 보드입니다.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Claude Code mod](https://img.shields.io/badge/Claude%20Code-mod-d97757)](#claude-code-모드)
[![Orca plugin](https://img.shields.io/badge/Orca-plugin-6b7280)](#orca-플러그인)
![Windows 11](https://img.shields.io/badge/tested-Windows%2011-0078d4)

![왼쪽 터미널에서 Claude Code에 훅이 위험한 명령을 어떻게 막는지 묻자, 오른쪽 보드에 그 흐름이 손그림으로 뜨는 모습](docs/media/hero.gif)

<sub>README에 나오는 세션, 질문, 터미널은 꾸민 예시이고, 보드는 실제 웹 보드 화면입니다.</sub>

> **In English:** concept-board draws what Claude Code explains. When you ask a session how something works, the agent also submits a small diagram, and the board shows it next to your terminal. Diagrams from all your sessions stay in one place. The board is a sidebar panel in [Orca](https://github.com/stablyai/orca), or a local web page at `http://127.0.0.1:47615/` that follows the session you're looking at. The UI is Korean only, and it has only been tested on Windows 11.

## 만든 이유

Claude Code에게 개념을 물으면 답은 글로만 옵니다. 흐름이나 구조는 글로 읽어서는 잘 와닿지 않아서, 저는 "다시 쉽게 설명해 줘"를 자주 쳤습니다. 게다가 세션을 여러 개 동시에 쓰다 보니, 다른 세션에 다녀오면 방금 들은 설명도 잊곤 했습니다.

그래서 설명마다 그림이 함께 뜨고, 모든 세션의 그림이 한곳에 모이도록 만들었습니다.

에이전트가 그림을 빼먹을 때도 있어서, 그럴 때는 답을 읽고 대신 그리게 했습니다.

## 기능

### 흐름 재생

"▶ 흐름 재생"을 누르면 화살표 순서대로 상자가 하나씩 밝아지고, 그림 아래에 그 단계의 설명이 나옵니다.

![흐름 재생: 번호 순서대로 상자가 하나씩 밝아지고 화살표 위로 점이 흐른다](docs/media/flow.gif)

### 상자마다 붙는 설명

그림의 상자 하나는 도구, 훅, 스크립트, 파일 같은 구성 요소 하나입니다. 오른쪽 목록에는 상자마다 흐름 순서 번호와 한 줄 설명이 보이고, 줄을 누르면 그 자리에서 펼쳐집니다.

- 무엇을 받아서 어디로 넘기는지
- 누가 부르는지
- 입력과 출력
- 어느 경로에 있는지
- 그렇게 설명한 근거

펼친 동안 그림에서는 그 상자와 이어진 상자만 밝게 남습니다. 같은 구성 요소가 다른 그림에 다시 나오면 같은 설명을 씁니다.

![목록의 줄을 누르면 펼쳐지고, 그림에서 그 상자와 이어진 상자만 밝아진다](docs/media/list.gif)

### 어디서 도는지 보이는 띠, 그리기 모양 세 가지

상자는 그것이 실제로 어디에 있는지에 따라 띠로 묶입니다. Claude Code 세션 안인지, 따로 도는 프로그램인지, 파일 시스템이나 MCP 서버, Orca인지가 띠 이름으로 보입니다. 그리는 모양은 보드 오른쪽 위에서 깔끔, 손그림, 칠판 중에 고르고, 고른 값은 다음에도 그대로입니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/styles-dark.png">
  <img alt="같은 그림을 깔끔, 손그림, 칠판 모양으로 나란히 그린 모습. 상자는 어디서 도는지에 따라 띠로 묶여 있다" src="docs/media/styles-light.png">
</picture>

### 다시 물어본 그림

"이해가 안 돼"나 "다시 쉽게"처럼 되물은 턴의 그림에는 "다시 물어본 그림" 표시가 붙습니다. 아래 "모아 보기"에서도 맨 위에 따로 모이니, 어디서 막혔는지 나중에 한 번에 보기 좋습니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/reask-dark.png">
  <img alt="모아 보기 맨 위의 다시 물어본 그림 묶음과 세션별 썸네일" src="docs/media/reask-light.png">
</picture>

### 대신 그린 그림

그림 없이 턴이 끝나면 모드가 답을 읽고 Haiku로 그림을 만듭니다. 이 그림에는 제목 옆에 "대신 그림"이 붙고, 상자마다 점선 테두리와 "?" 표시가 달립니다. 답에서 짐작한 것이라 틀릴 수 있다는 뜻입니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/guess-dark.png">
  <img alt="대신 그린 그림: 제목 옆에 대신 그림 표시가 있고, 상자는 점선 테두리에 ? 배지가 붙어 있다" src="docs/media/guess-light.png">
</picture>

### 지금 보는 세션 따라가기

터미널 창을 여러 개 띄워 두고 오가면 웹 보드도 지금 보는 세션의 최근 그림으로 바뀝니다. 다른 세션에 새 그림이 와도 화면은 그대로 두고 "새 그림" 표시만 붙입니다. 한 세션만 보고 싶을 때는 맨 위 목록에서 "고정: (세션 이름)"을 고릅니다.

![세 터미널 창 사이를 옮겨 다니면 오른쪽 보드의 그림이 그 세션 것으로 바뀐다](docs/media/follow.gif)

### 밝은 테마와 어두운 테마

웹 보드는 시스템 테마를, Orca 패널은 Orca 테마를 따릅니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/board-dark.png">
  <img alt="개념 보드 전체 화면" src="docs/media/board-light.png">
</picture>

### 토큰 사용량과 절약 모드

보드 맨 위 줄의 `토큰 ≈6.3k`는 개념 보드가 오늘 더 쓴 토큰의 어림값입니다. 마우스를 올리면 "판별", "대신 그리기", "그림 데이터"로 나눠 보여 줍니다. 판별은 질문마다 그림이 필요한지 작은 모델에게 묻는 단계입니다. 판별과 그림 데이터는 글자 수로 어림하고, 대신 그리기는 모델이 돌려준 값을 그대로 씁니다.

`/` 명령, `!` 셸 명령, 그리고 물음표나 "왜", "어떻게" 같은 질문 말이 없는 14자 이하의 짧은 지시는 판별하지 않습니다. 절약 모드를 켜면 처음 묻는 질문도 판별하지 않고, 다시 물을 때만 그림을 그리게 합니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/usage-dark.png">
  <img alt="보드 맨 위 줄: 그림 5개, 세션 3개, 토큰 ≈6.3k, 절약 모드" src="docs/media/usage-light.png">
</picture>

## 동작 방식

아래 그림은 개념 보드가 자기 구조를 직접 그린 것입니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/arch-dark.png">
  <img alt="판별 훅이 세션 에이전트에게 그리라고 하고, 에이전트가 submit_diagram으로 inbox 폴더에 그림 파일을 쓴다. 그림이 없으면 대신 그리기 훅이 쓴다. 웹 보드 서버와 Orca 플러그인이 inbox를 읽어 board 폴더에 모은다" src="docs/media/arch-light.png">
</picture>

1. Claude Code 모드가 질문을 받으면 먼저 그림이 필요한 질문인지 `classify`로 묻습니다. 필요하면 이번 턴에만 그림 제출 도구(`submit_diagram`)를 부르라는 지시를 붙이고, 에이전트가 낸 그림은 형식을 검사한 뒤 파일로 씁니다. 그림 없이 턴이 끝나면 답을 읽고 대신 그립니다.
2. 그림 파일(JSON)은 `%USERPROFILE%\.orca-concept-board\inbox\`에 쌓입니다. 형식은 [`docs/format-v1.md`](docs/format-v1.md)에 있습니다.
3. Orca 플러그인이나 웹 보드 서버가 2초마다 이 폴더를 읽어 다시 검사하고, `board\`에 모은 뒤 화면에 알립니다. 둘이 함께 돌아도 보드 폴더를 잠그고 쓰기 때문에 그림이 겹치거나 사라지지 않습니다.

## 설치

필요한 것:

- [Claude Code](https://claude.com/claude-code) 2.1.333 이상
- 웹 보드를 쓰려면 [Node.js](https://nodejs.org) 20 이상. `node`가 PATH에 있어야 하고, 확인은 26에서 했습니다.
- Orca 패널을 쓰려면 [Orca](https://github.com/stablyai/orca) 1.4.248 이상

보드는 웹 보드와 Orca 패널 중 하나만 있어도 되고, 둘 다 써도 됩니다.

### Claude Code 모드

모든 경우에 필요합니다.

```sh
claude plugin marketplace add wkdwlgus/concept-board
claude plugin install concept-board@concept-board
```

설치 끝에 "userConfig option not yet set"이 나오면 절약 모드 설정이 비어 있다는 뜻이고, 그대로 두면 꺼진 상태로 동작합니다. 새로 여는 세션부터 적용됩니다.

### Orca 플러그인

Orca를 쓸 때만 설치합니다.

```sh
orca plugin install wkdwlgus/concept-board@orca-plugin
```

코드를 실행하는 플러그인이라 처음에는 `approval_required`로 멈추고, 요청하는 권한(`storage:own`, `workspace:read`)과 `--approve <fingerprint>`가 붙은 명령을 보여 줍니다. 내용을 확인한 뒤 그 명령을 그대로 다시 실행하고, 오른쪽 사이드바나 상태 표시줄의 "개념 보드"를 누르면 됩니다.

`@orca-plugin`은 `orca-plugin/` 폴더만 담은 브랜치입니다. Orca는 저장소 루트에 있는 플러그인만 설치하기 때문에 따로 나눠 두었습니다.

### 웹 보드

따로 설치하지 않습니다. Orca 밖의 세션에서 첫 그림이 나오면 모드가 서버를 띄우고, 주소를 알림과 상태 줄에 한 번 보여 줍니다. 이 주소를 브라우저에 열어 두면 됩니다.

```text
http://127.0.0.1:47615/
```

## 사용법

평소처럼 물으면 됩니다. "이 훅은 언제 돌아?"나 "MCP 서버 도구는 어떻게 불려?"처럼 개념이나 흐름을 묻는 질문에는 그림이 함께 나오고, 코드를 고쳐 달라는 요청에는 아무것도 붙지 않습니다.

| 세션 | 그림이 뜨는 곳 |
|---|---|
| Orca 작업공간의 터미널, 작업공간 채팅, 봇 채팅 | Orca 패널 |
| 그 밖의 터미널(Windows Terminal 등), Claude 데스크톱 앱의 Code 탭 | 웹 보드 |

- `/concept-board`를 치면 웹 보드 서버를 띄우고 주소를 다시 보여 줍니다.
- 웹 보드 맨 위 목록에서 "고정: (세션 이름)"을 고르면 그 세션만 보여 주고, "지금 보는 세션 따라가기"를 고르면 다시 따라갑니다.
- 아래쪽 "모아 보기"의 "그림" 탭은 그림을 세션별로, "부품" 탭은 구성 요소를 종류별로 모아 보여 줍니다.
- 절약 모드는 Claude Code의 `/config`에서 "개념 보드 절약 모드"를 켜면 됩니다. 기본은 꺼져 있습니다.

## 설정

| 항목 | 방법 |
|---|---|
| 웹 보드 포트 | 환경 변수 `CONCEPT_BOARD_PORT`(기본 47615). 47615를 다른 프로그램이 쓰고 있으면 알림으로 알려 줍니다 |
| 웹 보드 끄기 | 열린 탭이 없으면 30분 안에 저절로 꺼집니다. 바로 끄려면 `curl.exe -X POST -H "Content-Type: application/json" -d "{}" http://127.0.0.1:47615/api/quit` |
| 그리기 모양 | 보드 오른쪽 위에서 깔끔, 손그림, 칠판 중 하나 |
| 절약 모드 | `/config`의 "개념 보드 절약 모드"(설정 이름 `saver`, 기본 꺼짐) |
| 화면 글자와 모델에게 주는 지시문 | 대부분 `orca-plugin/panel/texts.js`와 `mod/lib/texts.ts`에 있습니다 |

## 자주 묻는 질문

### 그림은 어디에 저장되나요?

모두 이 컴퓨터의 `%USERPROFILE%\.orca-concept-board\` 아래에 있습니다.

- `inbox\`: 새로 들어온 그림
- `board\`: 모아 둔 그림과 구성 요소 설명 카드
- `focus.json`: 지금 어느 세션을 보고 있는지에 대한 기록
- `usage\`: 날짜별 토큰 기록([형식](docs/format-v1.md) 7절)
- `web.log`: 웹 보드 서버 로그

플러그인을 지워도 그림은 남습니다.

### 밖으로 보내는 것이 있나요?

그림은 이 컴퓨터 밖으로 보내지 않습니다. 웹 보드는 `127.0.0.1`에서만 열리고, 다른 주소(Host)로 들어온 요청은 거절합니다.

모델 호출은 있습니다. 질문마다 Claude Code의 `classify`로 그림이 필요한지 한 번 묻고(2.5초 안에 답이 없으면 그 턴은 그리지 않습니다), 대신 그릴 때는 Haiku를 부릅니다. 짧은 지시와 명령, 절약 모드에서 처음 묻는 질문에는 `classify`를 부르지 않습니다. 이 호출은 Claude Code를 거치므로 쓰는 사람의 Claude 사용량에 들어갑니다.

### 어떤 세션에서 그림이 나오나요?

사람이 직접 쓰는 세션(위 사용법 표의 세션)에서만 나옵니다. Orca 워커, `claude -p`, 하위 에이전트, 세션이 띄운 `claude`에서는 나오지 않습니다.

### 어떤 환경에서 확인했나요?

Windows 11, Claude Code 2.1.339, Orca 1.4.296, Node.js 26에서 확인했습니다. macOS와 Linux는 아직 확인하지 않았고, 경로를 `\`로 잇는 코드가 있어서 그대로는 동작하지 않을 수 있습니다.

"지금 보는 세션 따라가기"는 창 포커스 신호를 쓰는데, 이 신호가 앱마다 달랐습니다.

| 앱 | 처음 포커스 값 | 창을 오갈 때 | 따라가는 방법 |
|---|---|---|---|
| Windows Terminal | 모름 | 바뀜(모름 → 잃음 → 얻음) | 포커스와 질문 |
| Orca 터미널 | 얻음 | 바뀜 | Orca 패널이 Orca 포커스를 씀 |
| Claude 데스크톱 앱의 Code 탭 | 모름 | 바뀌지 않음 | 질문만 |

### 영어로 쓸 수 있나요?

아직은 한국어만 됩니다. 화면 글자와 지시문은 대부분 위 설정 표의 두 파일에 있지만, 웹 보드 맨 위 줄(`web/static/shim.js`), 다시 묻는 말을 알아보는 규칙(`mod/lib/reask.ts`), 웹 보드 알림(`mod/lib/web.ts`)에도 한국어가 들어 있습니다. 영어로 쓰려면 이 파일들까지 함께 고쳐야 합니다.

## 잰 값

이해가 더 잘 되는지 같은 효과는 비교 실험을 하지 않아서 재지 않았습니다. 아래는 직접 잰 값입니다.

| 항목 | 값 | 잰 날짜와 조건 |
|---|---|---|
| 그림이 필요한지 묻는 시간 | 평균 1.0~1.1초, 최대 2.6초(제한 2.5초) | 2026-12-01, 개발 전 확인. 질문 30개로 `classify`를 부른 시간 |
| 그림을 낸 뒤 보드에 저장되기까지 | 0.4~2.0초 | 2026-12-03, Orca 플러그인. 실제 그림 14장(세션 7곳)의 만든 시각부터 보드 파일이 쓰인 시각까지 |
| 질문에서 보드에 저장되기까지 | 10.3~27.3초(4번) | 2026-12-03, Orca 안의 실제 `claude` 터미널 두 곳. 답을 쓰는 시간이 들어 있습니다(그림은 답을 쓰는 도중에 도구로 냅니다) |
| 시험 | 모드 415 + 54, 플러그인 390 + Orca 시험, 웹 보드 51 | 2026-12-08, 모두 통과 |
| 변이 시험(Stryker) | 판단 코드에서 살아남은 변이 0 | 2026-12-08. 결과가 같은 변이는 코드에 이유를 적고 뺐습니다 |

웹 보드는 같은 2초 주기 코드를 쓰지만, 저장까지 걸리는 시간은 따로 재지 않았습니다.

## 1인 사용 관찰

<!-- 아직 비워 둔다. 숫자를 넣을 때는 기간, 세션 수, 센 방법을 함께 적고 개수만 적는다(제목, 내용, 세션 이름은 적지 않는다). -->

준비 중입니다.

## 앞으로 할 일

- Codex 지원: 같은 그림 형식을 내는 MCP 서버를 만듭니다. 형식 검사 모듈(`mod/lib/`)은 Claude Code API(`$`)에 기대지 않으므로 그대로 감싸면 됩니다.
- Claude 데스크톱 앱 안의 옆 창(Pane)에 보드 띄우기. 지금은 브라우저 탭으로 엽니다.
- macOS와 Linux: 경로 처리를 고치고 확인합니다.

## 기여

이슈와 풀 리퀘스트 모두 환영합니다. 고친 뒤에는 아래 시험이 통과하는지 확인해 주세요.

- 모드: `cd mod && npm ci && npm test`, 변이 시험은 `npm run mutate:mod`
- 플러그인: 먼저 `orca plugin types orca-plugin`으로 Orca 타입(`orca-plugin/.orca/`, git에 넣지 않음)을 만듭니다. 이게 없으면 모든 시험이 tsconfig 오류로 실패합니다. 그다음 `cd orca-plugin-dev && npm ci && npm test`와 `npm run typecheck`를 돌리고, 변이 시험은 `npm run mutate:plugin`입니다(끝나면 `orca-plugin/stryker-setup-*.js`를 지웁니다). Orca 쪽 시험은 저장소 루트에서 `orca plugin test orca-plugin`으로 돌립니다.
- 웹 보드: 위의 Orca 타입이 필요합니다. `cd web && npm ci && npm test`와 `npm run typecheck`, 변이 시험은 `npm run mutate:web`입니다. `web/`이나 `orca-plugin/`을 고쳤다면 `npm run build`로 `mod/web/`을 다시 만듭니다. 시험이 빌드 결과와 `mod/web/`이 같은지 확인합니다.
- README 그림과 GIF: `node docs/media/make/record.mjs <작업 폴더>`를 돌린 다음 `python docs/media/make/gif.py <작업 폴더> docs/media`를 돌립니다. 꾸민 예시 데이터는 `docs/media/make/diagrams.json`에 있습니다.

판별 규칙 시험의 예문(`mod/lib/reask-cases.json`, `mod/lib/skip-cases.json`)은 실제 문장과 같은 모양으로 꾸민 것입니다. 배치 시험의 그림(`orca-plugin-dev/fixtures/layout-cases/`)은 실제 그림의 글자를 글자 종류와 길이만 남기고 가린 사본입니다.

<details>
<summary>폴더 구조</summary>

- `mod/`: Claude Code 모드. 판별 훅, 그림 제출 도구, 대신 그리기 훅, 웹 보드 실행, 따라가기 기록이 들어 있습니다. `mod/web/`은 `web/`을 빌드한 결과물이라 직접 고치지 않습니다.
- `orca-plugin/`: Orca 플러그인. 워커와 HTML 패널, 그리고 패널에 넣은 rough.js, dagre, Gaegu 글꼴 일부가 있습니다.
- `web/`: 웹 보드 서버 소스. Orca 플러그인의 워커 모듈과 패널을 그대로 쓰고, Orca와 주고받던 요청과 이벤트만 HTTP와 SSE로 바꿉니다(`web/static/shim.js`).
- `orca-plugin-dev/`: 플러그인 시험 도구. 설치물에 들어가지 않도록 밖에 둡니다.
- `docs/format-v1.md`, `format/fixtures/cases.json`: 모드와 보드가 함께 지키는 그림 형식과 공용 시험 사례
- `docs/2026-12-01-concept-board-design.md`: 설계 문서

플러그인 브랜치 갱신(관리자용): `git subtree split --prefix orca-plugin -b orca-plugin` 다음 `git push origin orca-plugin`.

</details>

## 라이선스

MIT([`LICENSE`](LICENSE))입니다. 패널에 넣은 외부 파일의 라이선스는 [`orca-plugin/panel/vendor/LICENSES.md`](orca-plugin/panel/vendor/LICENSES.md)에 있습니다.

- [rough.js](https://github.com/rough-stuff/rough) (MIT): 손그림 모양
- [dagre](https://github.com/dagrejs/dagre) (MIT): 상자 배치
- [Gaegu](https://fonts.google.com/specimen/Gaegu) (SIL OFL 1.1): 손글씨 글꼴. 쓰는 글자만 남겼습니다.
