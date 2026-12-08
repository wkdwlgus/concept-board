import { expect, it } from 'vitest'
import { T } from './texts.js'

const u = {
  day: '2026-12-08', saver: true, total: 12345,
  classify: { n: 2, in: 250 }, skip: { n: 5, in: 600, saver: 1 },
  fallback: { n: 1, in: 1000, out: 200, cacheRead: 3, cacheWrite: 4 }, diagram: { n: 2, out: 310 },
  turn: { n: 2, in: 5001, out: 702, cacheRead: 30003, cacheWrite: 54 }, tool: { sessions: 3, in: 676 },
}

it('the bar shows the day total small, in k from 1000', () => {
  expect(T.usage({ ...u, total: 999 })).toBe('토큰 ≈999')
  expect(T.usage({ ...u, total: 1000 })).toBe('토큰 ≈1.0k')
  expect(T.usage(u)).toBe('토큰 ≈12.3k')
})

it('the tooltip names every part, which numbers are estimates, and how to turn saver mode on and off', () => {
  const tip = T.usageTip(u).split('\n')
  expect(tip).toHaveLength(8)
  expect(tip[1]).toBe('판별 2번 ≈250 (어림: 질문과 이름표만, 모델 쪽 지시문 빠짐)')
  expect(tip[3]).toBe('대신 그리기 1번 1207 (실측: 입력 1000 · 출력 200 · 캐시 7)')
  expect(tip[7]).toBe('절약 모드: 켬 · /config 의 「개념 보드 절약 모드」로 켜고 끈다')
  expect(T.usageTip({ ...u, saver: false }).split('\n')[7]).toMatch(/^절약 모드: 꺼짐/)
  expect(T.usageTip({ ...u, saver: null }).split('\n')[7]).toMatch(/^절약 모드: 모름/)
})
