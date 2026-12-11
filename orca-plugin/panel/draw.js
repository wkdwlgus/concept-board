// 그리기: 깔끔(곧은 선 · 둥근 상자) · 손그림(rough.js) · 칠판(어두운 초록 바탕, 분필색). 자리는 layout.js 가 정한다.
// Orca 를 모른다: 나중에 웹 보드가 그대로 쓴다(설계 7-3). 강조(흐림 · 테두리)는 패널이 class 로 바꾼다.
import rough from './vendor/rough.esm.js'
import { T } from './texts.js'
import { BADGE, badgeW, chipW, face, layout, NUM_R, OTHERS_W, PART_KINDS, SMALL } from './layout.js'

const NON_PART = '#9ca3af'
export const KIND_COLORS = {
  'MCP 도구': '#2563eb', 스킬: '#7c3aed', 훅: '#ea580c', 모드: '#65a30d', 스크립트: '#ca8a04',
  파일: '#8b5a2b', 도구: '#0891b2', 시험: '#16a34a', 에이전트: '#db2777',
  단계: NON_PART, 판단: NON_PART, 결과: NON_PART,
}
export const STYLES = ['clean', 'sketch', 'chalk']

/** 칠판의 종류 색: 어두운 초록 위에서 읽히게 흰색과 섞는다(분필). */
export const chalkOf = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  const mix = (c) => Math.round(c + (255 - c) * 0.45)
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((c) => mix(c).toString(16).padStart(2, '0')).join('')
}
export const CHALK_BG = '#1d2721'
const CHALK_INK = '#f4f1e8'

const NS = 'http://www.w3.org/2000/svg'
export { PART_KINDS }

/** 실제로 쓴 배치(layout(d, look))를 돌려준다. 그림 칸에 맞출 때는 이 값을 쓴다. */
export function drawDiagram(svg, d, look) {
  const doc = svg.ownerDocument
  const mk = (tag, attrs, txt) => {
    const e = doc.createElementNS(NS, tag)
    for (const k in attrs) e.setAttribute(k, attrs[k])
    if (txt != null) e.textContent = txt
    return e
  }
  const terms = new Map((look.big ? d.terms ?? [] : []).map(({ term, means }) => [term.trim(), means.trim()]))
  const words = [...terms.keys()].sort((a, b) => b.length - a.length)
  const pattern = words.length
    ? new RegExp(`(?<![A-Za-z0-9_])(?:${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![A-Za-z0-9_])`, 'g')
    : null
  const nodeText = (attrs, visible, original = visible) => {
    if (!pattern) return mk('text', attrs, visible)
    const line = mk('text', attrs)
    const limit = original === visible ? visible.length : visible.length - 1 // 끝에 붙인 줄임표
    let end = 0
    for (const match of original.matchAll(pattern)) {
      const word = match[0]
      if (match.index + word.length > limit) break
      if (end < match.index) line.append(doc.createTextNode(visible.slice(end, match.index)))
      line.append(mk('tspan', {
        'data-term': word,
        'data-term-means': terms.get(word),
        class: look.termKnown?.(word) ? '' : 'term-unfamiliar',
      }, word))
      end = match.index + word.length
    }
    if (end < visible.length) line.append(doc.createTextNode(visible.slice(end)))
    return line
  }
  const style = look.style ?? 'sketch'
  const rc = style === 'sketch' ? rough.svg(svg) : null
  const chalk = style === 'chalk'
  const colorOf = (kind) => (chalk ? chalkOf(KIND_COLORS[kind] ?? NON_PART) : KIND_COLORS[kind] ?? NON_PART)
  const placed = layout(d, look)
  const { width, height, boxes } = placed
  const v5 = !!look.no
  svg.replaceChildren()
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.setAttribute('class', `st-${style}`)
  const seed = look.seed

  // 레인은 맨 뒤에
  for (const ln of placed.lanes) {
    const g = mk('g', { class: 'lane' })
    g.append(mk('rect', { x: ln.x, y: ln.y, width: ln.w, height: ln.h, rx: 10 }), mk('text', { class: 'lt', x: ln.title.x, y: ln.title.y }, ln.name))
    svg.append(g)
  }

  const line = { stroke: chalk ? '#d8d3c4' : '#8a8a8a', strokeWidth: 1.4, roughness: 1.1, seed }
  // 화살표 글은 상자 다음에 붙인다. 자리는 layout 이 상자 · 다른 글과 겹치지 않게 골랐다
  const labels = []
  ;(d.edges ?? []).forEach((e, k) => {
    const { pts, label } = placed.edges[k]
    const g = mk('g', { class: 'edge', 'data-k': k })
    const [[px, py], [x, y]] = pts.slice(-2)
    const ang = Math.atan2(y - py, x - px)
    const wing = (s) => [x - 10 * Math.cos(ang + s), y - 10 * Math.sin(ang + s)]
    if (rc) {
      g.append(pts.length === 2 ? rc.line(...pts[0], ...pts[1], line) : rc.linearPath(pts, line))
      for (const s of [-0.45, 0.45]) g.append(rc.line(x, y, ...wing(s), line))
    } else {
      g.append(mk('path', { class: 'l', d: 'M' + pts.map((p) => p.join(',')).join(' L') }))
      g.append(mk('path', { class: 'hd', d: `M${x},${y} L${wing(-0.4).join(',')} L${wing(0.4).join(',')} Z` }))
    }
    svg.append(g)
    if (!label) return
    // 흐림은 글 하나에 한 번만: 손그림은 글에, 깔끔 · 칠판은 알약에 data-k 를 단다
    const t = mk('text', { class: 'el', ...label }, e.label)
    if (rc) {
      t.setAttribute('data-k', k)
      return labels.push(t)
    }
    // 깔끔 · 칠판은 글을 둥근 알약에 넣는다. 알약은 글 자리(layout 의 글 폭 추정)보다 양옆 3 · 위아래 1 크다
    const w = PILL(e.label)
    const x0 = label['text-anchor'] === 'start' ? label.x : label.x - w / 2
    const pill = mk('g', { class: 'lab', 'data-k': k })
    pill.append(mk('rect', { x: x0 - 3, y: label.y - 13, width: w + 6, height: 17, rx: 8.5 }), t)
    labels.push(pill)
  })

  d.nodes.forEach((n, i) => {
    const p = boxes[n.id]
    const f = face(d, i, look)
    const c = colorOf(f.kind)
    const g = mk('g', { class: 'node', 'data-i': i })
    const left = p.x - p.w / 2
    const top = p.y - p.h / 2
    const diamond = [[p.x, top], [p.x + p.w / 2, p.y], [p.x, p.y + p.h / 2], [left, p.y]]
    const dash = f.guess ? [6, 4] : f.part ? null : [5, 4]
    if (rc) {
      // 빗금은 옅고 성기게: 글자 뒤가 덜 시끄럽게
      const o = f.part
        ? { stroke: c, strokeWidth: 1.7, fill: c + '40', fillStyle: 'hachure', hachureGap: 7, fillWeight: 1, roughness: 1.2, seed }
        : { stroke: c, strokeWidth: 1.3, strokeLineDash: [5, 4], roughness: 1.2, seed }
      if (f.guess) o.strokeLineDash = [6, 4]
      g.append(p.diamond ? rc.polygon(diamond, o) : rc.rectangle(left, top, p.w, p.h, o))
    } else {
      const a = { class: 'box' + (f.part ? '' : ' np'), stroke: c, 'stroke-width': f.part ? 1.8 : 1.4 }
      if (f.part) a.fill = c + (chalk ? '26' : '1f')
      if (dash) a['stroke-dasharray'] = dash.join(' ')
      g.append(p.diamond ? mk('polygon', { ...a, points: diamond.map((q) => q.join(',')).join(' ') }) : mk('rect', { ...a, x: left, y: top, width: p.w, height: p.h, rx: 9 }))
    }
    // 강조 테두리: 평소에는 굵기 0, 올리면 · 고르면 · 재생 중이면 CSS 가 굵게 한다(배치는 그대로)
    if (p.fullSub) g.setAttribute('data-full-sub', p.fullSub)
    const ring = { class: 'ring', stroke: c, fill: p.fullSub ? 'transparent' : 'none' }
    g.append(p.diamond ? mk('polygon', { ...ring, points: diamond.map((q) => q.join(',')).join(' ') }) : mk('rect', { ...ring, x: left, y: top, width: p.w, height: p.h, rx: 9 }))
    const ink = chalk ? CHALK_BG : '#fff'
    if (v5) {
      if (f.part) {
        const cw = chipW(f.badge)
        g.append(
          mk('rect', { x: left + 6, y: top - BADGE, width: cw, height: 16, rx: 4, fill: c }),
          mk('text', { class: 'chip', x: left + 6 + cw / 2, y: top + 3.5, 'text-anchor': 'middle', fill: ink }, f.badge),
        )
      }
      const nx = p.x + p.w / 2 - NUM_R - 3
      const nb = mk('g', { class: 'nb' })
      nb.append(mk('circle', { cx: nx, cy: top, r: NUM_R, fill: c }), mk('text', { x: nx, y: top + SMALL * 0.35, 'text-anchor': 'middle', fill: ink }, String(look.no[i])))
      g.append(nb)
      g.append(nodeText({ class: 't', x: p.x, y: p.sub ? top + 28 : p.y + 6, 'text-anchor': 'middle' }, n.label))
      if (p.sub) g.append(nodeText({ class: 's', x: p.x, y: top + 47, 'text-anchor': 'middle' }, p.sub, p.fullSub ?? p.sub))
    } else {
      if (look.big && f.part) {
        const bw = badgeW(f.badge)
        g.append(
          mk('rect', { x: left + 4, y: top - 9, width: bw, height: 14, rx: 3, fill: c }),
          mk('text', { class: 'badge', x: left + 4 + bw / 2, y: top + 2, 'text-anchor': 'middle', fill: '#fff' }, f.badge),
        )
        // 다른 그림에도 나오는 부품은 오른쪽 위에 표시해서 올려 보지 않아도 알게 한다
        if (f.others) {
          const bx = p.x + p.w / 2 - 4 - OTHERS_W
          g.append(
            mk('rect', { x: bx, y: top - 9, width: OTHERS_W, height: 14, rx: 7, fill: c }),
            mk('text', { class: 'badge', x: bx + OTHERS_W / 2, y: top + 2, 'text-anchor': 'middle', fill: '#fff' }, `${T.otherDiagrams} ${f.others}`),
          )
        }
      }
      g.append(nodeText({ class: 't', x: p.x, y: p.y + 6, 'text-anchor': 'middle' }, n.label))
    }
    if (look.onBox) {
      // 키보드로도: Tab 으로 들르면 올려 보기, Enter · Space 는 누르기
      g.setAttribute('tabindex', '0')
      g.setAttribute('role', 'button')
      g.setAttribute('aria-label', look.no ? `${look.no[i]}. ${n.label}` : n.label)
      g.onmouseenter = g.onfocus = () => look.onBox(i, 'enter')
      g.onmouseleave = g.onblur = () => look.onBox(i, 'leave')
      g.onclick = (ev) => {
        ev.stopPropagation()
        look.onBox(i, 'click')
      }
      g.onkeydown = (ev) => {
        if (ev.key !== 'Enter' && ev.key !== ' ') return
        ev.preventDefault()
        g.onclick(ev)
      }
    }
    svg.append(g)
  })
  svg.append(...labels)
  return placed
}

/** 화살표 글 폭 추정(layout 의 글 자리와 같은 식): 알약 크기와 시험이 쓴다. */
export const PILL = (s) => ([...s].reduce((w, ch) => w + (ch.codePointAt(0) < 128 ? 8 : 15), 0) * 14) / 16

/** 화살표(꺾은선) 위에서 길이 비율 t(0~1) 자리의 점. 재생 때 흐르는 점이 쓴다. */
export function along(pts, t) {
  const seg = pts.slice(1).map((q, j) => Math.hypot(q[0] - pts[j][0], q[1] - pts[j][1]))
  let rest = seg.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(1, t))
  for (let j = 0; j < seg.length; j++) {
    if (rest <= seg[j] || j === seg.length - 1) {
      const k = seg[j] ? Math.min(1, rest / seg[j]) : 0
      return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * k, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * k]
    }
    rest -= seg[j]
  }
  return pts[0]
}
export { CHALK_INK }
