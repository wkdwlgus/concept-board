import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { QUICK_MAX, skipReason } from './skip.ts'

// 사용자 PC 에서만 도는 메타테스트: 파일이 없으면 건너뛰지 않고 실패한다.
const read = <T>(name: string) => JSON.parse(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8')) as T
const quick = read<{ cases: { text: string; expected: 'skip' | 'classify' }[] }>('skip-cases.json').cases.map((c, i) => ({ ...c, i }))
const classify = read<{ text: string; expected: string }[]>('reask-cases.json').map((c, i) => ({ ...c, i }))

test('real cases exist', () => {
  expect(quick.filter(c => c.expected === 'skip').length).toBeGreaterThan(20)
  expect(quick.filter(c => c.expected === 'classify').length).toBeGreaterThan(10)
})
test.each(quick.filter(c => c.expected === 'skip'))('real short order #$i skips: $text', c => {
  expect(skipReason(c.text)).toBeDefined()
})
test.each(quick.filter(c => c.expected === 'classify'))('real short question #$i is classified: $text', c => {
  expect(skipReason(c.text)).toBeUndefined()
})
// 판별 시험의 되묻기 · 처음 질문은 하나도 건너뛰지 않는다(그림을 잃는 쪽의 실수).
test.each(classify.filter(c => c.expected !== '그 밖'))('real question #$i ($expected) is classified', c => {
  expect(skipReason(c.text)).toBeUndefined()
})

test('commands and shell input skip whatever they say', () => {
  expect(skipReason('/progress')).toBe('command')
  expect(skipReason('  /code-review 이게 뭐야?')).toBe('command')
  expect(skipReason('!git status')).toBe('shell')
  expect(skipReason(' !ls 왜')).toBe('shell')
})

test('short orders skip, measured without the surrounding spaces', () => {
  expect(skipReason('응')).toBe('short')
  expect(skipReason('가'.repeat(QUICK_MAX))).toBe('short')
  expect(skipReason(`  ${'가'.repeat(QUICK_MAX)}  `)).toBe('short')
  expect(skipReason('가'.repeat(QUICK_MAX + 1))).toBeUndefined()
  expect(skipReason('')).toBeUndefined()
  expect(skipReason('   ')).toBeUndefined()
  // 가운데 / · ! 는 명령이 아니다
  expect(skipReason('a/b 를 고쳐 줘 길게 길게 길게')).toBeUndefined()
  expect(skipReason('좋아! 이제 다음 화면을 고쳐 줘')).toBeUndefined()
})

test.each([
  'k8s?', 'k8s？', '이게 뭐지', '뭔데', '이거 머야', '먼데', '무엇인가', '무슨 일', '왜 그래', '어떻게 해', '어떤 거', '어디 있어',
  '언제 해', '누가 해', '누구 거', '몇 개', '둘 차이', '이유 있어', '그 뜻', '그 의미', '설명 좀', '알려 줘', '궁금해', 'What is k8s', 'WHY', 'how so',
  'which one', 'explain k8s',
])('every question word keeps a short prompt classified: %s', t => expect(skipReason(t)).toBeUndefined())
