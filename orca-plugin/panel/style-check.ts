// 패널 CSS 검사(시험이 쓴다). 시험: style.spec.ts, 변이 시험: Stryker.
import { MIN_SCALE } from './layout.js'

/** 같은 우선순위의 CSS 는 뒤에 온 것이 이긴다: 넓은 패널용 규칙은 기본 규칙보다 뒤에 있어야 한다. */
export function wideWins(css: string, selector: string, prop: string): boolean {
  const rule = new RegExp(`(^|[{}\\s])${selector.replace('.', '\\.')}\\{[^}]*${prop}:`, 'g')
  let base = -1
  let wide = -1
  for (const m of css.matchAll(rule)) {
    const before = css.slice(0, m.index! + m[1].length) // 앞에 잡힌 { · } 까지
    // 이 규칙을 감싸는 @media 가 아직 닫히지 않았으면 넓은 패널용
    const open = before.lastIndexOf('@media (min-width:760px){')
    const inside = open >= 0 && !/\}\s*\}/.test(before.slice(open))
    if (inside) wide = m.index!
    else base = m.index!
  }
  // wide > base 를 >= 로 바꾸는 변이는 동등하다: 두 규칙의 자리는 같을 수 없고, 둘 다 -1 이면 base >= 0 이 거짓
  // Stryker disable next-line EqualityOperator
  return wide > base && base >= 0
}

/** 화면 글자 하한(px). 그림 안 글(svg)은 배율 하한(MIN_SCALE)으로 줄어도 이만큼이어야 한다. */
export const FONT_MIN = 11

/**
 * 글자가 하한보다 작은 규칙들("선택자 크기px"). 그림 안 글을 고르는 선택자(svg 가 조상으로 든 것)가 하나라도 있으면
 * 그 크기에 배율 하한을 곱해서 잰다. @media 안의 규칙도 그 규칙의 선택자로 본다.
 */
export function smallFonts(css: string): string[] {
  const out: string[] = []
  for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const svg = sel.split(',').some((s) => /(^|\s)svg\s/.test(s))
    for (const [, px] of body.matchAll(/font(?:-size)?:[^;]*?([\d.]+)px/g)) {
      if (Number(px) * (svg ? MIN_SCALE : 1) < FONT_MIN) out.push(`${sel.trim()} ${px}px`)
    }
  }
  return out
}
