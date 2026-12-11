# concept-board

A board that draws what Claude Code explains and shows the diagram next to your terminal.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Claude Code mod](https://img.shields.io/badge/Claude%20Code-mod-d97757)](#claude-code-mod)
[![Orca plugin](https://img.shields.io/badge/Orca-plugin-6b7280)](#orca-plugin)
![Windows 11](https://img.shields.io/badge/tested-Windows%2011-0078d4)

English | [한국어](README.ko.md)

![A question about how a hook blocks dangerous commands is typed in the terminal on the left, and the flow appears as a hand-drawn diagram on the board on the right](docs/media/hero.gif)

<sub>The screenshots and recordings show the web board with sample sessions and prompts.</sub>

The board's UI and the instructions it gives the model are Korean-only for now. English is on the [roadmap](#roadmap).

## Why I built this

When I ask Claude Code about a concept, the answer comes back as text. I find flows and structures hard to follow in text, so I often found myself asking for a simpler explanation. I also run several sessions at once, and after spending a while in another session I would forget what I had just been told.

So I built a board where every explanation comes with a diagram, and where the diagrams from all my sessions end up in one place.

When the agent skips a diagram, the mod generates one from the answer.

## Features

### Flow playback

Press the ▶ button under the diagram and the boxes light up one by one in arrow order, with a caption for each step.

![Flow playback: boxes light up in numbered order while dots travel along the arrows](docs/media/flow.gif)

### A card for every box

Each box represents a step or a component such as a tool, hook, script or file. The list beside the diagram shows each box with its step number and a one-line description. Click a row to expand it:

- upstream and downstream components
- who calls it
- inputs and outputs
- its path
- what the description is based on

Hover over a box with a truncated description for about 0.3 seconds to see the full line.

Expanding a row highlights its box and the connected boxes. Diagrams reuse the same card for the same component.

![Clicking a row expands it and dims every box not connected to it](docs/media/list.gif)

### Term definitions

Diagrams can include a `terms` list with a name and a plain-language definition for each term. Hover over a dotted underline in a box to see the definition. The **용어** (Terms) tab collects the latest definitions across sessions and links to their source diagrams. Select **알아요** (I know this) to hide that term's underline and tooltip. Select it again to restore them.

### Swimlanes and drawing styles

Swimlanes group boxes by execution environment or location, such as a Claude Code session, a standalone program, the file system, an MCP server or Orca. The switch in the top right picks between a clean, a hand-drawn and a chalkboard style, and the board remembers your choice.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/styles-dark.png">
  <img alt="The same diagram in the clean, hand-drawn and chalkboard styles, with boxes grouped into lanes" src="docs/media/styles-light.png">
</picture>

### Requests for clarification

When a turn is a follow-up like "이해가 안 돼" (I don't get it) or "다시 쉽게" (simpler, please), the board marks the diagram as a follow-up and groups it at the top of the collection for quick reference. The phrases that count as a follow-up are Korean for now.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/reask-dark.png">
  <img alt="The follow-up group at the top of the collection, followed by thumbnails grouped by session" src="docs/media/reask-light.png">
</picture>

### Fallback diagrams

If a turn ends without a diagram, the mod reads the answer and uses Haiku to generate one. These diagrams carry a label next to the title, and every box gets a dashed border and a "?" badge. The badges indicate that Haiku inferred the details from the answer.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/guess-dark.png">
  <img alt="A fallback diagram: a label next to the title, and boxes with dashed borders and ? badges" src="docs/media/guess-light.png">
</picture>

### Follow the active session

When you switch terminal windows, the web board displays the latest diagram from the active session. New diagrams from other sessions add a badge to those sessions. Use the menu at the top of the page to pin a session.

![Moving between three terminal windows changes the diagram on the board to that session's](docs/media/follow.gif)

### Light and dark

The web board follows your system theme. The Orca panel follows Orca's.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/board-dark.png">
  <img alt="The full board" src="docs/media/board-light.png">
</picture>

### Token usage and saver mode

The top bar shows a rough count of the tokens concept-board added today (`토큰 ≈6.3k` in the screenshot). Hover over it for a breakdown:

- classification: asking a small model whether a question needs a diagram, estimated from character counts
- fallback generation: the token counts the model reports
- diagram data: the diagrams the agent submits, estimated from character counts

The small model receives up to about 1,000 tokens of question text. For longer prompts, the mod keeps the beginning and more of the end, where a question often follows pasted text. The classification count reflects the text and labels sent to the model.

Some prompts are never classified: `/` commands, `!` shell commands, and instructions of 14 characters or fewer that have no question mark or question word. Saver mode goes further and skips first-time questions too, so a diagram is only required when you ask again.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/usage-dark.png">
  <img alt="The board's top bar: 5 diagrams, 3 sessions, about 6.3k tokens, saver mode on" src="docs/media/usage-light.png">
</picture>

## How it works

This diagram shows the architecture of concept-board.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/arch-dark.png">
  <img alt="A classification hook tells the session's agent to draw; the agent writes a diagram file to the inbox folder with submit_diagram, or a fallback hook writes one. The web board server and the Orca plugin read the inbox and collect diagrams in the board folder" src="docs/media/arch-light.png">
</picture>

1. When a question comes in, the Claude Code mod asks `classify` whether it needs a diagram. If it does, the mod adds an instruction for that turn only: call the `submit_diagram` tool. Submitted diagrams are validated and written to a file. If the turn ends without a diagram, the mod generates one from the answer.
2. Diagram files (JSON) land in `%USERPROFILE%\.orca-concept-board\inbox\`. The format is specified in [`docs/format-v2.md`](docs/format-v2.md) (Korean).
3. Every 2 seconds the Orca plugin or the web board server reads that folder, validates the files again, collects them in `board\` and updates the view. Both can run at once. They lock the board folder while writing, so diagrams are not duplicated or lost.

## Installation

Requirements:

- [Claude Code](https://claude.com/claude-code) 2.1.333 or later
- For the web board: [Node.js](https://nodejs.org) 20 or later, with `node` on your PATH (tested with 26)
- For the Orca panel: [Orca](https://github.com/stablyai/orca) 1.4.248 or later

You need at least one of the two boards. Using both is fine.

### Claude Code mod

Required in every setup.

```sh
claude plugin marketplace add wkdwlgus/concept-board
claude plugin install concept-board@concept-board
```

If the install ends with "userConfig option not yet set", that is the saver mode setting. Left unset, saver mode is off. The mod takes effect in sessions you open after installing.

### Orca plugin

Only needed if you use Orca.

```sh
orca plugin install wkdwlgus/concept-board@orca-plugin
```

The plugin runs code, so the first attempt stops with `approval_required`. It lists the permissions requested (`storage:own`, `workspace:read`) and prints the same command with `--approve <fingerprint>` added. Read the list, run that command, then open "개념 보드" (concept board) from the right sidebar or the status bar.

`@orca-plugin` is a branch holding only the `orca-plugin/` folder. Orca installs a plugin from the root of a repository, and this repository's root holds more than the plugin.

### Web board

Nothing to install. The first time a session outside Orca produces a diagram, the mod starts the server and shows its address once, in a notification and in the status line. Keep it open in a browser:

```text
http://127.0.0.1:47615/
```

## Usage

Ask the way you normally do. Questions about a concept or a flow, such as "when does this hook run?" or "how do MCP server tools get called?", come back with a diagram. A request to fix some code gets nothing extra.

| Session | Diagrams appear in |
|---|---|
| Orca workspace terminals, workspace chats, bot chats | Orca panel |
| Any other terminal (Windows Terminal and so on), the Code tab of the Claude desktop app | Web board |

- `/concept-board` starts the web board server and shows the address again.
- In the menu at the top of the web board, picking a session pins it. Picking "지금 보는 세션 따라가기" (follow the session I'm looking at) goes back to following.
- The collection under the board has two tabs: diagrams by session, and components by type.
- Saver mode is "개념 보드 절약 모드" in Claude Code's `/config`. It is off by default.

## Configuration

| Setting | How |
|---|---|
| Web board port | `CONCEPT_BOARD_PORT` environment variable (default 47615). If another program already uses 47615, a notification says so |
| Stopping the web board | With no tab open, it stops by itself within 30 minutes. To stop it now: `curl.exe -X POST -H "Content-Type: application/json" -d "{}" http://127.0.0.1:47615/api/quit` |
| Drawing style | Top right of the board: clean, hand-drawn or chalkboard |
| Saver mode | "개념 보드 절약 모드" in `/config` (setting name `saver`, off by default) |
| UI text and model instructions | Mostly in `orca-plugin/panel/texts.js` and `mod/lib/texts.ts` |

## FAQ

### Where are diagrams stored?

On your machine, under `%USERPROFILE%\.orca-concept-board\`:

- `inbox\`: newly submitted diagrams
- `board\`: collected diagrams and component cards
- `focus.json`: which session you were last looking at
- `usage\`: token records by date (format in section 7 of [`docs/format-v1.md`](docs/format-v1.md), Korean)
- `web.log`: web board server log

Uninstalling the plugin leaves the diagrams in place.

### Does anything leave my machine?

Diagram files stay on your machine. The web board listens on `127.0.0.1` only and rejects requests addressed to any other host name.

The mod uses Claude Code's `classify` to determine whether a question needs a diagram, with a 2.5-second timeout. Fallback generation uses Haiku. Short instructions, commands, and first-time questions in saver mode skip `classify`. These calls go through Claude Code and count toward your own Claude usage.

### Which sessions produce diagrams?

The interactive sessions in the Usage table produce diagrams. Orca workers, `claude -p`, subagents and `claude` processes started by a session are excluded.

### Where has it been tested?

On Windows 11 with Claude Code 2.1.339, Orca 1.4.296 and Node.js 26. macOS and Linux are untested. Some code joins paths with `\`, which may break there.

Session tracking uses window focus signals, which vary by application.

| App | Initial focus | When switching windows | How the board follows |
|---|---|---|---|
| Windows Terminal | unknown | changes (unknown → lost → gained) | focus and prompts |
| Orca terminal | gained | changes | the Orca panel uses Orca's own focus |
| Code tab of the Claude desktop app | unknown | does not change | prompts only |

### Can I use it in English?

Not yet. Most of the UI text and model instructions are in the two files listed under Configuration, but Korean also appears in the web board's top bar (`web/static/shim.js`), the patterns that recognize follow-up questions (`mod/lib/reask.ts`) and the web board notifications (`mod/lib/web.ts`). An English version needs changes in all of them.

## Performance and tests

The table summarizes latency measurements and test results. There was no controlled study of the effect on comprehension.

| Metric | Result | Date and conditions |
|---|---|---|
| Classification latency | 1.0–1.1 s on average, 2.6 s max (limit 2.5 s) | 2026-12-01, before development. Time for `classify` calls on 30 questions |
| Diagram submission to board storage | 0.4–2.0 s | 2026-12-03, Orca plugin. Creation time to board write time for 14 real diagrams across 7 sessions |
| Question to board storage | 10.3–27.3 s (4 runs) | 2026-12-03, two real `claude` terminals in Orca. Includes writing the answer (the diagram is submitted by a tool call partway through) |
| Tests | mod 415 + 54, plugin 390 + Orca tests, web board 51 | 2026-12-08, all passing |
| Mutation testing (Stryker) | 0 surviving mutants in decision logic | 2026-12-08. Equivalent mutants are excluded, with the reason noted in the code |

The web board uses the same 2-second polling interval. Its storage latency was not measured separately.

## Single-user observations

This snapshot covers one person's use from 2026-12-02 through 2026-12-09. The board was tallied on 2026-12-09 at 17:35:05 KST (UTC+09:00).

| Measure | Count |
|---|---:|
| Saved diagrams | 116 |
| Days with at least one diagram | 6 |
| Sessions with at least one diagram | 11 |
| Diagrams submitted by the agent | 112 (97%) |
| Fallback diagrams | 4 (3%) |
| Diagrams marked as requests for clarification | 25 (22%) |
| Average boxes per diagram | 6.8 |
| Saved component cards | 156 |

Days and sessions were counted from the creation dates (KST) and distinct session values of saved diagrams. Component cards were counted from the board at the time of the snapshot.

## Roadmap

- Codex support: an MCP server that submits the same diagram format. The validation module (`mod/lib/`) doesn't depend on the Claude Code API (`$`), so it can be wrapped as is.
- A board inside the Claude desktop app, in a side pane instead of a browser tab
- macOS and Linux: fix path handling and test
- English UI: the board and the model instructions are Korean-only today

## Contributing

Issues and pull requests are welcome. Before sending a change, check that the tests pass:

- Mod: `cd mod && npm ci && npm test`. Mutation tests: `npm run mutate:mod`
- Plugin: first generate the Orca types with `orca plugin types orca-plugin` (written to `orca-plugin/.orca/`, not committed). Without them every test fails with a tsconfig error. Then `cd orca-plugin-dev && npm ci && npm test` and `npm run typecheck`. Mutation tests: `npm run mutate:plugin`, then delete `orca-plugin/stryker-setup-*.js`. Orca's own test runner: `orca plugin test orca-plugin` from the repository root.
- Web board: needs the same Orca types. `cd web && npm ci && npm test` and `npm run typecheck`. Mutation tests: `npm run mutate:web`. After changing `web/` or `orca-plugin/`, rebuild `mod/web/` with `npm run build`; a test checks that `mod/web/` matches a fresh build.
- README images and GIFs: `node docs/media/make/record.mjs <work dir>`, then `python docs/media/make/gif.py <work dir> docs/media`. The made-up example data is in `docs/media/make/diagrams.json`.

The example sentences for the classification rules (`mod/lib/reask-cases.json`, `mod/lib/skip-cases.json`) are invented to reflect patterns observed in real prompts. The layout test diagrams (`orca-plugin-dev/fixtures/layout-cases/`) are copies of real diagrams with the text masked, keeping only character type and length.

<details>
<summary>Repository layout</summary>

- `mod/`: the Claude Code mod. Classification hook, diagram submission tool, fallback generation hook, web board launcher, session tracking. `mod/web/` is the build output of `web/`; don't edit it by hand.
- `orca-plugin/`: the Orca plugin. A worker and an HTML panel, with rough.js, dagre and a subset of the Gaegu font bundled.
- `web/`: web board server source. It reuses the Orca plugin's worker modules and panel, and swaps Orca's request and event channels for HTTP and SSE (`web/static/shim.js`).
- `orca-plugin-dev/`: plugin test tooling, kept outside the plugin so it isn't installed with it.
- `docs/format-v2.md`, `format/fixtures/cases.json`: the diagram format both sides follow, and shared test cases (Korean)
- `docs/2026-12-01-concept-board-design.md`: design document (Korean)

Updating the plugin branch (maintainers): `git subtree split --prefix orca-plugin -b orca-plugin`, then `git push origin orca-plugin`.

</details>

## License

MIT ([`LICENSE`](LICENSE)). Licenses for the third-party files bundled in the panel are listed in [`orca-plugin/panel/vendor/LICENSES.md`](orca-plugin/panel/vendor/LICENSES.md) (Korean).

- [rough.js](https://github.com/rough-stuff/rough) (MIT): hand-drawn style
- [dagre](https://github.com/dagrejs/dagre) (MIT): box layout
- [Gaegu](https://fonts.google.com/specimen/Gaegu) (SIL OFL 1.1): handwriting font, subset to the characters in use
