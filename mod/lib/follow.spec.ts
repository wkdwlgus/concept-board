import { expect, test } from 'vitest'
import { focusFile, onFocus, onPrompt, writeFollow } from './follow.ts'

test('only gaining the focus is written', () => {
  expect(onFocus('focused')).toBe('focus')
  expect(onFocus('blurred')).toBeNull()
  expect(onFocus('unknown')).toBeNull()
  expect(onFocus(undefined)).toBeNull()
  expect(onFocus({ value: 'focused' })).toBeNull()
})

test.each([
  ['typed at the terminal', { text: '이게 뭐야', origin: { kind: 'composer' } }, 'prompt'],
  ['sent by the desktop app or an Orca chat', { text: '이게 뭐야', origin: { kind: 'sdk' } }, 'prompt'],
  ['from an unknown channel', { text: '이게 뭐야', origin: { kind: 'unclassified' } }, 'prompt'],
  ['without an origin (older engine)', { text: '이게 뭐야' }, 'prompt'],
  ['a slash command typed by the person', { text: '/compact', origin: { kind: 'composer' } }, 'prompt'],
  ['meta', { text: 'x', isMeta: true as const, origin: { kind: 'composer' } }, null],
  ['Orca agent mail', { text: '  ──── From: A ────\n일', origin: { kind: 'sdk' } }, null],
  ['a task notification', { text: '끝났다', origin: { kind: 'task-notification' } }, null],
  ['a schedule', { text: '점검', origin: { kind: 'scheduled-trigger' } }, null],
  ['a peer session', { text: '안녕', origin: { kind: 'peer' } }, null],
  ['a phone through Remote Control', { text: '안녕', origin: { kind: 'bridge' } }, null],
  ['auto continuation', { text: '계속', origin: { kind: 'auto-continuation' } }, null],
])('a prompt %s', (_, e, want) => {
  expect(onPrompt(e)).toBe(want)
})

test('the file sits next to the inbox', () => {
  expect(focusFile('C:\\Users\\dev')).toBe('C:\\Users\\dev\\.orca-concept-board\\focus.json')
})

test('written through a per-session temp file, then renamed into place', async () => {
  const did: string[] = []
  const fs = {
    write: async (p: string, t: string) => void did.push(`write ${p} ${t}`),
    rename: async (a: string, b: string) => void did.push(`rename ${a} ${b}`),
  }
  const rec = { session: 'app', workspacePath: 'C:\\w\\app', at: '2026-12-08T03:00:00.000Z', why: 'focus' as const }
  await writeFollow(fs, 'C:\\h\\focus.json', 's1', rec)
  expect(did).toEqual([`write C:\\h\\focus.json.s1.tmp ${JSON.stringify(rec)}`, 'rename C:\\h\\focus.json.s1.tmp C:\\h\\focus.json'])
})
