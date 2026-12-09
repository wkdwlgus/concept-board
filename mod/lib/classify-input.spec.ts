import { expect, test } from 'vitest'
import { classifyInput } from './classify-input.ts'
import { estTokens } from './usage.ts'

const OMITTED = '\n\n[…]\n\n'

test('passes short questions and questions exactly at the limit through unchanged', () => {
  for (const text of ['', '  이게 뭐야?\n', 'a'.repeat(3500), '한'.repeat(1000)]) {
    expect(classifyInput(text)).toBe(text)
  }
})

test('trims one ASCII character over the limit and counts the marker in the budget', () => {
  const head = 'a'.repeat(1050)
  const tail = 'b'.repeat(2440)
  const input = classifyInput(head + 'x'.repeat(11) + tail)
  expect(input).toBe(head + OMITTED + tail)
  expect(estTokens(input)).toBe(1000)
})

test('uses the same budget for Korean and keeps supplementary characters intact', () => {
  const head = '한'.repeat(299) + '😀'
  const tail = '😀' + '글'.repeat(696)
  const input = classifyInput(head + '중'.repeat(1000) + tail)
  expect(input).toBe(head + OMITTED + tail)
  expect(estTokens(input)).toBe(1000)
})

test('keeps a question after a pasted log and omits its middle', () => {
  const header = '서버 상태를 확인하다가 아래 로그가 나왔어.\n'
  const log = '2026-12-08 14:08:22 INFO worker: received event id=42\n'
  const question = '마지막에 나온 큐 재시도가 뭐야?'
  const text = header + log.repeat(100) + '중간 작업 기록\n' + log.repeat(100) + question
  const input = classifyInput(text)
  expect(input.startsWith(header)).toBe(true)
  expect(input.endsWith(question)).toBe(true)
  expect(input.split(OMITTED)).toHaveLength(2)
  expect(input).not.toContain('중간 작업 기록')
  expect(estTokens(input)).toBeLessThanOrEqual(1000)
})
