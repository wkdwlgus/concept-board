import type { EngineInterface, Register } from 'claude-code'
import { classifyInput } from '../lib/classify-input.ts'
import { buildDiagramFile, checkDiagramInput, DIAGRAM_INPUT_SCHEMA, type DiagramInput, type DiagramMeta } from '../lib/diagram.ts'
import { modelSchema, toFallbackInput } from '../lib/fallback.ts'
import { focusFile, onFocus, onPrompt, writeFollow, type FollowWhy } from '../lib/follow.ts'
import { inboxDir, writeDiagram } from '../lib/inbox.ts'
import { isAgentMail, isReask } from '../lib/reask.ts'
import { boardFor, sessionLabel, sessionPlace } from '../lib/session-kind.ts'
import { skipReason } from '../lib/skip.ts'
import { estTokens, usageDir, usageLog, type UsageLine } from '../lib/usage.ts'
import { CLASSIFY_LABELS, DENY_HEAD, DENY_RULES, fallbackPrompt, TOOL_DESCRIPTION, TURN_INSTRUCTION } from '../lib/texts.ts'
import { ensureWeb, webText } from '../lib/web.ts'

const TOOL = 'mcp__concept-board__submit_diagram'
const CLASSIFY_MS = 2500
// 도구 inputSchema 는 DIAGRAM_INPUT_SCHEMA 그대로, 모델의 구조화 출력에는 API 가 받는 모양만.
const FALLBACK_SCHEMA = modelSchema(DIAGRAM_INPUT_SCHEMA) as Record<string, unknown>

type Need = { draw: boolean; reask: boolean }
type Turn = Need & { id: string; submitted: number }
// follow: 웹 보드 따라가기 기록 파일. web: Orca 밖(아무 터미널 · 데스크톱 앱)이라 그림을 로컬 웹 보드로 본다.
type Place = { meta: Pick<DiagramMeta, 'session' | 'sessionKind' | 'workspacePath' | 'project'>; inbox: string; follow: string; web: boolean }

const NO_DRAW: Need = { draw: false, reask: false }
// shortcut: 모드가 다시 로드되면 진행 중인 턴의 상태와 place 를 잊어, session.start 가 다시 돌 때까지 제출은 거절되고 판별은 멈춘다, 문제가 보이면 $.state 로 옮긴다
let place: Place | undefined
let pending: Need = NO_DRAW
let turn: Turn | undefined
// 프롬프트의 차례. 늦게 끝난 앞 판별이 뒤 프롬프트의 pending 을 덮지 않게 한다.
let asked = 0
// 웹 보드 주소를 이 세션에 알렸나 / 실패를 알렸나. 둘 다 세션마다 한 번.
let toldWeb = false
let warned = false
// 따라가기 기록의 임시 파일 이름: 세션마다 달라 두 세션이 동시에 써도 섞이지 않는다.
const tag = Math.random().toString(36).slice(2, 10)
// 절약 모드: 처음 묻는 질문은 판별하지 않고 되묻기만 그림을 강제한다. 모드 설정(/config)의 saver.
let saver = false
let log: ReturnType<typeof usageLog> | undefined
// 기다리지 않는다: 기록이 프롬프트 · 턴을 늦추지 않게. 실패는 로그에만 남긴다.
const record = ($: EngineInterface, line: UsageLine) =>
  void log?.({ write: (p: string, t: string) => $.fs.write(p, t) }, line, saver).catch(err => $.ui.log(`토큰 기록 실패: ${why(err)}`))
// 보드가 절약 모드 표시를 읽는 곳.
let saverFile: string | undefined
const showSaver = ($: EngineInterface) =>
  saverFile ? $.fs.write(saverFile, JSON.stringify({ saver, at: new Date().toISOString() })).catch(() => undefined) : undefined

const why = (err: unknown) => (err instanceof Error ? err.message : String(err))

const folder = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? p

// 판별 입력 토큰은 어림이다: classify 는 사용량을 돌려주지 않는다(모델 쪽 지시문은 몰라서 질문과 이름표만 센다).
const LABELS = Object.keys(CLASSIFY_LABELS)
const classifyIn = (text: string) => estTokens(text) + estTokens(LABELS.join('\n'))

// 시간 초과·실패·모르는 이름표는 모두 "그림 필요 없음". 진 쪽 Promise 는 거절해도 잡혀 있다.
async function needsDrawing($: EngineInterface, text: string): Promise<boolean> {
  const input = classifyInput(text)
  const stop = new AbortController()
  const label = await Promise.race([
    $.model.classify(input, LABELS).catch(() => undefined),
    $.clock.sleep(CLASSIFY_MS, { signal: stop.signal }).catch(() => undefined),
  ])
  stop.abort()
  record($, { kind: 'classify', chars: text.length, in: classifyIn(input), est: true, label: label ?? null })
  return label !== undefined && CLASSIFY_LABELS[label] === 'draw'
}

const skipped = ($: EngineInterface, reason: 'command' | 'shell' | 'short' | 'saver', text: string): Need => {
  record($, { kind: 'skip', reason, chars: text.length, in: classifyIn(text), est: true })
  return NO_DRAW
}

async function save($: EngineInterface, input: DiagramInput, meta: Pick<DiagramMeta, 'id' | 'turnId' | 'reask' | 'via' | 'createdAt'>) {
  if (!place) throw new Error('그림을 보내는 세션이 아니다')
  const fs = { write: (p: string, t: string) => $.fs.write(p, t), rename: (a: string, b: string) => $.fs.rename(a, b) }
  return writeDiagram(fs, place.inbox, buildDiagramFile(input, { ...place.meta, ...meta }))
}

async function follow($: EngineInterface, reason: FollowWhy) {
  if (!place) return
  const fs = { write: (p: string, t: string) => $.fs.write(p, t), rename: (a: string, b: string) => $.fs.rename(a, b) }
  const { session, workspacePath } = place.meta
  await writeFollow(fs, place.follow, tag, { session, workspacePath, at: new Date().toISOString(), why: reason }).catch(err =>
    $.ui.log(`따라가기 기록 실패: ${why(err)}`),
  )
}

/** 웹 보드 서버를 띄우고(떠 있으면 그대로) 주소를 이 세션에 한 번 알린다. 돌려주는 글은 /concept-board 의 답. */
async function showWeb($: EngineInterface): Promise<string> {
  const r = await ensureWeb((argv, init) => $.process.run(argv, init), $.plugin.root)
  if ('error' in r) {
    $.ui.log(r.error)
    if (!warned) $.ui.toast(r.error, { timeoutMs: 15000 })
    warned = true
    return r.error
  }
  if (!toldWeb) {
    $.ui.toast(webText(r.url), { timeoutMs: 15000 })
    $.ui.status(webText(r.url))
  }
  toldWeb = true
  return webText(r.url)
}

// 그림을 저장한 뒤 부른다. 서버가 쉬다 꺼졌으면 다시 띄운다. 턴을 붙잡지 않게 띄워 두고 돌아간다.
const afterSave = ($: EngineInterface) => {
  if (place?.web) $.clock.after(0, () => void showWeb($))
}

async function drawInstead($: EngineInterface, t: Turn, answer: string) {
  try {
    const prompt = fallbackPrompt(answer)
    const r = await $.model.complete({
      model: 'haiku',
      prompt,
      schema: FALLBACK_SCHEMA,
      maxTokens: 4000,
      timeoutMs: 60000,
    })
    const u = r.usage
    record($, {
      kind: 'fallback', promptChars: prompt.length, in: u.input_tokens, out: u.output_tokens,
      cacheRead: u.cache_read_input_tokens, cacheWrite: u.cache_creation_input_tokens, est: false, ok: r.isAnswered,
    })
    if (!r.isAnswered) throw new Error(r.reason === 'api-error' ? `api-error ${r.status} ${r.error}` : r.reason)
    const input = toFallbackInput(r.text)
    if (!input) throw new Error('형식에 맞지 않는 답')
    await save($, input, { id: `${t.id}-f`, turnId: t.id, reask: t.reask, via: 'fallback', createdAt: new Date().toISOString() })
    afterSave($)
  } catch (err) {
    $.ui.log(`대신 그리기 실패 (${t.id}): ${why(err)}`)
  }
}

export const register: Register = (on, options) => {
  saver = options.saver === true

  // /config 에서 바꾼 값. 모듈을 다시 읽지 않아도 곧바로 따른다.
  on('config.set', async ($, e, next) => {
    const out = await next(e)
    if (out.value !== undefined && e.key.endsWith('.saver') && e.provider.plugin.startsWith('concept-board')) {
      saver = out.value === true
      await showSaver($)
    }
    return out
  })

  on('session.start', async ($, e, next) => {
    const out = await next(e)
    place = undefined
    pending = NO_DRAW
    turn = undefined
    toldWeb = false
    warned = false
    const [entrypoint, terminalHandle, childSession, userProfile = ''] = await Promise.all([
      $.env.get('CLAUDE_CODE_ENTRYPOINT'),
      $.env.get('ORCA_TERMINAL_HANDLE'),
      $.env.get('CLAUDE_CODE_CHILD_SESSION'),
      $.env.get('USERPROFILE'),
    ])
    const sid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    log = usageLog(usageDir(userProfile), sid, () => new Date())
    const where = sessionPlace({ entrypoint, terminalHandle, childSession, cwd: e.cwd, userProfile })
    if (!where.send) return out
    const copy = await $.vcs.detect({ path: e.cwd }).catch(() => null)
    const root = copy?.root ?? e.cwd
    // 보낼 곳에서만 등록한다: 워커·-p 의 도구 목록을 늘리지 않는다.
    await $.tool.register({ name: 'submit_diagram', description: TOOL_DESCRIPTION, inputSchema: DIAGRAM_INPUT_SCHEMA, isDeferred: false })
    // 도구 설명은 이 세션의 모든 요청에 실린다(대개 캐시 읽기). 세션마다 한 번 크기를 적는다.
    const told = TOOL_DESCRIPTION + JSON.stringify(DIAGRAM_INPUT_SCHEMA)
    record($, { kind: 'tool', chars: told.length, in: estTokens(told), est: true })
    // 등록이 된 뒤에만 둔다: 없는 도구를 부르라는 지시를 붙이지 않게.
    const web = boardFor({ entrypoint, terminalHandle }) === 'web'
    if (web) await $.command.register({ name: 'concept-board', description: '개념 보드(웹)를 띄우고 주소를 보여 준다' })
    place = {
      meta: { session: sessionLabel(where, root), sessionKind: where.kind, workspacePath: root, project: folder(copy?.mainRoot ?? root) },
      inbox: inboxDir(userProfile),
      follow: focusFile(userProfile),
      web,
    }
    saverFile = `${usageDir(userProfile)}\\saver.json`
    await showSaver($)
    return out
  })

  on('command.run', { command: 'concept-board' }, async $ => ({ text: await showWeb($), isTextDisplayOnly: true }))

  // 이 세션 창이 포커스를 얻으면 웹 보드가 이 세션을 메인으로 본다(Windows Terminal · Orca 터미널에서 확인, 데스크톱 앱은 늘 unknown).
  on('state.set', { plugin: 'engine', key: 'focus' }, async ($, e, next) => {
    const out = await next(e)
    const reason = onFocus(e.value)
    if (reason) await follow($, reason)
    return out
  })

  on('prompt.submit', async ($, e, next) => {
    if (!place) return next(e)
    // 포커스를 모르는 곳(데스크톱 앱)은 사람이 질문한 세션을 따라간다
    const followWhy = onPrompt(e)
    if (followWhy) await follow($, followWhy)
    const mine = ++asked
    // 건너뛰는 프롬프트도 pending 을 비운다: 판별만 하고 턴이 시작되지 않은 프롬프트의 그림 필요를 다음 턴이 물려받지 않게.
    // 되묻기를 먼저 본다. 그다음 명령 · 셸 · 짧은 지시(그림이 붙은 프롬프트는 짧아도 판별), 절약 모드면 판별하지 않는다.
    const skip = e.attachments?.length ? undefined : skipReason(e.text)
    const need: Need =
      e.command || e.isMeta || isAgentMail(e.text) ? NO_DRAW
      : isReask(e.text) ? { draw: true, reask: true }
      : skip ? skipped($, skip, e.text)
      : saver ? skipped($, 'saver', e.text)
      : { draw: await needsDrawing($, e.text), reask: false }
    // 턴 중에 친 프롬프트(e.turnId 있음)도 도는 턴이 아니라 다음 턴으로 시작한다(실제 세션 확인).
    // shortcut: 도는 턴 안으로 바로 들어가는 전달(동료 메시지·작업 알림)도 다음 턴의 판별로 넘긴다, 그런 전달에 엉뚱한 대신 그리기가 보이면 e.origin 으로 가른다
    if (mine === asked) pending = need
    return need.draw ? next({ ...e, context: [...(e.context ?? []), TURN_INSTRUCTION] }) : next(e)
  }).catch(($, e, next) => next(e))

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      turn = { id: e.turnId, ...pending, submitted: 0 }
      pending = NO_DRAW
    }
    return next(e)
  })

  // tool.run 이 아니라 여기서 답한다: tool.run 은 기본 권한 모드에서 확인 창을 띄운다(계획 0 확인 2).
  on('tool.call', { tool: TOOL }, async ($, e) => {
    const { tool, tool_use_id, agentId, requestMeta, ...input } = e
    // 하위 에이전트는 보내지 않는 곳이다(설계 5-4). 받으면 주 턴의 제출로 세어 대신 그리기를 막는다.
    if (agentId !== undefined) return { deny: '하위 에이전트는 그림을 내지 않는다' }
    const errors = checkDiagramInput(input)
    if (errors.length > 0) return { deny: `${DENY_HEAD}\n${errors.join('\n')}\n\n${DENY_RULES}` }
    const createdAt = new Date().toISOString()
    // id 가 파일 이름에 들어가므로 createdAt 의 : . 를 파일 이름 규칙처럼 - 로 바꾼다(엔진이 : 를 거절한다).
    const t = turn ?? { id: `manual-${createdAt.replace(/[:.]/g, '-')}`, ...NO_DRAW, submitted: 0 }
    try {
      await save($, input as DiagramInput, { id: `${t.id}-${t.submitted + 1}`, turnId: t.id, reask: t.reask, via: 'agent', createdAt })
    } catch (err) {
      return { deny: `저장하지 못했다: ${why(err)}` }
    }
    t.submitted += 1
    afterSave($)
    // 그림 데이터는 본 모델이 쓴 출력 토큰이고, 이 턴의 맥락에도 남는다.
    const drawn = JSON.stringify(input)
    record($, { kind: 'diagram', via: 'agent', chars: drawn.length, out: estTokens(drawn), est: true })
    return { result: '저장됨' }
  }).catch(($, e, next) => ({ deny: `저장하지 못했다: ${next.error.message ?? next.error.kind}` }))

  on('turn.complete', async ($, e, next) => {
    const out = await next(e)
    if (e.agentId !== undefined) return out
    const t = turn
    turn = undefined
    // 그림을 내라고 한 턴의 실측 사용량: 그림 데이터가 턴 전체에서 차지하는 몫을 볼 수 있게.
    const u = out.usage
    if (u && t?.id === e.turnId && t.draw)
      record($, {
        kind: 'turn', in: u.input_tokens, out: u.output_tokens, cacheRead: u.cache_read_input_tokens,
        cacheWrite: u.cache_creation_input_tokens, est: false, drew: t.submitted > 0,
      })
    // 기다리면 턴이 그만큼 늦게 끝나므로 띄워 두고 바로 돌아간다.
    if (e.reason === 'answer' && t?.id === e.turnId && t.draw && t.submitted === 0)
      $.clock.after(0, () => void drawInstead($, t, e.answer))
    return out
  })
}
