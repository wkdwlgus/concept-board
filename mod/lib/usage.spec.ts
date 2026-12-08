import { expect, test } from 'vitest'
import { estTokens, localDay, usageDir, usageLog } from './usage.ts'

test('usage folder sits beside the inbox', () => {
  expect(usageDir('C:\\Users\\me')).toBe('C:\\Users\\me\\.orca-concept-board\\usage')
})

test('local day pads month and day', () => {
  expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  expect(localDay(new Date(2026, 11, 28, 0, 0))).toBe('2026-12-28')
})

test('token estimate: 3.5 ASCII characters or 1 wide character per token, rounded up', () => {
  expect(estTokens('')).toBe(0)
  expect(estTokens('abc')).toBe(1)
  expect(estTokens('abcdefg')).toBe(2)
  expect(estTokens('abcdefgh')).toBe(3)
  expect(estTokens('한글')).toBe(2)
  expect(estTokens('한글 ab')).toBe(3)
  // 0x7f 는 ASCII, 0x80 부터 넓은 글자. 서로게이트 쌍(이모지)은 한 글자
  expect(estTokens('\x7f\x7f\x7f\x7f\x7f\x7f\x7f')).toBe(2)
  expect(estTokens('\x80\x80')).toBe(2)
  expect(estTokens('😀')).toBe(1)
})

test('log writes one numbered file per event under the local day, with version, time, session and saver', async () => {
  const files: [string, string][] = []
  const fs = { write: async (p: string, t: string) => void files.push([p, t]) }
  let now = new Date(2026, 11, 8, 13, 0, 0)
  const log = usageLog('D:\\u', 's1', () => now)
  await log(fs, { kind: 'tool', chars: 10, in: 3, est: true }, false)
  now = new Date(2026, 11, 9, 0, 0, 1)
  await log(fs, { kind: 'skip', reason: 'short', chars: 1, in: 40, est: true }, true)
  expect(files.map(([p]) => p)).toEqual(['D:\\u\\2026-12-08\\s1-1.json', 'D:\\u\\2026-12-09\\s1-2.json'])
  expect(JSON.parse(files[0][1])).toEqual({ v: 1, at: new Date(2026, 11, 8, 13, 0, 0).toISOString(), sid: 's1', saver: false, kind: 'tool', chars: 10, in: 3, est: true })
  expect(JSON.parse(files[1][1])).toMatchObject({ saver: true, kind: 'skip', reason: 'short' })
})

test('a failed write reaches the caller and does not reuse the number', async () => {
  const paths: string[] = []
  let fail = true
  const fs = {
    write: async (p: string) => {
      paths.push(p)
      if (fail) throw new Error('막힘')
    },
  }
  const log = usageLog('D:\\u', 's', () => new Date(2026, 0, 1))
  await expect(log(fs, { kind: 'tool', chars: 1, in: 1, est: true }, false)).rejects.toThrow('막힘')
  fail = false
  await log(fs, { kind: 'tool', chars: 1, in: 1, est: true }, false)
  expect(paths).toEqual(['D:\\u\\2026-01-01\\s-1.json', 'D:\\u\\2026-01-01\\s-2.json'])
})
