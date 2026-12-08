import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { smallFonts, wideWins } from './style-check'

const html = readFileSync(fileURLToPath(new URL('./index.html', import.meta.url)), 'utf8')

describe('panel style', () => {
  it('thumbnails get more columns, and the list column sits beside the diagram, on a wide panel (the wide rule comes after the base rule)', () => {
    expect(wideWins(html, '.grid', 'grid-template-columns')).toBe(true)
    expect(wideWins(html, '.stage', 'grid-template-columns')).toBe(true)
  })
  it('catches the 0.4.0 order, where the wide rule came first and the base rule overrode it', () => {
    const old = '@media (min-width:760px){.split{display:flex}.grid{grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}}\n.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}'
    expect(wideWins(old, '.grid', 'grid-template-columns')).toBe(false)
  })
  it('needs both rules; the base rule may be the very first thing; other rules may come before it in the @media block', () => {
    const base = '.grid{grid-template-columns:1fr}'
    const wide = '@media (min-width:760px){.grid{grid-template-columns:2fr}}'
    expect(wideWins(base, '.grid', 'grid-template-columns')).toBe(false)
    expect(wideWins(wide, '.grid', 'grid-template-columns')).toBe(false)
    expect(wideWins('', '.grid', 'grid-template-columns')).toBe(false)
    // 맨 앞의 @media 도 @media 다: 넓은 규칙 둘뿐이면 기본 규칙이 없다
    expect(wideWins(wide + wide, '.grid', 'grid-template-columns')).toBe(false)
    expect(wideWins(base + wide, '.grid', 'grid-template-columns')).toBe(true)
    expect(wideWins(base + '@media (min-width:760px){.a{color:red}.b{color:red}.grid{grid-template-columns:2fr}}', '.grid', 'grid-template-columns')).toBe(true)
    // @media 가 닫힌 뒤의 규칙은 기본 규칙이다
    expect(wideWins(wide + base, '.grid', 'grid-template-columns')).toBe(false)
    expect(wideWins(base + '@media (min-width:760px){.a{color:red} }.grid{grid-template-columns:2fr}', '.grid', 'grid-template-columns')).toBe(false)
  })
})

describe('font floor: 11px on screen, diagram text too at the smallest scale', () => {
  it('the panel has no text under the floor', () => {
    expect(smallFonts(html)).toEqual([])
  })

  it('real case: catches the 0.4.1 panel, whose tags, marks, badges and arrows were 9 ~ 10.5px', () => {
    // 0.4.1 index.html 에서 그대로 가져온 규칙들
    const old = [
      '.pill{display:inline-block;font-size:10px;padding:1px 7px}',
      '.mark{display:inline-block;font-family:var(--font-sans,system-ui,sans-serif);font-size:10px;color:#b45309}',
      '.hint{font-size:10.5px;color:var(--muted-foreground,#737373)}',
      'summary::before{content:"▶";font-size:9px;transition:transform .15s}',
      '.badge{font-size:9.5px;font-weight:700}',
      '.now h3{font-size:17px}',
    ].join('\n')
    expect(smallFonts(old)).toEqual(['.pill 10px', '.mark 10px', '.hint 10.5px', 'summary::before 9px', '.badge 9.5px'])
  })

  it('diagram text is measured at the smallest scale (0.875): 12.6px passes, 12.5px does not', () => {
    expect(smallFonts('svg .chip,svg .nb text{font-size:12.6px}')).toEqual([])
    expect(smallFonts('svg .s{font-size:12.5px}')).toEqual(['svg .s 12.5px'])
    // 화면 글자는 11px 이면 된다
    expect(smallFonts('.n{font-size:11px}.k{font-size:10.9px}')).toEqual(['.k 10.9px'])
    // 그림 글과 화면 글을 함께 고르면 더 엄한 쪽
    expect(smallFonts('.card b,svg .t{font-size:12px}')).toEqual(['.card b,svg .t 12px'])
    // svg 가 조상이면 앞에 다른 것이 있어도 그림 글, svg 로 시작하는 다른 낱말(svgx · x-svg)은 아니다
    expect(smallFonts('.card svg .t{font-size:12px}')).toEqual(['.card svg .t 12px'])
    expect(smallFonts('.a, svg .t{font-size:12px}')).toEqual(['.a, svg .t 12px'])
    expect(smallFonts('svgx .t{font-size:12px}')).toEqual([])
    expect(smallFonts('.x-svg .t{font-size:12px}')).toEqual([])
  })

  it('reads the font shorthand, @media rules and several sizes in one rule', () => {
    expect(smallFonts('.a{font:600 10px/1.4 system-ui}')).toEqual(['.a 10px'])
    expect(smallFonts('@media (min-width:760px){.b{font-size:10px}}')).toEqual(['.b 10px'])
    expect(smallFonts('.c{font-size:10px;font:9px x}')).toEqual(['.c 10px', '.c 9px'])
    expect(smallFonts('.d{font:inherit;padding:2px}')).toEqual([])
    expect(smallFonts('.e{font-size:12px;letter-spacing:1px;margin:2px}')).toEqual([])
  })
})

describe('focus: no browser square on a mouse press, a thin kind-colour ring from the keyboard', () => {
  /** 선택자가 정확히 sel 인 규칙(쉼표 목록 안 포함)의 본문들 */
  const rules = (css: string, sel: string) =>
    [...css.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.split(',').some((x) => x.trim() === sel)).map(([, , b]) => b)
  const quiet = (css: string, sel: string) => rules(css, sel).some((b) => /outline:none/.test(b))

  it('boxes and list rows turn the focus outline off for any focus, and draw their own ring for keyboard focus', () => {
    expect(quiet(html, 'g.node:focus')).toBe(true)
    expect(quiet(html, '.item .row:focus')).toBe(true)
    expect(rules(html, 'g.node:focus-visible .ring').join()).toMatch(/stroke-width:2/)
    expect(rules(html, '.item .row:focus-visible').join()).toMatch(/var\(--kc/)
  })

  it('real case: the 0.5.0 panel only quieted :focus-visible, so a pressed box showed a white square', () => {
    const old = 'g.node.hover .ring,g.node:focus-visible .ring{stroke-width:3}g.node.sel .ring{stroke-width:3.5}\ng.node:focus-visible{outline:none}\n.card:focus-visible,.prow:focus-visible,.row:focus-visible{outline:2px solid var(--ring,#a3a3a3);outline-offset:2px}'
    expect(quiet(old, 'g.node:focus')).toBe(false)
    expect(quiet(old, '.item .row:focus')).toBe(false)
  })
})
