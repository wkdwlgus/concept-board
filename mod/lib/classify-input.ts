import { ASCII_UNITS, UNITS_PER_TOKEN, estTokens, tokenUnits } from './usage.ts'

const HEAD_TOKENS = 300
const TAIL_TOKENS = 700
const OMITTED = '\n\n[…]\n\n'

function takeWithin(chars: Iterable<string>, budget: number): string[] {
  const kept: string[] = []
  for (const ch of chars) {
    budget -= tokenUnits(ch)
    if (budget < 0) break
    kept.push(ch)
  }
  return kept
}

/** 긴 붙여넣기 앞의 맥락과 끝에 매단 질문을 작은 모델에 함께 보낸다. */
export function classifyInput(text: string): string {
  if (estTokens(text) <= HEAD_TOKENS + TAIL_TOKENS) return text

  const head = takeWithin(text, HEAD_TOKENS * UNITS_PER_TOKEN).join('')
  const tailBudget = TAIL_TOKENS * UNITS_PER_TOKEN - tokenUnits(OMITTED)
  // UTF-16 단위 하나당 ASCII가 가장 싸다. 끝에서 이 개수만 읽어도 예산 안의 접미부를 모두 담는다.
  // Stryker disable next-line MethodExpression,ArithmeticOperator: removing slice or multiplying by ASCII_UNITS only widens the window; takeWithin still keeps the same suffix.
  const tailWindow = text.slice(-Math.floor(tailBudget / ASCII_UNITS))
  const tail = takeWithin(Array.from(tailWindow).reverse(), tailBudget).reverse().join('')
  return head + OMITTED + tail
}
