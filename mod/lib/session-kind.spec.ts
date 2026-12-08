import { expect, test } from 'vitest'
import { boardFor, sessionLabel, sessionPlace } from './session-kind.ts'

const P = 'C:\\Users\\dev'
const BOTS = `${P}\\.orca\\bots`

test.each([
  [{ entrypoint: 'cli', terminalHandle: 'term_1', cwd: 'C:\\w\\a' }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', cwd: 'C:\\w\\a' }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', cwd: `${P}\\.orca\\bots\\brainstormer` }, { send: true, kind: 'bot', bot: 'brainstormer' }],
  [{ entrypoint: 'orca', terminalHandle: 'structworker_ab', cwd: 'C:\\w\\a' }, { send: false, why: 'worker' }],
  [{ entrypoint: 'sdk-cli', terminalHandle: 'term_1', cwd: 'C:\\w\\a' }, { send: false, why: 'print' }],
  [{ entrypoint: 'cli', terminalHandle: 'structworker_ab', cwd: 'C:\\w\\a' }, { send: false, why: 'worker' }],
  [{ cwd: 'C:\\w\\a' }, { send: false, why: 'unknown' }],
  [{ entrypoint: 'vscode', cwd: 'C:\\w\\a' }, { send: false, why: 'unknown' }],
  [{ entrypoint: 'claude-desktop', cwd: 'C:\\w\\a' }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'claude-desktop', childSession: '1', cwd: 'C:\\w\\a' }, { send: false, why: 'child' }],
  // 워커 안에서 띄운 claude -p 는 환경변수를 물려받는다. 어느 쪽이든 안 보내지만 이유는 worker 로 고정.
  [{ entrypoint: 'sdk-cli', terminalHandle: 'structworker_ab', cwd: 'C:\\w\\a' }, { send: false, why: 'worker' }],
  [{ entrypoint: 'cli', terminalHandle: 'my_structworker_ab', cwd: 'C:\\w\\a' }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', terminalHandle: '', cwd: 'C:\\w\\a' }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'sdk-cli', cwd: 'C:\\w\\a' }, { send: false, why: 'print' }],
  [{ entrypoint: '', cwd: 'C:\\w\\a' }, { send: false, why: 'unknown' }],
  [{ entrypoint: 'ORCA', cwd: 'C:\\w\\a' }, { send: false, why: 'unknown' }],
  // 봇 판정: 대소문자 무시, 끝 역슬래시 무시, 바로 아래 폴더만, cli 는 봇이 아니다.
  [{ entrypoint: 'orca', cwd: `${BOTS}\\brainstormer\\` }, { send: true, kind: 'bot', bot: 'brainstormer' }],
  [{ entrypoint: 'orca', cwd: `${BOTS}\\brainstormer\\\\` }, { send: true, kind: 'bot', bot: 'brainstormer' }],
  [{ entrypoint: 'orca', cwd: `${P.toUpperCase()}\\.ORCA\\BOTS\\Brain` }, { send: true, kind: 'bot', bot: 'Brain' }],
  [{ entrypoint: 'orca', cwd: `${P.toLowerCase()}\\.orca\\bots\\Brain` }, { send: true, kind: 'bot', bot: 'Brain' }],
  [{ entrypoint: 'orca', cwd: `${BOTS}\\x\\sub` }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', cwd: `${BOTS}\\x\\sub\\` }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', cwd: BOTS }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', cwd: `${BOTS}\\` }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', cwd: `${BOTS}x\\a` }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', cwd: 'C:\\Users\\other\\.orca\\bots\\a' }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', cwd: `${P}x\\.orca\\bots\\a` }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', cwd: `${P}\\sub\\.orca\\bots\\a` }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'cli', terminalHandle: 'term_1', cwd: `${BOTS}\\a` }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', cwd: `${BOTS}\\한글 봇` }, { send: true, kind: 'bot', bot: '한글 봇' }],
  [{ entrypoint: 'orca', cwd: '' }, { send: true, kind: 'workspace' }],
  // Orca 채팅·봇 채팅의 Bash 가 띄운 claude -p: entrypoint orca 를 물려받고 핸들은 없다.
  [{ entrypoint: 'orca', childSession: '1', cwd: 'C:\\w\\a' }, { send: false, why: 'child' }],
  [{ entrypoint: 'orca', childSession: '1', cwd: `${BOTS}\\brainstormer` }, { send: false, why: 'child' }],
  [{ entrypoint: 'cli', terminalHandle: 'term_1', childSession: '1', cwd: 'C:\\w\\a' }, { send: false, why: 'child' }],
  [{ entrypoint: 'orca', terminalHandle: 'structworker_ab', childSession: '1', cwd: 'C:\\w\\a' }, { send: false, why: 'child' }],
  [{ entrypoint: 'orca', childSession: '', cwd: 'C:\\w\\a' }, { send: true, kind: 'workspace' }],
  [{ entrypoint: 'orca', childSession: '', cwd: `${BOTS}\\brainstormer` }, { send: true, kind: 'bot', bot: 'brainstormer' }],
  // 접두 길이보다 긴데 뒤에 역슬래시가 없는 경로: 접두 비교가 없으면 봇으로 잘못 읽힌다.
  [{ entrypoint: 'orca', cwd: `C:\\w\\${'a'.repeat(40)}` }, { send: true, kind: 'workspace' }],
])('%o', (env, want) => expect(sessionPlace({ userProfile: P, ...env })).toEqual(want))

test('userProfile with trailing backslash or forward slashes', () => {
  const cwd = `${BOTS}\\a`
  expect(sessionPlace({ entrypoint: 'orca', cwd, userProfile: `${P}\\` })).toEqual({ send: true, kind: 'bot', bot: 'a' })
  expect(sessionPlace({ entrypoint: 'orca', cwd: 'C:/Users/dev/.orca/bots/a', userProfile: P })).toEqual({
    send: true, kind: 'bot', bot: 'a',
  })
  expect(sessionPlace({ entrypoint: 'orca', cwd, userProfile: 'C:/Users/dev' })).toEqual({
    send: true, kind: 'bot', bot: 'a',
  })
})

test('labels', () => {
  expect(sessionLabel({ kind: 'workspace' }, 'C:\\Users\\dev\\orca\\workspaces\\mcp-server\\plan2-a')).toBe('plan2-a')
  expect(sessionLabel({ kind: 'workspace' }, 'C:\\w\\plan2-a\\')).toBe('plan2-a')
  expect(sessionLabel({ kind: 'workspace' }, 'C:\\w\\plan2-a\\\\')).toBe('plan2-a')
  expect(sessionLabel({ kind: 'workspace' }, 'C:/w/plan2-a/')).toBe('plan2-a')
  expect(sessionLabel({ kind: 'workspace' }, 'plan2-a')).toBe('plan2-a')
  expect(sessionLabel({ kind: 'workspace', bot: 'ignored' }, 'C:\\w\\a')).toBe('a')
  expect(sessionLabel({ kind: 'bot', bot: 'brainstormer' }, 'x')).toBe('brainstormer 봇')
})

test.each([
  [{ entrypoint: 'orca' }, 'orca'],
  [{ entrypoint: 'cli', terminalHandle: 'term_1' }, 'orca'],
  [{ entrypoint: 'cli' }, 'web'],
  [{ entrypoint: 'cli', terminalHandle: '' }, 'web'],
  [{ entrypoint: 'claude-desktop' }, 'web'],
  [{}, 'web'],
])('board for %o is %s', (env, want) => {
  expect(boardFor(env)).toBe(want)
})
