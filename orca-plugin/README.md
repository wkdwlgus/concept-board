# 개념 보드

Claude Code 세션들이 낸 개념 그림(형식 v1, `../docs/format-v1.md`)을 Orca 오른쪽 사이드바 패널에 모아 보여 주는 플러그인.

- worker(`src/worker.ts`)가 2초마다 `~/.orca-concept-board/inbox/` 의 `*.json` 을 읽어 검사하고, 통과한 그림은 `orca.storage` 의 board 에 모은 뒤 `inbox/done/` 으로, 틀린 파일은 `inbox/rejected/` 로 옮긴다.
- 보드가 바뀌면 패널에 `board.changed` 신호만 보내고, 패널(`panel/`)은 `board.get` 으로 화면 자료를 다시 받아 rough.js 로 그린다. 계약은 `src/protocol.ts`.
- 화면 글자는 `panel/texts.js` 에 모은다. `panel/draw.js` 는 Orca 를 모른다.
- `fixtures/demo/` 는 inbox 에 넣어 볼 수 있는 보기 그림이다.

## 개발

시험 도구는 이 폴더 밖 `../orca-plugin-dev/` 에 있다(설치에 실리지 않게).

```sh
# 저장소 루트에서
orca plugin validate orca-plugin
orca plugin test orca-plugin          # src/worker.test.ts (orca/testing)
orca plugin types orca-plugin         # .orca/types/ 를 만든다(타입 검사 전에 한 번)
orca plugin dev watch orca-plugin     # Orca 에 올리고 로그를 본다. Ctrl-C 로 내린다

# ../orca-plugin-dev 에서
npm test                              # vitest: src/**/*.spec.ts, panel/**/*.spec.ts
npm run typecheck                     # src 의 소스와 spec
npm run mutate:plugin                 # Stryker: check-file · cards · board · focus · layout
```
