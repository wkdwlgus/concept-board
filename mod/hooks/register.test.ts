import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import { CLASSIFY_LABELS, DENY_RULES, TOOL_DESCRIPTION, TURN_INSTRUCTION } from '../lib/texts.ts'
import { estTokens } from '../lib/usage.ts'

const TOOL = 'mcp__concept-board__submit_diagram'
const HOME = 'C:\\Users\\me'
const CWD = 'C:\\w\\plan2-a\\sub'
const WORKSPACE = { CLAUDE_CODE_ENTRYPOINT: 'cli', ORCA_TERMINAL_HANDLE: 'term_1', USERPROFILE: HOME }
const [DRAW, , NONE] = Object.keys(CLASSIFY_LABELS)
const ORIGIN = { kind: 'composer' } as const

const VALID = {
  title: '훅 흐름',
  nodes: [
    { id: 'a', label: '질문', kind: '단계' },
    { id: 'b', label: '판별 훅', kind: '모드', part: { is: '질문을 가른다', who: '엔진', src: 'register.ts' } },
  ],
  edges: [{ from: 'a', to: 'b' }],
} as const

type World = {
  env?: Record<string, string>
  classify?: (text: string) => unknown
  complete?: () => unknown
  renameFails?: boolean
  registerFails?: boolean
  /** 웹 보드 서버 ensure 의 답. 'missing' 이면 node 가 없다. */
  run?: { exitCode: number; stdout: string; stderr: string } | 'missing'
  noRepo?: boolean
  vcsFails?: boolean
  turnUsage?: object
  usageFails?: boolean
}

// 엔진 아래를 시험이 대신 답한다: 환경, 저장소, 파일, 모델, 시계, 각 이벤트의 바닥.
function world(on: On, w: World = {}) {
  mock.env(on, w.env ?? WORKSPACE)
  const clock = mock.clock(on, { now: Date.parse('2026-12-02T01:02:03.000Z') })
  const files = new Map<string, string>()
  const classified: string[] = []
  const completed: string[] = []
  const schemas: unknown[] = []
  const logs: string[] = []
  const registered: string[] = []
  const runs: (readonly string[])[] = []
  const commands: string[] = []
  const toasts: string[] = []
  const status: (string | undefined)[] = []
  on('process.run', (_, e) => {
    runs.push(e.argv)
    const r = w.run ?? { exitCode: 0, stdout: 'http://127.0.0.1:47615/\n', stderr: '' }
    return r === 'missing' ? { deny: 'spawn node ENOENT' } : { value: r as never }
  })
  on('command.register', (_, e) => {
    commands.push(e.name)
    return { value: { command: e.name } }
  })
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.status', (_, e) => {
    status.push(e.text)
    return { value: undefined }
  })
  on('vcs.detect', () => {
    if (w.vcsFails) throw new Error('git 없음')
    return w.noRepo
      ? null
      : {
          vcs: 'git',
          root: 'C:\\w\\plan2-a',
          mainRoot: 'C:\\repo\\mcp-server',
          revision: null,
          branch: null,
          defaultBranch: null,
          remote: null,
        }
  })
  // $ 호출을 대신 답하는 훅은 { value } 로 풀고 { deny } 로 거절한다(vcs.detect 는 이벤트라 결과 그대로).
  on('fs.write', (_, e) => {
    if (w.usageFails && e.path.includes('\\usage\\')) return { deny: '기록 막힘' }
    files.set(e.path, e.text)
    return { value: undefined }
  })
  on('fs.rename', (_, e) => {
    if (w.renameFails) return { deny: '디스크 가득 참' }
    files.set(e.to, files.get(e.from)!)
    files.delete(e.from)
    return { value: undefined }
  })
  on('model.classify', (_, e) => {
    classified.push(e.text)
    return (w.classify ?? (() => ({ value: DRAW })))(e.text) as never
  })
  on('model.complete', (_, e) => {
    completed.push(e.prompt)
    schemas.push(e.schema)
    return { value: (w.complete ?? (() => ({ isAnswered: false, reason: 'empty-reply', usage: USAGE })))() as never }
  })
  on('tool.register', (_, e) => {
    if (w.registerFails) return { deny: '등록 거절' }
    registered.push(e.name)
    return { value: { tool: `mcp__concept-board__${e.name}` } }
  })
  on('ui.log', (_, e) => {
    logs.push(e.text)
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer, ...(w.turnUsage ? { usage: w.turnUsage as never } : {}) }))
  const inbox = () => [...files.keys()].filter(p => p.includes('\\inbox\\'))
  const saved = () => inbox().filter(p => p.endsWith('.json')).map(p => JSON.parse(files.get(p)!))
  const usage = () =>
    [...files.entries()].filter(([p]) => /\\usage\\\d{4}-\d\d-\d\d\\/.test(p)).map(([p, t]) => ({ path: p, ...JSON.parse(t) }))
  const saverShown = () => JSON.parse(files.get(`${HOME}\\.orca-concept-board\\usage\\saver.json`) ?? 'null')
  const followed = () => {
    const t = files.get(`${HOME}\\.orca-concept-board\\focus.json`)
    return t === undefined ? undefined : JSON.parse(t)
  }
  return { clock, files, classified, completed, schemas, logs, registered, saved, inbox, usage, saverShown, runs, commands, toasts, status, followed }
}

const USAGE = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const start = ($: any, cwd = CWD) => $.session.start({ cwd, surface: 'terminal', isInteractive: true })
const ask = ($: any, text: string) => $.prompt.submit({ text, wait: false, origin: ORIGIN })
const answer = ($: any, turnId: string, more: object = {}) =>
  $.turn.complete({ answer: '그림으로 보면 이렇다', durationMs: 10, isAborted: false, turnId, reason: 'answer', ...more })

test('concept question in a workspace session adds the turn instruction', async ($, on) => {
  const w = world(on)
  await start($)
  const out = await ask($, 'MCP 서버가 뭐야?')
  expect(w.classified).toEqual(['MCP 서버가 뭐야?'])
  expect(out.context?.at(-1)).toBe(TURN_INSTRUCTION)
})

test('classification keeps a question after a long paste and logs the input sent', async ($, on) => {
  const question = '큐 재시도가 뭐야?'
  const w = world(on, { classify: text => ({ value: text.endsWith(question) ? DRAW : NONE }) })
  await start($)
  const header = '다음 로그를 봐 줘.\n'
  const text = header + 'INFO queue: retry scheduled\n'.repeat(500) + question
  const out = await ask($, text)
  expect(out.text).toBe(text)
  expect(out.context?.at(-1)).toBe(TURN_INSTRUCTION)
  expect(w.classified).toHaveLength(1)
  const [sent] = w.classified
  expect(sent.startsWith(header)).toBe(true)
  expect(sent.endsWith(question)).toBe(true)
  expect(estTokens(sent)).toBeLessThanOrEqual(1000)
  expect(w.usage()).toMatchObject([
    { kind: 'tool' },
    { kind: 'classify', chars: text.length, in: estTokens(sent) + estTokens(Object.keys(CLASSIFY_LABELS).join('\n')) },
  ])
})

test('re-ask and command rules see the full text of long prompts', async ($, on) => {
  const w = world(on)
  await start($)
  const log = 'INFO queue: retry scheduled\n'.repeat(500)
  expect((await ask($, log + '설명이 와닿지 않아\n' + log)).context?.at(-1)).toBe(TURN_INSTRUCTION)
  expect((await ask($, ' '.repeat(4000) + '/help ' + log)).context).toBeUndefined()
  expect(w.classified).toEqual([])
})

test('re-ask skips classify and marks reask', async ($, on) => {
  const w = world(on)
  await start($)
  const out = await ask($, '방금 설명이 잘 와닿지 않아')
  expect(w.classified).toEqual([])
  expect(out.context?.at(-1)).toBe(TURN_INSTRUCTION)
  await $.turn.start({ text: '', turnId: 't1' })
  expect(await $.tool.call({ tool: TOOL, ...VALID })).toMatchObject({ result: '저장됨' })
  expect(w.saved()).toMatchObject([{ id: 't1-1', reask: true, via: 'agent' }])
})

test('classify timeout passes prompt through', async ($, on) => {
  const w = world(on, { classify: () => new Promise(() => {}) })
  await start($)
  const out = ask($, 'MCP 서버가 뭐야?')
  await w.clock.settle()
  await w.clock.advance(2500)
  expect((await out).context).toBeUndefined()
})

test('classify none or failure passes prompt through', async ($, on) => {
  const w = world(on, { classify: t => (t === '판별이 깨지는 아주 긴 질문 하나' ? { deny: 'api' } : { value: NONE }) })
  await start($)
  expect((await ask($, '테스트를 처음부터 끝까지 다시 돌려 줘')).context).toBeUndefined()
  expect((await ask($, '판별이 깨지는 아주 긴 질문 하나')).context).toBeUndefined()
})

test('worker session never adds the instruction', async ($, on) => {
  const w = world(on, { env: { CLAUDE_CODE_ENTRYPOINT: 'orca', ORCA_TERMINAL_HANDLE: 'structworker_x', USERPROFILE: HOME } })
  await start($)
  const out = await ask($, 'MCP 서버가 뭐야?')
  expect(w.classified).toEqual([])
  expect(out.context).toBeUndefined()
  expect(w.registered).toEqual([])
})

test('workspace session registers the tool', async ($, on) => {
  const w = world(on)
  await start($)
  expect(w.registered).toEqual(['submit_diagram'])
})

test('agent mail turn is skipped', async ($, on) => {
  const w = world(on)
  await start($)
  const out = await ask($, '──── From: X\n질문 있음')
  expect(w.classified).toEqual([])
  expect(out.context).toBeUndefined()
})

test('slash command and meta prompts are skipped', async ($, on) => {
  const w = world(on)
  await start($)
  await $.prompt.submit({ text: '/review 무엇이 바뀌었나', command: { name: 'review', args: '무엇이 바뀌었나' }, wait: false, origin: ORIGIN })
  await $.prompt.submit({ text: 'MCP 서버가 뭐야?', isMeta: true, wait: false, origin: ORIGIN })
  expect(w.classified).toEqual([])
})

test('invalid submission is denied with fix lines', async ($, on) => {
  const w = world(on)
  await start($)
  await $.turn.start({ text: '', turnId: 't1' })
  const out = await $.tool.call({ tool: TOOL, title: '빈 그림', nodes: [] })
  expect(out.deny).toContain('nodes: 1~10개여야 한다 (지금 0개)')
  expect(w.inbox()).toEqual([])
})

test('도구 훅 이름에 뜻을 붙여야 제출하고 파일에 저장한다', async ($, on) => {
  const w = world(on)
  await start($)
  await $.turn.start({ text: '', turnId: 't1' })
  const input = {
    title: '플러그인 구성',
    nodes: [
      { id: 'old', kind: '단계', label: 'PreToolUse 빼기' },
      { id: 'keep', kind: '단계', label: 'SessionStart 유지', does: 'GitLab MR CI Claude' },
    ],
    edges: [{ from: 'old', to: 'keep' }],
  }
  const denied = await $.tool.call({ tool: TOOL, ...input })
  expect(denied.deny).toContain('PreToolUse: 뜻이 없다. terms 에 적어라\nSessionStart: 뜻이 없다. terms 에 적어라')
  expect(w.inbox()).toEqual([])
  expect((await $.tool.call({ tool: TOOL, ...input, nodes: [{ id: 'n', kind: '단계', label: 'GitLab MR CI Claude' }], edges: [] })).result).toBe('저장됨')
  const terms = [
    { term: ' PreToolUse ', means: ' Claude가 도구를 부르기 직전에 실행하는 훅. ' },
    { term: 'SessionStart', means: 'Claude 세션이 시작될 때 실행하는 훅.' },
  ]
  expect((await $.tool.call({ tool: TOOL, ...input, terms })).result).toBe('저장됨')
  expect(w.saved().find((f) => f.id === 't1-2')).toMatchObject({ v: 2, terms: [
    { term: 'PreToolUse', means: 'Claude가 도구를 부르기 직전에 실행하는 훅.' }, terms[1],
  ] })
})

test('numbers only accepted submissions', async ($, on) => {
  const w = world(on)
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  expect((await $.tool.call({ tool: TOOL, title: '빈 그림', nodes: [] })).deny).toBeDefined()
  await $.tool.call({ tool: TOOL, ...VALID })
  await $.tool.call({ tool: TOOL, ...VALID, title: '둘째' })
  expect(w.saved().map(f => f.id).sort()).toEqual(['t1-1', 't1-2'])
  expect(w.saved()[0]).toMatchObject({ turnId: 't1', reask: false, via: 'agent' })
})

test('write failure is reported and not counted', async ($, on) => {
  const w = world(on, { renameFails: true })
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  const out = await $.tool.call({ tool: TOOL, ...VALID })
  expect(out.deny).toStartWith('저장하지 못했다:')
  await answer($, 't1')
  await w.clock.settle()
  expect(w.completed).toHaveLength(1)
})

test('fallback when required and not submitted', async ($, on) => {
  const w = world(on, { complete: () => ({ isAnswered: true, text: JSON.stringify(VALID), usage: USAGE }) })
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  const out = await answer($, 't1')
  expect(out.text).toBe('그림으로 보면 이렇다')
  expect(w.completed).toEqual([])
  await w.clock.settle()
  expect(w.completed[0]).toContain('그림으로 보면 이렇다')
  expect(JSON.stringify(w.schemas[0])).toContain('"additionalProperties":false')
  expect(JSON.stringify(w.schemas[0])).not.toMatch(/minLength|maxLength|minItems|maxItems|"const"/)
  const [file] = w.saved()
  expect(file).toMatchObject({ id: 't1-f', via: 'fallback', turnId: 't1' })
  expect(file.nodes[1].part).toEqual({ is: '질문을 가른다', who: '엔진', guess: true })
})

test('failed fallback writes one log line', async ($, on) => {
  const w = world(on)
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  await answer($, 't1')
  await w.clock.settle()
  expect(w.completed).toHaveLength(1)
  expect(w.saved()).toEqual([])
  expect(w.logs).toHaveLength(1)
  expect(w.logs[0]).toContain('empty-reply')
  expect(w.logs[0]).not.toContain('Error:')
  expect(w.logs[0]).toStartWith('대신 그리기 실패 (t1): ')
})

test('api error log names status and kind', async ($, on) => {
  const w = world(on, {
    complete: () => ({ isAnswered: false, reason: 'api-error', status: 400, error: 'invalid_request', usage: USAGE }),
  })
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  await answer($, 't1')
  await w.clock.settle()
  expect(w.logs).toEqual(['대신 그리기 실패 (t1): api-error 400 invalid_request'])
})

test('no fallback for a turn whose start was not seen', async ($, on) => {
  const w = world(on)
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  await answer($, 't2')
  await w.clock.settle()
  expect(w.completed).toEqual([])
})

test('the need to draw lasts one turn', async ($, on) => {
  const w = world(on)
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  await $.tool.call({ tool: TOOL, ...VALID })
  await answer($, 't1')
  await $.turn.start({ text: '', turnId: 't2' })
  await answer($, 't2')
  await w.clock.settle()
  expect(w.completed).toEqual([])
})

test('no fallback after a submission', async ($, on) => {
  const w = world(on)
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  await $.tool.call({ tool: TOOL, ...VALID })
  await answer($, 't1')
  await w.clock.settle()
  expect(w.completed).toEqual([])
})

test('no fallback when the turn did not need a drawing', async ($, on) => {
  const w = world(on, { classify: () => ({ value: NONE }) })
  await start($)
  await ask($, '테스트를 처음부터 끝까지 다시 돌려 줘')
  await $.turn.start({ text: '', turnId: 't1' })
  await answer($, 't1')
  await w.clock.settle()
  expect(w.completed).toEqual([])
})

test('no fallback on aborted turn', async ($, on) => {
  const w = world(on)
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  await answer($, 't1', { reason: 'aborted', isAborted: true, answer: '' })
  await w.clock.settle()
  expect(w.completed).toEqual([])
})

test('no fallback for subagent turns', async ($, on) => {
  const w = world(on)
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  await $.turn.start({ text: '조사', turnId: 's1', agentId: 'a1' })
  await answer($, 's1', { agentId: 'a1' })
  await w.clock.settle()
  expect(w.completed).toEqual([])
  await answer($, 't1')
  await w.clock.settle()
  expect(w.completed).toHaveLength(1)
})

test('submission outside a turn gets a manual turn id', async ($, on) => {
  const w = world(on)
  await start($)
  expect(await $.tool.call({ tool: TOOL, ...VALID })).toMatchObject({ result: '저장됨' })
  const [file] = w.saved()
  expect(file.turnId).toStartWith('manual-')
  expect(file.id).toBe(`${file.turnId}-1`)
})

test('session fields', async ($, on) => {
  const w = world(on)
  await start($)
  await $.turn.start({ text: '', turnId: 't1' })
  await $.tool.call({ tool: TOOL, ...VALID })
  expect(w.saved()).toMatchObject([
    { session: 'plan2-a', project: 'mcp-server', sessionKind: 'workspace', workspacePath: 'C:\\w\\plan2-a' },
  ])
  expect(w.inbox()[0]).toStartWith(`${HOME}\\.orca-concept-board\\inbox\\`)
})

test('no repo uses the cwd folder', async ($, on) => {
  const w = world(on, { noRepo: true })
  await start($)
  await $.tool.call({ tool: TOOL, ...VALID })
  expect(w.saved()).toMatchObject([{ session: 'sub', project: 'sub', workspacePath: CWD, sessionKind: 'workspace' }])
})

test('failed repo lookup still sends, from the cwd folder', async ($, on) => {
  const w = world(on, { vcsFails: true })
  await start($)
  expect(w.registered).toEqual(['submit_diagram'])
  await $.tool.call({ tool: TOOL, ...VALID })
  expect(w.saved()).toMatchObject([{ session: 'sub', project: 'sub', workspacePath: CWD }])
})

test('bot session is named after the bot', async ($, on) => {
  const w = world(on, { noRepo: true, env: { CLAUDE_CODE_ENTRYPOINT: 'orca', USERPROFILE: HOME } })
  await start($, `${HOME}\\.orca\\bots\\brainstormer`)
  await $.tool.call({ tool: TOOL, ...VALID })
  expect(w.saved()).toMatchObject([{ session: 'brainstormer 봇', sessionKind: 'bot' }])
})

test('every submission of a re-ask turn is marked reask', async ($, on) => {
  const w = world(on)
  await start($)
  await ask($, '이해가 안 돼, 다시 쉽게')
  await $.turn.start({ text: '', turnId: 't1' })
  await $.tool.call({ tool: TOOL, ...VALID })
  await $.tool.call({ tool: TOOL, ...VALID, title: '둘째' })
  expect(w.saved().map(f => f.reask)).toEqual([true, true])
})

test('subagent submission is denied and does not stop the fallback', async ($, on) => {
  const w = world(on)
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  const out = await $.tool.call({ tool: TOOL, ...VALID, agentId: 'a1' })
  expect(out.deny).toBe('하위 에이전트는 그림을 내지 않는다')
  expect(w.inbox()).toEqual([])
  await answer($, 't1')
  await w.clock.settle()
  expect(w.completed).toHaveLength(1)
})

test('a skipped prompt clears a need left by a turn that never started', async ($, on) => {
  const w = world(on)
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.prompt.submit({ text: '/compact', command: { name: 'compact', args: '' }, wait: false, origin: ORIGIN })
  await $.turn.start({ text: '', turnId: 't1' })
  await answer($, 't1')
  await w.clock.settle()
  expect(w.completed).toEqual([])
})

test('failed registration leaves the session unsent', async ($, on) => {
  const w = world(on, { registerFails: true })
  await start($)
  const out = await ask($, 'MCP 서버가 뭐야?')
  expect(w.classified).toEqual([])
  expect(out.context).toBeUndefined()
})

test('write failure text has no error class prefix', async ($, on) => {
  world(on, { renameFails: true })
  await start($)
  const out = await $.tool.call({ tool: TOOL, ...VALID })
  expect(out.deny).not.toMatch(/^저장하지 못했다: \w*Error:/)
})

test('child session of an Orca chat registers nothing and never classifies', async ($, on) => {
  const w = world(on, { env: { CLAUDE_CODE_ENTRYPOINT: 'orca', CLAUDE_CODE_CHILD_SESSION: '1', USERPROFILE: HOME } })
  await start($)
  const out = await ask($, 'MCP 서버가 뭐야?')
  expect(w.registered).toEqual([])
  expect(w.classified).toEqual([])
  expect(out.context).toBeUndefined()
})

const into = ($: any, text: string, turnId: string) => $.prompt.submit({ text, wait: false, origin: ORIGIN, turnId })

test('an earlier slow classify does not overwrite a later prompt', async ($, on) => {
  let release = () => {}
  const w = world(on, {
    classify: t => (t === 'MCP 서버가 뭐야?' ? new Promise(r => (release = () => r({ value: DRAW }))) : { value: DRAW }),
  })
  await start($)
  const first = ask($, 'MCP 서버가 뭐야?')
  await w.clock.settle()
  await ask($, '방금 설명이 잘 와닿지 않아')
  release()
  expect((await first).context?.at(-1)).toBe(TURN_INSTRUCTION)
  await $.turn.start({ text: '', turnId: 't1' })
  await $.tool.call({ tool: TOOL, ...VALID })
  expect(w.saved()).toMatchObject([{ turnId: 't1', reask: true }])
})

test('an earlier slow classify does not undo a later skipped prompt', async ($, on) => {
  let release = () => {}
  const w = world(on, { classify: () => new Promise(r => (release = () => r({ value: DRAW }))) })
  await start($)
  const first = ask($, 'MCP 서버가 뭐야?')
  await w.clock.settle()
  await $.prompt.submit({ text: '/compact', command: { name: 'compact', args: '' }, wait: false, origin: ORIGIN })
  release()
  await first
  await $.turn.start({ text: '', turnId: 't1' })
  await answer($, 't1')
  await w.clock.settle()
  expect(w.completed).toEqual([])
})

const OVER = { classify: (t: string) => ({ value: t === '테스트를 처음부터 끝까지 다시 돌려 줘' ? NONE : DRAW }) }

// 실제 세션 회귀: 도는 턴(sleep)에 개념 질문을 치면 그 질문은 다음 턴으로 돌았고, 도는 턴에 엉뚱한 대신 그리기가 붙었다.
test('a question typed over a running turn draws in the next turn, not the running one', async ($, on) => {
  const w = world(on, OVER)
  await start($)
  await ask($, '테스트를 처음부터 끝까지 다시 돌려 줘')
  await $.turn.start({ text: '', turnId: 't1' })
  const out = await into($, 'MCP 서버가 뭐야?', 't1')
  expect(out.context?.at(-1)).toBe(TURN_INSTRUCTION)
  await answer($, 't1')
  await w.clock.settle()
  expect(w.completed).toEqual([])
  await $.turn.start({ text: '', turnId: 't2' })
  await answer($, 't2')
  await w.clock.settle()
  expect(w.completed).toHaveLength(1)
  expect(w.logs).toEqual(['대신 그리기 실패 (t2): empty-reply'])
})

test('a submission for a typed-over question is numbered in the next turn', async ($, on) => {
  const w = world(on, OVER)
  await start($)
  await ask($, '테스트를 처음부터 끝까지 다시 돌려 줘')
  await $.turn.start({ text: '', turnId: 't1' })
  await into($, 'MCP 서버가 뭐야?', 't1')
  await answer($, 't1')
  await $.turn.start({ text: '', turnId: 't2' })
  await $.tool.call({ tool: TOOL, ...VALID })
  await answer($, 't2')
  await w.clock.settle()
  expect(w.saved()).toMatchObject([{ id: 't2-1', turnId: 't2', reask: false, via: 'agent' }])
  expect(w.completed).toEqual([])
})

test('a re-ask typed over a running turn marks the next turn reask', async ($, on) => {
  const w = world(on, OVER)
  await start($)
  await ask($, '테스트를 처음부터 끝까지 다시 돌려 줘')
  await $.turn.start({ text: '', turnId: 't1' })
  await into($, '방금 설명이 잘 와닿지 않아', 't1')
  await answer($, 't1')
  await $.turn.start({ text: '', turnId: 't2' })
  await $.tool.call({ tool: TOOL, ...VALID })
  expect(w.saved()).toMatchObject([{ id: 't2-1', reask: true }])
})

test('a question typed over a running turn that needs no drawing leaves the next turn without one', async ($, on) => {
  const w = world(on, { classify: () => ({ value: NONE }) })
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  await into($, '로그도 처음부터 끝까지 다 봐 줘', 't1')
  await answer($, 't1')
  await $.turn.start({ text: '', turnId: 't2' })
  await answer($, 't2')
  await w.clock.settle()
  expect(w.completed).toEqual([])
})

test('a typed-over question classified last wins over an earlier slow one', async ($, on) => {
  let release = () => {}
  const w = world(on, {
    classify: t => (t === 'MCP 서버가 뭐야?' ? new Promise(r => (release = () => r({ value: DRAW }))) : { value: NONE }),
  })
  await start($)
  await $.turn.start({ text: '', turnId: 't0' })
  const first = ask($, 'MCP 서버가 뭐야?')
  await w.clock.settle()
  await into($, '로그도 처음부터 끝까지 다 봐 줘', 't0')
  release()
  await first
  await answer($, 't0')
  await $.turn.start({ text: '', turnId: 't1' })
  await answer($, 't1')
  await w.clock.settle()
  expect(w.completed).toEqual([])
})

// ---- 로컬 웹 보드 · 따라가기 ----
const WEB = { CLAUDE_CODE_ENTRYPOINT: 'cli', USERPROFILE: HOME }
const DESKTOP = { CLAUDE_CODE_ENTRYPOINT: 'claude-desktop', USERPROFILE: HOME }
const URL = 'http://127.0.0.1:47615/'
const submit = async ($: any, turnId: string) => {
  await $.turn.start({ text: '', turnId })
  return $.tool.call({ tool: TOOL, ...VALID })
}

test('outside Orca: a saved diagram starts the web board and tells its address once', async ($, on) => {
  const w = world(on, { env: WEB })
  await start($)
  expect(w.commands).toEqual(['concept-board'])
  await ask($, 'MCP 서버가 뭐야?')
  expect(await submit($, 't1')).toMatchObject({ result: '저장됨' })
  await w.clock.settle()
  await w.clock.advance(0)
  expect(w.runs).toEqual([['node', expect.stringMatching(/\\web\\server\.mjs$/), 'ensure']])
  expect(w.toasts).toEqual([`개념 보드: ${URL}`])
  expect(w.status).toEqual([`개념 보드: ${URL}`])
  await ask($, '하나 더')
  await submit($, 't2')
  await w.clock.settle()
  await w.clock.advance(0)
  expect(w.runs).toHaveLength(2) // 서버가 쉬다 꺼졌으면 다시 띄운다
  expect([w.toasts.length, w.status.length]).toEqual([1, 1])
})

test('the desktop app is outside Orca too', async ($, on) => {
  const w = world(on, { env: DESKTOP })
  await start($)
  expect(w.commands).toEqual(['concept-board'])
  await submit($, 't1')
  await w.clock.settle()
  await w.clock.advance(0)
  expect(w.runs).toHaveLength(1)
})

test('inside Orca: no web board, no command', async ($, on) => {
  const w = world(on)
  await start($)
  await ask($, 'MCP 서버가 뭐야?')
  await submit($, 't1')
  await w.clock.settle()
  await w.clock.advance(0)
  expect([w.runs, w.commands, w.toasts]).toEqual([[], [], []])
})

test('/concept-board answers the address for the person only', async ($, on) => {
  const w = world(on, { env: WEB })
  await start($)
  expect(await $.command.run({ command: 'concept-board', args: '', origin: ORIGIN } as never)).toMatchObject({ text: `개념 보드: ${URL}`, isTextDisplayOnly: true })
  expect(w.runs).toHaveLength(1)
})

test('no node: the reason is logged, shown once, and the diagram is still saved', async ($, on) => {
  const w = world(on, { env: WEB, run: 'missing' })
  await start($)
  await submit($, 't1')
  await submit($, 't2')
  await w.clock.settle()
  await w.clock.advance(0)
  const why = '웹 보드에는 Node.js 20 이상이 필요하다(node 를 찾지 못했다)'
  expect(w.toasts).toEqual([why])
  expect(w.logs.filter(l => l === why)).toHaveLength(2)
  expect(w.saved()).toHaveLength(2)
  expect(await $.command.run({ command: 'concept-board', args: '', origin: ORIGIN } as never)).toMatchObject({ text: why })
})

test('a new session tells the address again', async ($, on) => {
  const w = world(on, { env: WEB })
  await start($)
  await submit($, 't1')
  await w.clock.settle()
  await w.clock.advance(0)
  await start($)
  await submit($, 't2')
  await w.clock.settle()
  await w.clock.advance(0)
  expect(w.toasts).toEqual([`개념 보드: ${URL}`, `개념 보드: ${URL}`])
})

// 포커스(엔진 값 focus)가 바뀔 때의 기록은 시험 키트가 엔진 값을 바꿀 수 없어(시험의 $ 에 state 가 없다) 실제 세션에서 확인한다.
// 규칙(onFocus)은 lib/follow.spec.ts.

test('a question the person sent is written (for windows whose focus is unknown); agent mail is not', async ($, on) => {
  const w = world(on, { env: DESKTOP })
  await start($)
  await $.prompt.submit({ text: '──── From: A ────\n일', wait: false, origin: { kind: 'sdk' } })
  expect(w.followed()).toBeUndefined()
  await $.prompt.submit({ text: '이게 뭐야', wait: false, origin: { kind: 'sdk' } })
  expect(w.followed()).toMatchObject({ session: 'plan2-a', why: 'prompt' })
})

test('a session that sends no diagrams writes nothing to follow', async ($, on) => {
  const w = world(on, { env: { CLAUDE_CODE_ENTRYPOINT: 'orca', ORCA_TERMINAL_HANDLE: 'structworker_x', USERPROFILE: HOME } })
  await start($)
  await ask($, '이게 뭐야')
  expect(w.followed()).toBeUndefined()
})

test('a failed follow write is logged and the question goes on', async ($, on) => {
  const w = world(on, { env: WEB, renameFails: true })
  await start($)
  const out = await ask($, 'MCP 서버가 뭐야?')
  expect(out.context?.at(-1)).toBe(TURN_INSTRUCTION)
  expect(w.logs.some(l => l.startsWith('따라가기 기록 실패'))).toBe(true)
})

// ── 판별 건너뛰기 · 절약 모드 · 토큰 기록 (0.6.0) ──

test('short orders, commands typed as text and shell input skip classify; re-ask is still seen first', async ($, on) => {
  const w = world(on)
  await start($)
  for (const t of ['응', '계속 진행해줘.', '/progress', '!git status']) expect((await ask($, t)).context).toBeUndefined()
  expect(w.classified).toEqual([])
  // 짧아도 되묻기는 그림을 강제하고, 짧아도 질문 낱말이 있으면 판별한다
  expect((await ask($, '헷갈려')).context?.at(-1)).toBe(TURN_INSTRUCTION)
  expect((await ask($, 'kb가 뭔데')).context?.at(-1)).toBe(TURN_INSTRUCTION)
  expect(w.classified).toEqual(['kb가 뭔데'])
  expect(w.usage().map(r => [r.kind, r.reason])).toEqual([
    ['tool', undefined], ['skip', 'short'], ['skip', 'short'], ['skip', 'command'], ['skip', 'shell'], ['classify', undefined],
  ])
})

test('a short prompt that carries an image is classified', async ($, on) => {
  const w = world(on)
  await start($)
  await $.prompt.submit({ text: '이거', wait: false, origin: ORIGIN, attachments: [{ type: 'image', mediaType: 'image/png', data: '' }] as never })
  expect(w.classified).toEqual(['이거'])
})

test('saver mode: a first question is not classified, a re-ask still draws', { options: { saver: true } }, async ($, on) => {
  const w = world(on)
  await start($)
  expect((await ask($, 'MCP 서버가 정확히 뭐야?')).context).toBeUndefined()
  expect((await ask($, '방금 설명이 잘 와닿지 않아')).context?.at(-1)).toBe(TURN_INSTRUCTION)
  expect(w.classified).toEqual([])
  expect(w.usage().filter(r => r.kind === 'skip')).toMatchObject([{ reason: 'saver', saver: true }])
  expect(w.saverShown()).toMatchObject({ saver: true })
})

test('saver mode is off by default and follows /config without a reload', async ($, on) => {
  const w = world(on)
  on('config.set', (_, e) => ({ value: e.value }))
  await start($)
  expect(w.saverShown()).toMatchObject({ saver: false })
  await ask($, 'MCP 서버가 정확히 뭐야?')
  expect(w.classified).toHaveLength(1)
  const row = { previous: false, provider: { plugin: 'concept-board', tier: 'user' }, origin: { kind: 'composer' } }
  await $.config.set({ key: 'concept-board.saver', value: true, ...row } as never)
  expect(w.saverShown()).toMatchObject({ saver: true })
  await ask($, 'MCP 서버가 정확히 뭐야?')
  expect(w.classified).toHaveLength(1)
  // 다른 플러그인의 같은 이름 칸은 따르지 않는다
  await $.config.set({ key: 'other.saver', value: false, ...row, provider: { plugin: 'other', tier: 'user' } } as never)
  await ask($, 'MCP 서버가 정확히 뭐야?')
  expect(w.classified).toHaveLength(1)
  await $.config.set({ key: 'concept-board.saver', value: false, ...row, previous: true } as never)
  await ask($, 'MCP 서버가 정확히 뭐야?')
  expect(w.classified).toHaveLength(2)
})

test('usage: one file per event under the local day, classify and diagram estimated, fallback and turn measured', async ($, on) => {
  const w = world(on, {
    complete: () => ({ isAnswered: true, text: JSON.stringify(VALID), usage: { input_tokens: 900, output_tokens: 120, cache_read_input_tokens: 5, cache_creation_input_tokens: 7 } }),
    turnUsage: { input_tokens: 4000, output_tokens: 300, cache_read_input_tokens: 20000, cache_creation_input_tokens: 10, model: 'm' },
  })
  await start($)
  await ask($, 'MCP 서버가 정확히 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  await answer($, 't1')
  await w.clock.settle()
  await ask($, 'kaniko 는 정확히 뭐야?')
  await $.turn.start({ text: '', turnId: 't2' })
  expect(await $.tool.call({ tool: TOOL, ...VALID })).toMatchObject({ result: '저장됨' })
  await answer($, 't2')
  const u = w.usage()
  const day = /\\usage\\(\d{4}-\d\d-\d\d)\\([\w-]+)-(\d+)\.json$/
  const at = u.map(r => r.path.match(day)!)
  expect(at.map(m => m[3])).toEqual(u.map((_, i) => String(i + 1)))
  expect(new Set(at.map(m => m[2])).size).toBe(1)
  expect(u.every(r => r.v === 1 && r.saver === false && r.sid === at[0][2])).toBe(true)
  expect(u.map(r => r.kind)).toEqual(['tool', 'classify', 'turn', 'fallback', 'classify', 'diagram', 'turn'])
  expect(u[1]).toMatchObject({ chars: 'MCP 서버가 정확히 뭐야?'.length, est: true, label: DRAW })
  expect(u[2]).toMatchObject({ in: 4000, out: 300, cacheRead: 20000, cacheWrite: 10, est: false, drew: false })
  expect(u[3]).toMatchObject({ in: 900, out: 120, cacheRead: 5, cacheWrite: 7, est: false, ok: true })
  expect(u[3].promptChars).toBe(w.completed[0].length)
  expect(u[5]).toMatchObject({ via: 'agent', chars: JSON.stringify(VALID).length, est: true })
  expect(u[6]).toMatchObject({ drew: true })
})

test('usage: a turn that did not need a drawing records nothing; a failed write only logs', async ($, on) => {
  const w = world(on, { classify: () => ({ value: NONE }), usageFails: true, turnUsage: { ...USAGE, model: 'm' } })
  await start($)
  await ask($, 'MCP 서버가 정확히 뭐야?')
  await $.turn.start({ text: '', turnId: 't1' })
  await answer($, 't1')
  await w.clock.settle()
  expect(w.usage()).toEqual([])
  expect(w.logs.filter(l => l.startsWith('토큰 기록 실패: '))).toHaveLength(2)
})

test('a wrong submission gets the detailed rules the short tool description left out', async ($, on) => {
  world(on)
  await start($)
  const out = await $.tool.call({ tool: TOOL, title: '빈 그림', nodes: [] })
  expect(out.deny).toEndWith(`\n\n${DENY_RULES}`)
  expect(TOOL_DESCRIPTION.length).toBeLessThan(400)
})
