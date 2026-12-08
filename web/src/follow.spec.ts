import { describe, expect, test } from 'vitest'
import type { DiagramFile } from '../../orca-plugin/src/lib/types'
import { Follow, readRecord, sessionsOf, targetOf, type FocusRecord } from './follow'

const rec: FocusRecord = { session: 'app', workspacePath: 'C:\\w\\app', at: '2026-12-08T03:00:00.000Z', why: 'focus' }

test('a record written by the mod is read back', () => {
  expect(readRecord(JSON.stringify(rec))).toEqual(rec)
  expect(readRecord(JSON.stringify({ ...rec, why: 'prompt', extra: 1 }))).toEqual({ ...rec, why: 'prompt' })
})

test.each([
  ['half written', '{"session":"app",'],
  ['empty file', ''],
  ['null', 'null'],
  ['a list', '[]'],
  ['a string', '"x"'],
  ['no session', JSON.stringify({ ...rec, session: undefined })],
  ['empty session', JSON.stringify({ ...rec, session: '' })],
  ['no path', JSON.stringify({ ...rec, workspacePath: undefined })],
  ['empty path', JSON.stringify({ ...rec, workspacePath: '' })],
  ['path not a string', JSON.stringify({ ...rec, workspacePath: 3 })],
  ['no time', JSON.stringify({ ...rec, at: undefined })],
  ['empty time', JSON.stringify({ ...rec, at: '' })],
  ['unknown why', JSON.stringify({ ...rec, why: 'mail' })],
  ['no why', JSON.stringify({ ...rec, why: undefined })],
])('%s is not a record', (_, raw) => {
  expect(readRecord(raw)).toBeNull()
})

test('a pinned session wins, then the followed one, then none (newest diagram)', () => {
  expect(targetOf('c:/w/pinned', rec)).toBe('c:/w/pinned')
  expect(targetOf(null, rec)).toBe('C:\\w\\app')
  expect(targetOf(null, null)).toBeNull()
  expect(targetOf('c:/w/pinned', null)).toBe('c:/w/pinned')
})

const d = (session: string, workspacePath: string, createdAt: string) => ({ session, workspacePath, createdAt }) as DiagramFile

test('sessions to pin: one per workspace (paths compared like Windows), named by its newest diagram, newest first', () => {
  const rows = sessionsOf([
    d('old name', 'C:\\w\\app', '2026-12-08T01:00:00.000Z'),
    d('bot', 'C:\\bots\\x', '2026-12-08T02:00:00.000Z'),
    d('new name', 'c:/W/App/', '2026-12-08T03:00:00.000Z'),
    d('older again', 'C:\\w\\app', '2026-12-08T00:30:00.000Z'),
  ])
  expect(rows).toEqual([
    { path: 'c:/w/app', name: 'new name', last: '2026-12-08T03:00:00.000Z' },
    { path: 'c:/bots/x', name: 'bot', last: '2026-12-08T02:00:00.000Z' },
  ])
})

test('sessions sort is stable for equal times and handles every order', () => {
  const t = '2026-12-08T01:00:00.000Z'
  expect(sessionsOf([d('a', 'C:\\a', t), d('b', 'C:\\b', t)]).map((r) => r.name)).toEqual(['a', 'b'])
  expect(sessionsOf([d('a', 'C:\\a', '2026-12-08T01:00:00.000Z'), d('b', 'C:\\b', '2026-12-08T02:00:00.000Z')]).map((r) => r.name)).toEqual(['b', 'a'])
  expect(sessionsOf([d('b', 'C:\\b', '2026-12-08T02:00:00.000Z'), d('a', 'C:\\a', '2026-12-08T01:00:00.000Z')]).map((r) => r.name)).toEqual(['b', 'a'])
  expect(sessionsOf([])).toEqual([])
})

test('a same-time diagram does not rename the session', () => {
  const t = '2026-12-08T01:00:00.000Z'
  expect(sessionsOf([d('first', 'C:\\a', t), d('second', 'C:\\a', t)])[0].name).toBe('first')
})

describe('Follow (one web board server)', () => {
  const a = JSON.stringify(rec)
  const b = JSON.stringify({ ...rec, session: 'b', workspacePath: 'C:\\w\\b', at: '2026-12-08T04:00:00.000Z' })

  test('starts following nothing', () => {
    expect(new Follow().state()).toEqual({ pin: null, follow: null, target: null })
  })

  test('a new record moves the main there; the same text again or a broken one changes nothing', () => {
    const f = new Follow()
    expect(f.read(a)).toBe(true)
    expect(f.state()).toEqual({ pin: null, follow: rec, target: 'C:\\w\\app' })
    expect(f.read(a)).toBe(false)
    expect(f.read('{"session":')).toBe(false)
    expect(f.state().target).toBe('C:\\w\\app')
    expect(f.read('')).toBe(false)
    expect(f.read(a)).toBe(true) // 다시 쓰인 같은 기록(그 사이 다른 글이었다)도 다시 알린다
  })

  test('pinning holds the main while records keep coming; unpinning follows the last record', () => {
    const f = new Follow()
    f.read(a)
    f.setPin('C:/W/Pinned/')
    expect(f.state()).toEqual({ pin: 'c:/w/pinned', follow: rec, target: 'c:/w/pinned' })
    expect(f.read(b)).toBe(true)
    expect(f.state().target).toBe('c:/w/pinned')
    expect(f.state().follow?.session).toBe('b')
    f.setPin(null)
    expect(f.state()).toEqual({ pin: null, follow: JSON.parse(b), target: 'C:\\w\\b' })
  })
})
