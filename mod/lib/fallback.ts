import { checkDiagramInput, type DiagramInput, PART_KINDS } from './diagram.ts'

// 대신 그린 그림은 근거를 확인하지 않았으므로 모든 부품을 추측으로 바꾼다.
export function toFallbackInput(raw: string): DiagramInput | null {
  let x: any
  try {
    x = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1))
  } catch {
    return null
  }
  if (Array.isArray(x.nodes))
    for (const n of x.nodes)
      // 부품이 아닌 상자에 붙은 part 하나로 그림 전체를 버리지 않게 지운다.
      if (!PART_KINDS.includes(n?.kind)) delete n?.part
      else if (typeof n.part === 'object' && n.part !== null) {
        delete n.part.src
        n.part.guess = true
      }
  if (checkDiagramInput(x).length > 0) return null
  x.edges ??= []
  return x
}

// 구조화 출력은 글 길이·배열 개수·숫자 범위·pattern·const 를 받지 않는다(400). 한도는 toFallbackInput 의 검사가 지킨다.
const UNSUPPORTED = ['minLength', 'maxLength', 'minItems', 'maxItems', 'minimum', 'maximum', 'pattern']

// shortcut: 이 이름의 속성(properties 의 키)도 지운다, 그런 속성 이름이 스키마에 생기면 properties 를 따로 다룬다.
export function modelSchema(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(modelSchema)
  if (typeof x !== 'object' || x === null) return x
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(x)) {
    if (k === 'const') out.enum = [v]
    else if (!UNSUPPORTED.includes(k)) out[k] = modelSchema(v)
  }
  return out
}
