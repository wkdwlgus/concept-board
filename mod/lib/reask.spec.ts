import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { isAgentMail, isReask, REASK_PATTERNS } from './reask.ts'

// 실제 세션의 되묻기·개념 질문·그 밖 문장과 같은 모양으로 꾸민 예문(원문은 공개하지 않는다).
const real = JSON.parse(readFileSync(new URL('./reask-cases.json', import.meta.url), 'utf8')) as {
  text: string
  expected: string
}[]
const withIndex = real.map((c, i) => ({ ...c, i }))

test('real cases exist', () => expect(real.length).toBeGreaterThan(0))
test.each(withIndex.filter(c => c.expected === '되묻기'))('real re-ask #$i is caught', c => {
  expect(isReask(c.text)).toBe(true)
})
test.each(withIndex.filter(c => c.expected !== '되묻기'))('real non-re-ask #$i is not caught', c => {
  expect(isReask(c.text)).toBe(false)
})

test.each([
  '방금 그 설명 잘 와닿지 않아',
  '이해가 안 돼',
  '그게 무슨 말이야?',
  '잘 모르겠어 다시 쉽게',
  '헷갈려',
])('made-up re-ask is caught: %s', t => expect(isReask(t)).toBe(true))

test.each(['다시 돌려 줘', '서버 다시 올려줘', 'docker가 뭐야?', '두 개 차이가 뭐지?', '응 진행해', ''])(
  'made-up non-re-ask is not caught: %s',
  t => expect(isReask(t)).toBe(false),
)

// 낱말마다 띄어쓰기 변형을 따로 건다(정규식의 \s* · ? · 묶음이 각각 일하는지).
test.each([
  '와닿지 않아', '와 닿지 않아', '와  닿지 않아',
  '이해가 안 돼', '이해가안돼', '이해 가 안 돼', '이해 안 돼', '이해안돼', '이해  가  안 돼',
  '무슨 말이야', '무슨말이야', '무슨  말이야', '무슨 뜻이야', '무슨뜻이야', '무슨  뜻이야',
  '모르겠다', '헷갈린다',
  '다시 쉽게 해 줘', '다시쉽게 해 줘', '다시  쉽게 해 줘',
  '더 쉽게 해 줘', '더쉽게 해 줘', '더  쉽게 해 줘',
  '쉽게 다시 해 줘', '쉽게다시 해 줘', '쉽게  다시 해 줘',
])('re-ask word variant is caught: %s', t => expect(isReask(t)).toBe(true))

test.each([
  '다시 해 줘', '더 해 줘', '쉽게 해 줘', '와 이거 좋다', '이해했어', '이해가 됐어', '무슨 일이야', '무슨 소리야',
  '말이 안 된다', '뜻이 뭐야', '닿았어', '안 헷',
])('near miss is not caught: %s', t => expect(isReask(t)).toBe(false))

test('patterns have no g/y flag, so repeated calls agree', () => {
  expect(REASK_PATTERNS.every(p => !p.global && !p.sticky)).toBe(true)
  expect(isReask('헷갈려')).toBe(true)
  expect(isReask('헷갈려')).toBe(true)
})

test('agent mail', () => {
  expect(isAgentMail('──── From: STRUCTWORKER_AB (x) (question) ────\nSubject: …')).toBe(true)
  expect(isAgentMail('  \n──── From: A ────')).toBe(true)
  expect(isAgentMail('From: 나')).toBe(false)
  expect(isAgentMail('본문 ──── From: A ────')).toBe(false)
  expect(isAgentMail('')).toBe(false)
})
