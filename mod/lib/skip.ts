// 판별(작은 모델) 없이 넘기는 프롬프트. 되묻기는 이보다 먼저 본다(register.ts).

/** 이 길이(앞뒤 공백 뺀 글자 수) 이하의 짧은 말만 지시로 본다. 사용자 기록의 짧은 지시는 대부분 14자 안이다. */
export const QUICK_MAX = 14

// 질문 표시가 하나라도 있으면 짧아도 판별한다: 잘못 건너뛰면 그림을 잃고, 잘못 판별하면 호출 한 번만 쓴다.
const QUESTION = /[?？]|뭐|뭔|머|먼|무엇|무슨|왜|어떻게|어떤|어디|언제|누가|누구|몇|차이|이유|뜻|의미|설명|알려|궁금|what|why|how|which|explain/i

export type Skip = 'command' | 'shell' | 'short'

/** 판별을 건너뛰는 까닭, 판별해야 하면 undefined. */
export function skipReason(text: string): Skip | undefined {
  const t = text.trim()
  if (t.startsWith('/')) return 'command'
  if (t.startsWith('!')) return 'shell'
  if (t.length > 0 && t.length <= QUICK_MAX && !QUESTION.test(t)) return 'short'
  return undefined
}
