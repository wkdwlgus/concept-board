import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

// rough 가 그린 모양은 이 시험의 관심이 아니다: 받은 옵션만 남기는 가짜로 바꾼다
vi.mock('./vendor/rough.esm.js', () => {
  const shape = (svg: any, what: string) => (...args: any[]) => {
    const g = svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g')
    g.what = what
    g.args = args
    g.opts = args[args.length - 1]
    return g
  }
  return {
    default: {
      svg: (svg: any) => ({
        line: shape(svg, 'line'),
        rectangle: shape(svg, 'rectangle'),
        polygon: shape(svg, 'polygon'),
        linearPath: shape(svg, 'linearPath'),
      }),
    },
  }
})

import { PART_KINDS as FORMAT_KINDS } from '../src/lib/types'
import { along, CHALK_BG, chalkOf, drawDiagram, KIND_COLORS, PILL } from './draw.js'
import { chipW, corner, cut, fitScale, LAB_PAD, layout, MAX_SCALE, MIN_SCALE, PART_KINDS, place, RANK_LANE, sans, SMALL, SUB, through, TITLE_FS } from './layout.js'
import { flowOrder, lanes, numbers } from './flow.js'
import { look5, MOCKUP } from './fixtures'

const node = (id: string, label = id, kind = '단계') => ({ id, label, kind })
const edge = (from: string, to: string, label?: string) => ({ from, to, label })
const ko = (n: number) => '가'.repeat(n)

const PARTS = [...FORMAT_KINDS] as string[]
const est = (s: string) => [...s].reduce((w, ch) => w + (ch.codePointAt(0)! < 128 ? 8 : 15), 0)
const SOME = { others: () => 1, cardKind: () => null, guess: () => true }

/**
 * 배치 결과의 겹침(사용자 지적 2026-12-03 "화살표 글이 서로 · 화살표 위에 겹쳐 읽을 수 없다"):
 * 상자끼리, 화살표가 끝 상자 말고 다른 상자를 지남, 화살표 글이 상자 · 다른 글 · 어느 화살표(제 것 포함)와 닿음, 글이 그림 밖.
 * 상자 사각형은 부품 상자의 배지(위로 9px)까지, 글 사각형은 14px 글자 높이(기준선 위 12 · 아래 3)와 추정 폭.
 */
function problems(d: any, look: any = SOME, room?: number, step?: number | 'lr') {
  // step 을 주면 그 단계 배치 하나만 본다(좁은 칸에서는 보통 왼쪽 → 오른쪽이 뽑혀 위 → 아래 줄 나누기가 안 보인다)
  const l = step === undefined ? layout(d, { ...look, room }) : place(d, look, step)
  const out: string[] = []
  // 5판(look.no): 모든 상자 위에 번호 자리 9. 레인 이름 칸도 상자처럼 잰다
  const titles = Object.fromEntries((l.lanes ?? []).map((ln: any) => [`title:${ln.name}`, ln.title]))
  const rect = (id: string) => {
    const t = titles[id]
    if (t) return [t.cx - t.w / 2, t.cy - 9, t.cx + t.w / 2, t.cy + 9]
    const b = l.boxes[id]
    const badge = look.no || PARTS.includes(d.nodes.find((n: any) => n.id === id).kind) ? 9 : 0
    return [b.x - b.w / 2, b.y - b.h / 2 - badge, b.x + b.w / 2, b.y + b.h / 2]
  }
  const meets = (a: number[], b: number[]) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
  const inside = (a: number[], b: number[]) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3]
  // 레인: 서로 닿지 않고, 상자 · 이름은 제 레인 안에만, 그림 밖으로 나가지 않는다
  const lanes = (l.lanes ?? []).map((ln: any) => [ln.x, ln.y, ln.x + ln.w, ln.y + ln.h])
  ;(l.lanes ?? []).forEach((ln: any, a: number) => {
    lanes.forEach((r: number[], b: number) => b > a && meets(lanes[a], r) && out.push(`lane ${ln.name} on lane ${l.lanes[b].name}`))
    if (lanes[a][0] < 0 || lanes[a][2] > l.width || lanes[a][1] < 0 || lanes[a][3] > l.height) out.push(`lane ${ln.name} off canvas`)
    if (!inside(rect(`title:${ln.name}`), lanes[a])) out.push(`title ${ln.name} out of its lane`)
    d.nodes.forEach((n: any, i: number) => {
      const own = look.lane?.[i] === ln.name
      if (own && !inside(rect(n.id), lanes[a])) out.push(`box ${n.id} out of lane ${ln.name}`)
      if (!own && meets(rect(n.id), lanes[a])) out.push(`box ${n.id} in lane ${ln.name}`)
    })
  })
  const crosses = (pts: number[][], r: number[]) =>
    pts.slice(1).some(([bx, by], i) => {
      const [ax, ay] = pts[i]
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2)
      return Array.from({ length: n + 1 }, (_, s) => [ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n]).some(([x, y]) => x > r[0] && x < r[2] && y > r[1] && y < r[3])
    })
  const ids = [...Object.keys(l.boxes), ...Object.keys(titles)]
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => meets(rect(a), rect(b)) && out.push(`box ${a} on ${b}`)))
  const labs = d.edges.map((e: any, k: number) => {
    const lab = l.edges[k].label
    if (!e.label) {
      expect(lab).toBeNull()
      return null
    }
    const w = (est(e.label) * 14) / 16
    const x0 = lab['text-anchor'] === 'start' ? lab.x : lab['text-anchor'] === 'end' ? lab.x - w : lab.x - w / 2
    // 5판 깔끔 · 칠판은 글이 알약 안에 있다: 양옆 3 · 위아래 1 더
    const [px, py] = look.no ? [3, 1] : [0, 0]
    return [x0 - px, lab.y - 12 - py, x0 + w + px, lab.y + 3 + py]
  })
  d.edges.forEach((e: any, k: number) => {
    const { pts } = l.edges[k]
    for (const id of ids) if (id !== e.from && id !== e.to && crosses(pts, rect(id))) out.push(`edge ${e.from}>${e.to} through ${id}`)
    labs.forEach((r: any, j: number) => r && crosses(pts, r) && out.push(`edge ${e.from}>${e.to} over label ${j}`))
    const r = labs[k]
    if (!r) return
    for (const id of ids) if (meets(r, rect(id))) out.push(`label ${e.from}>${e.to} on ${id}`)
    labs.forEach((q: any, j: number) => q && j > k && meets(r, q) && out.push(`label ${e.from}>${e.to} on label ${j}`))
    if (r[0] < 0 || r[2] > l.width || r[1] < 0 || r[3] > l.height) out.push(`label ${e.from}>${e.to} off canvas`)
  })
  for (const id of ids) {
    const r = rect(id)
    if (r[0] < 0 || r[2] > l.width || r[1] < 0 || r[3] > l.height) out.push(`box ${id} off canvas`)
  }
  return out
}

describe('layout', () => {
  it('chain stacks vertically with straight arrows', () => {
    const l = layout({ nodes: [node('a'), node('b'), node('c')], edges: [edge('a', 'b'), edge('b', 'c')] })
    const [a, b, c] = ['a', 'b', 'c'].map((id) => l.boxes[id])
    expect(b.x).toBe(a.x)
    expect(c.x).toBe(a.x)
    expect(a.y).toBeLessThan(b.y)
    expect(b.y).toBeLessThan(c.y)
    for (const e of l.edges) expect(new Set(e.pts.map((p: number[]) => p[0]))).toEqual(new Set([a.x]))
    // 한 상자에 들어오는 화살표 하나 · 나가는 화살표 하나는 위 · 아래 변을 따로 쓴다: 둘 다 가운데
    expect(l.edges[0].pts.at(-1)[0]).toBe(b.x)
    expect(l.edges[1].pts[0][0]).toBe(b.x)
  })

  it('box size: text width + room, diamond taller and wider; a part box sits under its badge', () => {
    const l = layout({ nodes: [node('a', '가나'), node('d', '가나', '판단'), node('p', '가나', '훅')], edges: [] })
    expect([l.boxes.a.w, l.boxes.a.h, l.boxes.a.diamond, l.boxes.a.part]).toEqual([30 + 30, 36, false, false])
    expect([l.boxes.d.w, l.boxes.d.h, l.boxes.d.diamond]).toEqual([30 + 50, 46, true])
    expect([l.boxes.p.h, l.boxes.p.part]).toEqual([36, true])
    // 한 줄에 둔 부품 상자와 보통 상자: 그림 위 여백 8, 부품 상자는 배지 9 뒤에, 보통 상자는 그 줄 가운데
    const two = layout({ nodes: [node('a', '가나'), node('p', '가나', '훅')], edges: [] })
    expect(two.boxes.p.y - 18).toBe(8 + 9)
    expect(two.boxes.a.y - 18).toBe(8 + 9 / 2)
  })

  it('badge room', () => {
    const d = { nodes: [node('a', 'x', '훅')], edges: [] }
    const look = { cardKind: () => null, guess: () => false, others: () => 2 }
    // 종류 배지 폭 = 글자 폭 추정 · 0.68 + 10 (훅 = 15)
    expect(layout(d, look).boxes.a.w).toBe(15 * 0.68 + 10 + 60 + 30)
    expect(layout(d, { cardKind: () => 'MCP 도구', guess: () => true, others: () => 0 }).boxes.a.w).toBe(est('MCP 도구 ?') * 0.68 + 10 + 16)
    // 저장된 카드 kind 와 guess 의 " ?" 도 배지 폭에 든다
    const look2 = { cardKind: () => 'MCP 도구', guess: () => true, others: () => 1 }
    expect(layout(d, look2).boxes.a.w).toBe(est('MCP 도구 ?') * 0.68 + 10 + 60 + 30)
    expect(layout({ nodes: [node('a', 'x')], edges: [] }).boxes.a.w).toBe(8 + 30)
    // 글자 폭 추정: 아스키(127 까지)는 8, 그 밖은 15. edges 가 없는 그림도 된다
    expect(layout({ nodes: [node('a', '')] }).boxes.a.w).toBe(8 + 15 + 30)
  })

  it('arrows leaving one box spread over its bottom side, in the order of where they go', () => {
    const l = layout({ nodes: [node('r', '가'), node('a', ko(6)), node('b', ko(6)), node('c', ko(6))], edges: [edge('r', 'c'), edge('r', 'a'), edge('r', 'b')] })
    const r = l.boxes.r
    const gap = Math.min(22, (r.w * 0.7) / 2)
    const starts = l.edges.map((e: any) => e.pts[0])
    const order = ['c', 'a', 'b'].map((id) => l.boxes[id].x)
    const rank = (x: number) => [...order].sort((p, q) => p - q).indexOf(x)
    l.edges.forEach((e: any, k: number) => {
      expect(starts[k]).toEqual([r.x + (rank(order[k]) - 1) * gap, r.y + r.h / 2])
      expect(e.pts.at(-1)[0]).toBe(order[k])
    })
  })

  it('a diamond spreads near its bottom corner and starts on its slanted side', () => {
    const l = layout({ nodes: [node('d', '가', '판단'), node('e', ko(5)), node('f', ko(5))], edges: [edge('d', 'e', '예'), edge('d', 'f', '아니오')] })
    const d = l.boxes.d
    const gap = Math.min(22, d.w * 0.3)
    const xs = l.edges.map((e: any) => e.pts[0][0]).sort((p: number, q: number) => p - q)
    expect(xs).toEqual([d.x - gap / 2, d.x + gap / 2])
    for (const e of l.edges) expect(e.pts[0][1]).toBeCloseTo(d.y + d.h / 2 - (d.h / 2) * ((gap / 2) / (d.w / 2)), 9)
    // 갈 곳이 왼쪽인 화살표가 왼쪽에서 나간다
    const left = l.boxes.e.x < l.boxes.f.x ? 0 : 1
    expect(l.edges[left].pts[0][0]).toBe(d.x - gap / 2)
  })

  it('an arrow ends 3px above the badge of the box it goes to, coming straight down', () => {
    const l = layout({ nodes: [node('a', ko(3)), node('p', ko(3), '훅'), node('q', ko(3), '판단')], edges: [edge('a', 'p'), edge('a', 'q')] })
    const p = l.boxes.p
    const pts = l.edges[0].pts
    expect(pts.at(-1)).toEqual([p.x, p.y - p.h / 2 - 9 - 3])
    expect(pts.at(-2)[0]).toBe(p.x)
    expect(pts.at(-2)[1]).toBeLessThan(pts.at(-1)[1])
    const q = l.boxes.q
    expect(l.edges[1].pts.at(-1)).toEqual([q.x, q.y - q.h / 2 - 3])
  })

  it('a back edge leaves the top of the lower box and ends 3px under the upper box', () => {
    const l = layout({ nodes: [node('a'), node('b')], edges: [edge('a', 'b'), edge('b', 'a', '다시')] })
    const [a, b] = [l.boxes.a, l.boxes.b]
    expect(a.y).toBeLessThan(b.y)
    const pts = l.edges[1].pts
    expect(pts[0][1]).toBe(b.y - b.h / 2)
    expect(pts.at(-1)[1]).toBe(a.y + a.h / 2 + 3)
    expect(pts.at(-2)[1]).toBeGreaterThan(pts.at(-1)[1])
    // a 아래 변에는 나가는 a → b 와 들어오는 b → a 가, b 위 변에는 그 반대가 나란히 벌어진다
    const gap = Math.min(22, a.w * 0.7)
    expect([l.edges[0].pts[0][0], pts.at(-1)[0]].sort((p, q) => p - q)).toEqual([a.x - gap / 2, a.x + gap / 2])
    expect([l.edges[0].pts.at(-1)[0], pts[0][0]].sort((p, q) => p - q)).toEqual([b.x - gap / 2, b.x + gap / 2])
  })

  it('an arrow back to its own box is a small loop on its right, label after it', () => {
    const d = { nodes: [node('c'), node('a', ko(3)), node('b')], edges: [edge('a', 'a', '다시 하기'), edge('a', 'b'), edge('c', 'a')] }
    const l = layout(d)
    const a = l.boxes.a
    const r = a.x + a.w / 2
    expect(l.edges[0].pts).toEqual([[r, a.y - 8], [r + 14, a.y - 8], [r + 14, a.y + 8], [r + 3, a.y + 8]])
    expect(l.edges[0].label).toEqual({ x: r + 20, y: a.y + 5, 'text-anchor': 'start' })
    expect(layout({ ...d, edges: [edge('a', 'a')] }).edges[0].label).toBeNull()
    // 고리는 위 · 아래 변을 쓰지 않는다: a → b 는 가운데에서 나가고 c → a 는 가운데로 들어온다
    expect(l.edges[1].pts[0][0]).toBe(a.x)
    expect(l.edges[2].pts.at(-1)[0]).toBe(a.x)
    expect(problems(d)).toEqual([])
  })

  it('a label sits just right of its arrow, as wide as its text', () => {
    for (const text of ['가', ko(8), 'abc 가나']) {
      const l = layout({ nodes: [node('a'), node('b')], edges: [edge('a', 'b', text)] })
      const lineX = l.edges[0].pts[0][0]
      const left = l.edges[0].label.x - (est(text) * 14) / 16 / 2
      // 글 자리 = 글 폭 + 8, 선에서 6 띄움: 글자는 선에서 8 / 2 + 6 = 10 떨어진다
      expect(left - lineX).toBe(10)
    }
  })

  it('two arrows between the same boxes both keep their labels', () => {
    const d = { nodes: [node('a'), node('b')], edges: [edge('a', 'b', '하나'), edge('a', 'b', '둘')] }
    const l = layout(d)
    expect(l.edges[0].label.x).not.toBe(l.edges[1].label.x)
    expect(problems(d)).toEqual([])
  })

  it('boxes never overlap and stay on the canvas', () => {
    const nodes = [
      node('r', ko(20), '파일'), node('p1', ko(20), '판단'), node('p2', ko(20), '판단'), node('a', ko(20), 'MCP 도구'), node('b', ko(20), '스크립트'),
      node('c', ko(20)), node('d', ko(20), '결과'), node('e', ko(18), '에이전트'), node('f', ko(20)), node('g', ko(20), '시험'),
    ]
    const edges = [
      edge('r', 'p1'), edge('r', 'p2'), edge('p1', 'a', '예'), edge('p1', 'b', '아니오'), edge('p2', 'c', '예'), edge('p2', 'd', '아니오'),
      edge('a', 'e'), edge('b', 'e'), edge('c', 'f'), edge('d', 'f'), edge('f', 'g'), edge('g', 'r'),
    ]
    expect(problems({ nodes, edges })).toEqual([])
    expect(problems({ nodes, edges }, {})).toEqual([])
  })
})

it('part kinds are the format kinds', () => expect(PART_KINDS).toEqual([...FORMAT_KINDS]))

describe('narrower layout when the diagram area is too narrow (look.room)', () => {
  // 같은 줄 두 상자 사이 빈칸
  const between = (l: any, a: string, b: string) => {
    const [p, q] = [l.boxes[a], l.boxes[b]].sort((m, n) => m.x - n.x)
    return q.x - q.w / 2 - (p.x + p.w / 2)
  }
  const two = { nodes: [node('r'), node('a', ko(4)), node('b', ko(4))], edges: [edge('r', 'a'), edge('r', 'b')] }
  const normal = layout(two)
  it('keeps the normal spacing without room or when it fits at the smallest text', () => {
    expect(between(normal, 'a', 'b')).toBe(28)
    expect(layout(two, { room: normal.width * MIN_SCALE })).toEqual(normal)
  })
  it('narrows the spacing when it would scroll sideways', () => {
    const l = layout(two, { room: normal.width * MIN_SCALE - 1 })
    expect(between(l, 'a', 'b')).toBe(12)
    expect(l.width).toBe(normal.width - 16)
  })
  it('splits the children of a box with four or more into two or three rows, in arrow order', () => {
    const fan4 = { nodes: [node('r'), ...['a', 'b', 'c', 'd'].map((id) => node(id, ko(6)))], edges: ['a', 'b', 'c', 'd'].map((id) => edge('r', id, ko(2))) }
    const ys = (d: any, step: number) => d.edges.map((e: any) => place(d, SOME, step).boxes[e.to].y)
    const [r0, r1] = ys(fan4, 2)
    expect(ys(fan4, 2)).toEqual([r0, r1, r0, r1])
    expect(r1).toBeGreaterThan(r0)
    const t = ys(fan4, 3)
    expect(t).toEqual([t[0], t[1], t[2], t[0]])
    expect(t[2]).toBeGreaterThan(t[1])
    expect(t[1]).toBeGreaterThan(t[0])
    for (const s of [0, 1]) expect(new Set(ys(fan4, s)).size).toBe(1)
    for (const s of [0, 1, 2, 3]) expect(problems(fan4, SOME, undefined, s)).toEqual([])
    // 보통 배치와 간격만 줄여 들어맞는 칸에서는 나누지 않는다
    const normal4 = layout(fan4)
    const row = (l: any, ids: string[]) => new Set(ids.map((id) => l.boxes[id].y)).size
    expect(row(normal4, ['a', 'b', 'c', 'd'])).toBe(1)
    expect(row(layout(fan4, { room: normal4.width * MIN_SCALE - 1 }), ['a', 'b', 'c', 'd'])).toBe(1)
    // 자식이 셋이면 나누지 않는다(그림 전체 화살표가 넷 이상이어도)
    const fan3 = { nodes: [...fan4.nodes, node('x')], edges: [...fan4.edges.slice(0, 3), edge('a', 'x'), edge('b', 'x')] }
    expect(row(place(fan3, SOME, 3), ['a', 'b', 'c'])).toBe(1)
  })
  it('keeps the earlier layout when narrowing does not make it narrower', () => {
    // 맨 위 긴 상자가 폭을 정한다: 간격을 줄여도 폭이 같으니 보통 배치 그대로
    const top = { nodes: [node('t', ko(40)), ...two.nodes], edges: [edge('t', 'r'), ...two.edges] }
    const l = layout(top, { room: 1 })
    expect(l).toEqual(layout(top))
    expect(between(l, 'a', 'b')).toBe(28)
  })
})

describe('left to right, when top to bottom is still wider than the area', () => {
  // 한 상자에서 아홉 갈래(실제 그림 '가가가가가 가가 가 가가 가가'의 모양): 위 → 아래는 줄을 나눠도 넓다
  const fan9 = {
    nodes: [node('r', ko(5), '파일'), ...Array.from({ length: 9 }, (_, i) => node(`k${i}`, ko(4 + (i % 3)), PARTS[i % PARTS.length]))],
    edges: Array.from({ length: 9 }, (_, i) => edge('r', `k${i}`, i < 3 ? 'xxxxxxxxx 가' : '가 가')),
  }
  const lr = place(fan9, SOME, 'lr')
  it('is used when it is narrower, and then the children stand in one column right of the parent', () => {
    for (const s of [0, 1, 2, 3]) expect(place(fan9, SOME, s).width).toBeGreaterThan(lr.width)
    expect(layout(fan9, { ...SOME, room: lr.width * MIN_SCALE })).toEqual(lr)
    // 둘 다 넘치면 더 좁은 쪽(여기서는 왼쪽 → 오른쪽)
    expect(layout(fan9, { ...SOME, room: 1 })).toEqual(lr)
    // 위 → 아래가 들어가면 그대로
    expect(layout(fan9, SOME)).toEqual(place(fan9, SOME, 0))
    const R = lr.boxes.r
    const kids = Array.from({ length: 9 }, (_, i) => lr.boxes[`k${i}`])
    for (const k of kids) expect(k.x - k.w / 2).toBeGreaterThan(R.x + R.w / 2)
    expect(new Set(kids.map((k) => k.x)).size).toBe(1)
    expect(problems(fan9, SOME, undefined, 'lr')).toEqual([])
    expect(problems(fan9, {}, undefined, 'lr')).toEqual([])
  })
  it('arrows run straight to the right, end 3px before the box, label under the arrow; the canvas turns too', () => {
    const two = { nodes: [node('a', ko(3)), node('b', ko(3))], edges: [edge('a', 'b', ko(2))] }
    const l = place(two, {}, 'lr')
    const { a, b } = l.boxes
    expect(a.y).toBe(b.y)
    const { pts, label } = l.edges[0]
    expect(pts[0]).toEqual([a.x + a.w / 2, a.y])
    expect(pts[pts.length - 1]).toEqual([b.x - b.w / 2 - 3, b.y])
    expect(pts.every((p: number[]) => p[1] === a.y)).toBe(true)
    expect(label['text-anchor']).toBe('middle')
    expect(label.x).toBeGreaterThan(a.x + a.w / 2)
    expect(label.x).toBeLessThan(b.x - b.w / 2)
    // 글 몸통(기준선 위 12)이 선 아래
    expect(label.y - 12).toBeGreaterThan(a.y)
    // 상자 사이 = 열 간격 28 의 절반 둘 + 글 폭(눕혀 잰 높이)
    expect(b.x - b.w / 2 - (a.x + a.w / 2)).toBe(28 + (est(ko(2)) * 14) / 16 + 8)
    expect(l.width).toBe(b.x + b.w / 2 + 8)
    expect(problems(two, {}, undefined, 'lr')).toEqual([])
  })
  it('a part box keeps its badge room above and below, so the body is in the middle', () => {
    const d = { nodes: [node('p', ko(3), '훅'), node('b', ko(3))], edges: [edge('p', 'b')] }
    const l = place(d, {}, 'lr')
    expect(l.height).toBe(36 + 2 * 9 + 16)
    expect(l.boxes.p.y).toBe(l.height / 2)
    expect(l.edges[0].pts[0]).toEqual([l.boxes.p.x + l.boxes.p.w / 2, l.boxes.p.y])
  })
  it('arrows on one side spread along it; a diamond uses the slanted sides near its corner', () => {
    const d = { nodes: [node('a', ko(3)), node('q', ko(4), '판단'), ...['x', 'y', 'z'].map((id) => node(id, ko(3)))], edges: [edge('a', 'x'), edge('a', 'y'), edge('a', 'z'), edge('q', 'x'), edge('q', 'y')] }
    const l = place(d, {}, 'lr')
    const { a, q } = l.boxes
    const from = (k: number) => l.edges[k].pts[0]
    // 네모: 오른쪽 변 높이 36 의 0.7 을 셋이 나눠 벌린다
    expect([0, 1, 2].map((k) => from(k)[1]).sort((m, n) => m - n)).toEqual([a.y - 12.6, a.y, a.y + 12.6])
    for (const k of [0, 1, 2]) expect(from(k)[0]).toBe(a.x + a.w / 2)
    // 마름모: 높이 46 의 0.3 을 둘이 나누고, 꼭짓점에서 벗어난 만큼 비스듬한 변 위로 안쪽
    const ys = [3, 4].map((k) => from(k)[1]).sort((m, n) => m - n)
    expect(ys).toEqual([q.y - 6.9, q.y + 6.9])
    for (const k of [3, 4]) expect(from(k)[0]).toBeCloseTo(q.x + q.w / 2 - (q.w / 2) * (6.9 / 23))
    expect(problems(d, {}, undefined, 'lr')).toEqual([])
  })
  it('an arrow back to its own box is a small loop under it, label below the loop', () => {
    const d = { nodes: [node('a', ko(3)), node('b', ko(3))], edges: [edge('a', 'a', ko(2)), edge('a', 'b')] }
    const l = place(d, {}, 'lr')
    const A = l.boxes.a
    const bot = A.y + A.h / 2
    expect(l.edges[0].pts).toEqual([[A.x - 8, bot], [A.x - 8, bot + 14], [A.x + 8, bot + 14], [A.x + 8, bot + 3]])
    expect(l.edges[0].label.y - 12).toBeGreaterThan(bot + 14)
    expect(l.edges[0].label['text-anchor']).toBe('middle')
    expect(problems(d, {}, undefined, 'lr')).toEqual([])
  })
})

describe('fitScale', () => {
  const p = { width: 100, height: 50 }
  it('fits width and height, keeps the ratio', () => {
    expect(fitScale(p, 90, 1000)).toBe(0.9)
    expect(fitScale(p, 1000, 45)).toBe(0.9)
    expect(fitScale(p, 150, 100)).toBe(1.5)
  })
  it('never below 14px box text (16px · 0.875) nor above twice', () => {
    expect([MIN_SCALE, MAX_SCALE]).toEqual([0.875, 2])
    expect(fitScale(p, 50, 1000)).toBe(0.875)
    expect(fitScale(p, 1000, 20)).toBe(0.875)
    expect(fitScale(p, 1000, 1000)).toBe(2)
  })
})

describe('arrows and labels do not overlap', () => {
  // 실제 캡처(2026-12-02, 계획 2 확인)의 모양: 2번째 줄 마름모 → 5번째 줄 상자가 3번째 줄 마름모를 곧게 지나 글이 안 보였다
  const capture = {
    nodes: [node('req', ko(11)), node('have', ko(9), '판단'), node('fresh', ko(7), '판단'), node('use', ko(8), '결과'), node('ask', ko(11)), node('nm', ko(8), '결과'), node('full', ko(9), '결과')],
    edges: [edge('req', 'have'), edge('have', 'fresh', ko(2)), edge('have', 'full', ko(2)), edge('fresh', 'use', ko(3)), edge('fresh', 'ask', ko(2)), edge('ask', 'nm', ko(3)), edge('ask', 'full', ko(2))],
  }
  it('real case 2026-12-02: the arrow skipping rows goes around the middle diamond and all six labels show', () => {
    expect(problems(capture)).toEqual([])
    expect(problems(capture, {})).toEqual([])
    expect(layout(capture).edges.filter((e: any) => e.label)).toHaveLength(6)
  })

  it('real case 2026-12-02: a long skip down a single column does not run through the boxes in between', () => {
    const chain = {
      nodes: [node('user', ko(17)), node('cache', ko(6), '판단'), node('resolver', ko(3)), node('root', ko(5)), node('tld', ko(7)), node('auth', ko(5)), node('ip', ko(13), '결과')],
      edges: [edge('user', 'cache'), edge('cache', 'ip', ko(2)), edge('cache', 'resolver', ko(2)), edge('resolver', 'root'), edge('root', 'tld'), edge('tld', 'auth'), edge('auth', 'ip')],
    }
    expect(problems(chain)).toEqual([])
  })

  // 사용자가 2026-12-03 실제 보드에서 읽을 수 없다고 한 그림: 한 상자에서 네 상자로 퍼지는 화살표와 그 글.
  // 글은 글자 종류(영문 x · 한글 가)와 길이만 같게 바꿨다. 
  const fan = {
    nodes: [node('n0', 'xxxxxxxxx 가가가가', '파일'), node('n1', 'xxxxxxxxxxxxx 가', '훅'), node('n2', 'xxxxxxxxxx 가', '훅'), node('n3', 'xxxxxxxxxxxxxx', 'MCP 도구'), node('n4', 'xxxxxx 가가x가가x', '스킬'), node('n5', '가가 xxxxxxxxx', '파일'), node('n6', 'xxxxxx가 가 가가 가가')],
    edges: [edge('n0', 'n1', '가가 가가'), edge('n0', 'n2', '가가 가가'), edge('n0', 'n3', '가가 가가'), edge('n0', 'n4', '가가 가가'), edge('n6', 'n4', '가가 가가 가가'), edge('n4', 'n3', '가가가 가가'), edge('n3', 'n5', '가가 가가가')],
  }
  it('real case 2026-12-03: four arrows fanning out of one box, each with a label', () => {
    expect(problems(fan)).toEqual([])
    expect(problems(fan, {})).toEqual([])
    expect(problems(fan, SOME, 1)).toEqual([])
    // 사용자 캡처(2026-12-03)에서 폭이 모자라 가로 스크롤이 생겼다: 좁은 칸에서는 더 좁게 놓인다
    expect(layout(fan, { ...SOME, room: 1 }).width).toBeLessThan(layout(fan, SOME).width)
    const starts = layout(fan).edges.slice(0, 4).map((e: any) => e.pts[0][0])
    expect(new Set(starts).size).toBe(4)
  })

  it('every real diagram in orca-plugin-dev/fixtures/layout-cases (text masked)', () => {
    // 실제 세션 그림의 글을 글자 종류·길이만 같게 가린 사본. 폴더가 비면 건너뛰지 않고 실패한다
    const dir = fileURLToPath(new URL('../../orca-plugin-dev/fixtures/layout-cases/', import.meta.url))
    const names = readdirSync(dir).filter((n) => n.endsWith('.json'))
    expect(names.length).toBeGreaterThan(0)
    for (const n of names) {
      const d = JSON.parse(readFileSync(dir + n, 'utf8'))
      expect(problems(d), n).toEqual([])
      expect(problems(d, {}), n).toEqual([])
      // 좁은 칸에서 다시 놓는 배치 하나하나(간격 줄임 · 두 줄 · 세 줄 · 왼쪽 → 오른쪽)도
      for (const s of [1, 2, 3, 'lr'] as const) expect(problems(d, SOME, undefined, s), `${n} ${s}`).toEqual([])
    }
  })

  it('every real diagram fits a 700 and a 1000 wide panel without sideways scroll', () => {
    // 그림 칸 폭: 패널 폭 - 세로 스크롤 막대 12 - body 여백 24 - 테두리 2 - 안쪽 여백 24 (설명 칸은 상자를 눌렀을 때만 자리를 차지한다)
    const dir = fileURLToPath(new URL('../../orca-plugin-dev/fixtures/layout-cases/', import.meta.url))
    for (const n of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
      const d = JSON.parse(readFileSync(dir + n, 'utf8'))
      for (const room of [638, 938]) expect(layout(d, { ...SOME, room }).width * MIN_SCALE, `${n} @${room}`).toBeLessThanOrEqual(room)
    }
  })

  it('random diagrams, with loops and repeated arrows', () => {
    let seed = 7
    const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n)
    const kinds = ['단계', '판단', '결과', ...PARTS]
    let checked = 0
    for (let t = 0; t < 400; t++) {
      const n = 2 + rnd(9)
      const nodes = Array.from({ length: n }, (_, i) => node(`n${i}`, ko(1 + rnd(12)), kinds[rnd(kinds.length)]))
      const edges = Array.from({ length: rnd(Math.min(20, n * 2)) }, () => edge(`n${rnd(n)}`, `n${rnd(n)}`, rnd(2) ? ko(1 + rnd(5)) : undefined))
      const d = { nodes, edges }
      expect(problems(d), JSON.stringify(d)).toEqual([])
      expect(problems(d, SOME, 1), JSON.stringify(d)).toEqual([])
      for (const s of [1, 2, 3, 'lr'] as const) expect(problems(d, SOME, undefined, s), `${s} ${JSON.stringify(d)}`).toEqual([])
      checked++
    }
    expect(checked).toBe(400)
  })
})

// drawDiagram 이 쓰는 만큼만 흉내 낸 DOM
function fakeDoc() {
  const doc: any = {
    createTextNode: (textContent: string) => ({ textContent, children: [], attrs: {} }),
    createElementNS: (_ns: string, tag: string) => {
      const e: any = {
        tag, attrs: {} as Record<string, string>, children: [] as any[], textContent: '', ownerDocument: doc,
        setAttribute(k: string, v: unknown) { e.attrs[k] = String(v) },
        getAttribute(k: string) { return e.attrs[k] ?? null },
        append(...cs: any[]) { e.children.push(...cs) },
        replaceChildren(...cs: any[]) { e.children = cs },
      }
      return e
    },
  }
  return doc
}
const all = (e: any): any[] => [e, ...e.children.flatMap(all)]

describe('drawDiagram', () => {
  const d = {
    nodes: [node('a', '검사 장치', '파일'), node('b', 'lint.py', '스크립트'), node('c', '실패?', '판단')],
    edges: [edge('a', 'b', '읽음'), edge('b', 'c'), edge('c', 'a')],
  }
  const draw = (look: any) => {
    const svg = fakeDoc().createElementNS('', 'svg')
    svg.append('old')
    drawDiagram(svg, d as any, { cardKind: () => null, guess: () => false, others: () => 0, big: true, seed: 3, ...look })
    return svg
  }
  const boxes = (svg: any) => svg.children.filter((c: any) => c.attrs.class === 'node')
  const texts = (g: any) => all(g).filter((e) => e.tag === 'text').map((e) => e.textContent)

  it('draws boxes with layout size and kind look', () => {
    const svg = draw({ cardKind: (i: number) => (i === 0 ? '훅' : null), guess: (i: number) => i === 1, others: (i: number) => (i === 0 ? 2 : 0) })
    const l = layout(d, { cardKind: (i: number) => (i === 0 ? '훅' : null), guess: (i: number) => i === 1, others: (i: number) => (i === 0 ? 2 : 0) })
    expect(svg.children).not.toContain('old')
    expect(svg.attrs.viewBox).toBe(`0 0 ${l.width} ${l.height}`)
    const [a, b, c] = boxes(svg)
    expect(texts(a)).toEqual(['훅', '다른 그림 2', '검사 장치'])
    expect(a.children[0].opts).toMatchObject({ stroke: '#ea580c', fill: '#ea580c40', fillStyle: 'hachure', seed: 3 })
    expect(a.children[0].opts.strokeLineDash).toBeUndefined()
    expect(texts(b)).toEqual(['스크립트 ?', 'lint.py'])
    expect(b.children[0].opts.strokeLineDash).toEqual([6, 4])
    expect(c.children[0].what).toBe('polygon')
    expect(texts(c)).toEqual(['실패?'])
    expect(c.children[0].opts).toMatchObject({ stroke: '#9ca3af', strokeLineDash: [5, 4] })
    expect(c.children[0].opts.fill).toBeUndefined()
  })

  it('hides badges when not big', () => {
    const svg = draw({ big: false, others: () => 1 })
    expect(texts(boxes(svg)[0])).toEqual(['검사 장치'])
  })

  it('labels sit right of their arrow and are drawn after the boxes', () => {
    const svg = draw({})
    const l = layout(d, { cardKind: () => null, guess: () => false, others: () => 0 })
    const lab = svg.children.find((e: any) => e.tag === 'text' && e.textContent === '읽음')
    expect(lab.attrs['text-anchor']).toBe('middle')
    expect([Number(lab.attrs.x), Number(lab.attrs.y)]).toEqual([l.edges[0].label.x, l.edges[0].label.y])
    expect(Number(lab.attrs.x) - 15).toBeGreaterThan(Math.max(...l.edges[0].pts.map((p: number[]) => p[0])))
    // 글은 상자보다 뒤에 붙어 상자에 가리지 않는다
    expect(svg.children.indexOf(lab)).toBeGreaterThan(svg.children.indexOf(boxes(svg)[2]))
  })

  it('draws each arrow through its points with the head at its end', () => {
    const svg = draw({})
    const l = layout(d, { cardKind: () => null, guess: () => false, others: () => 0 })
    const shapes = all(svg).filter((c: any) => c.what === 'line' || c.what === 'linearPath')
    l.edges.forEach((e: any) => {
      const body = shapes.find((s: any) => (e.pts.length === 2 ? s.what === 'line' && s.args.slice(0, 4).join() === e.pts.flat().join() : s.what === 'linearPath' && s.args[0] === undefined) || (s.what === 'linearPath' && JSON.stringify(s.args[0]) === JSON.stringify(e.pts)))
      expect(body).toBeDefined()
      const [x, y] = e.pts.at(-1)
      const heads = shapes.filter((s: any) => s.what === 'line' && s.args[0] === x && s.args[1] === y)
      expect(heads).toHaveLength(2)
      // 화살촉은 마지막 선분 방향을 따른다: 아래로 가는 화살표면 두 날개가 위쪽
      const [px, py] = e.pts.at(-2)
      if (px === x && py < y) for (const h of heads) expect(h.args[3]).toBeLessThan(y)
    })
  })

  it('returns the layout it drew', () => {
    const look = { cardKind: () => null, guess: () => false, others: () => 3, big: true, seed: 1 }
    // 배지 자리 때문에 look 없는 layout 과 폭이 다른 그림
    const wide = { nodes: [node('r'), node('a', 'a', 'MCP 도구'), node('b', 'b', 'MCP 도구'), node('c', 'c', 'MCP 도구')], edges: [edge('r', 'a'), edge('r', 'b'), edge('r', 'c')] }
    const svg = fakeDoc().createElementNS('', 'svg')
    const got = drawDiagram(svg, wide as any, look)
    expect(got).toEqual(layout(wide, look))
    expect(got.width).not.toBe(layout(wide).width)
    expect(svg.attrs.viewBox).toBe(`0 0 ${got.width} ${got.height}`)
  })

  it('wires box events to onBox', () => {
    const got: unknown[] = []
    const svg = draw({ onBox: (i: number, how: string) => got.push([i, how]) })
    const g = boxes(svg)[2]
    g.onmouseenter(); g.onmouseleave(); g.onclick({ stopPropagation() {} })
    expect(got).toEqual([[2, 'enter'], [2, 'leave'], [2, 'click']])
  })

  it('boxes with onBox are keyboard buttons named after the box', () => {
    const got: unknown[] = []
    const svg = draw({ onBox: (i: number, how: string) => got.push([i, how]) })
    const g = boxes(svg)[1]
    expect(g.attrs).toMatchObject({ tabindex: '0', role: 'button', 'aria-label': 'lint.py' })
    let prevented = 0
    const key = (k: string) => g.onkeydown({ key: k, preventDefault: () => prevented++, stopPropagation() {} })
    g.onfocus(); key('Enter'); key(' '); key('a'); g.onblur()
    expect(got).toEqual([[1, 'enter'], [1, 'click'], [1, 'click'], [1, 'leave']])
    expect(prevented).toBe(2)
    // 썸네일(onBox 없음)의 상자는 Tab 이 들르지 않는다: 카드 자체가 버튼이다
    expect(boxes(draw({}))[1].attrs.tabindex).toBeUndefined()
  })
})

// ---- 5판: 번호 배지 · 한 줄 정체 · 레인 ----
const STEPS = [0, 1, 2, 3, 'lr'] as const

describe('v5 boxes: number badge, one-line identity, lanes', () => {
  it('the approved mockup diagram has no overlap in any layout, lanes included', () => {
    const lk = look5(MOCKUP)
    expect(lk.lane).toEqual(['Claude Code 세션', '모드', 'Claude Code 세션', '모드', '모드', '파일 시스템', 'Orca', 'Orca'])
    for (const s of STEPS) expect(problems(MOCKUP, lk, undefined, s), String(s)).toEqual([])
    const l = layout(MOCKUP, lk)
    expect(l.lanes.map((x: any) => x.name).sort()).toEqual(['Claude Code 세션', 'Orca', '모드', '파일 시스템'])
  })

  it('every real diagram, v5 look, every step', () => {
    const dir = fileURLToPath(new URL('../../orca-plugin-dev/fixtures/layout-cases/', import.meta.url))
    for (const n of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
      const d = JSON.parse(readFileSync(dir + n, 'utf8'))
      for (const s of STEPS) expect(problems(d, look5(d), undefined, s), `${n} ${s}`).toEqual([])
      for (const s of STEPS) expect(problems(d, look5(d, { lane: null }), undefined, s), `${n} flat ${s}`).toEqual([])
    }
  })

  it('every real diagram fits a 700 and a 1000 wide panel without sideways scroll (list column beside it at 1000)', () => {
    // 그림 칸 폭: 패널 폭 - 세로 스크롤 막대 12 - body 여백 24 - 테두리 2 - 안쪽 여백 24, 760px 이상이면 목록 290 과 사이 12 를 더 뺀다
    const dir = fileURLToPath(new URL('../../orca-plugin-dev/fixtures/layout-cases/', import.meta.url))
    for (const n of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
      const d = JSON.parse(readFileSync(dir + n, 'utf8'))
      for (const room of [638, 636]) expect(layout(d, { ...look5(d), room }).width * MIN_SCALE, `${n} @${room}`).toBeLessThanOrEqual(room)
    }
  })

  it('random diagrams with lanes, every step', () => {
    let seed = 11
    const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n)
    const kinds = ['단계', '판단', '결과', ...PARTS]
    const wheres = [undefined, ['Orca'], ['~', 'x'], ['mcp 서버'], ['settings.json'], ['아무 곳']]
    let laned = 0
    for (let t = 0; t < 300; t++) {
      const n = 2 + rnd(9)
      const nodes = Array.from({ length: n }, (_, i) => {
        const kind = kinds[rnd(kinds.length)]
        const nd: any = node(`n${i}`, ko(1 + rnd(12)), kind)
        if (PARTS.includes(kind)) nd.part = { is: ko(rnd(30)) || 'x', where: wheres[rnd(wheres.length)], src: 'x' }
        else if (rnd(2)) nd.does = ko(1 + rnd(40))
        return nd
      })
      const edges = Array.from({ length: rnd(Math.min(20, n * 2)) }, () => edge(`n${rnd(n)}`, `n${rnd(n)}`, rnd(2) ? ko(1 + rnd(5)) : undefined))
      const d = { nodes, edges }
      const lk = look5(d)
      if (lk.lane) laned++
      for (const s of STEPS) expect(problems(d, lk, undefined, s), `${s} ${JSON.stringify(d)}`).toEqual([])
    }
    expect(laned).toBeGreaterThan(100)
  }, 60000)
})

describe('v5 layout details', () => {
  const isCorner = (ln: any) => [ln.y + 3 + 9, ln.y + ln.h - 3 - 9].some((v) => Math.abs(v - ln.title.cy) < 1e-9) && [ln.x + 4 + ln.title.w / 2, ln.x + ln.w - 4 - ln.title.w / 2].some((v) => Math.abs(v - ln.title.cx) < 1e-9)

  it('text width guesses: system font Hangul as wide as its size, ASCII 0.6; chips at 12.6px', () => {
    expect(sans('가a', 10)).toBe(16)
    expect(sans('', 10)).toBe(0)
    // ASCII 끝(U+007F)까지만 좁은 글자다. 그 다음(U+0080~)은 넓게 잰다
    expect(sans('', 10)).toBe(16)
    expect(chipW('훅')).toBeCloseTo(22.6, 9)
    // 작은 글은 하한 배율에서도 11px 이상
    for (const fs of [SMALL, SUB, TITLE_FS]) expect(fs * MIN_SCALE).toBeGreaterThanOrEqual(11)
  })

  it('cut keeps text that fits and otherwise ends it with … within the room, without a space before …', () => {
    expect(cut('가나다', 39)).toBe('가나다')
    expect(cut('가나다라마', 39)).toBe('가나…')
    expect(cut('가나다라마', 38.9)).toBe('가…')
    expect(cut('가 나다라', 34)).toBe('가…')
    expect(cut('가나', 0)).toBe('…')
  })

  it('v5 box sizes: name + one-line identity, a number on every box, a chip on parts; a diamond shows only its name', () => {
    const d = { nodes: [node('p', '가나', '훅'), node('s', '가'), node('q', '가', '판단'), node('n', ko(10))], edges: [] }
    const long = '가나다라마바사아자차카타파하'
    const l = layout(d, { no: [1, 2, 3, 4], sub: (i: number) => [long, undefined, long, '가'][i] })
    expect(l.boxes.p).toMatchObject({ w: 8 * 13 + 20, h: 58, sub: '가나다라마바사…', part: true })
    expect(l.boxes.s).toMatchObject({ w: 45, h: 40, sub: '' })
    expect(l.boxes.q).toMatchObject({ w: 65, h: 46, sub: '', diamond: true })
    // 이름이 넓으면 정체도 이름 폭까지
    expect(l.boxes.n).toMatchObject({ w: 150 + 30, h: 58, sub: '가' })
    // 짧은 부품 상자는 칩 · 번호가 들어갈 폭을 갖는다: 6 + 칩 + 6 + 번호 24 + 6
    const short = layout({ nodes: [node('p', 'x', 'MCP 도구')], edges: [] }, { no: [1], cardKind: () => null, guess: () => true, others: () => 0 })
    expect(short.boxes.p.w).toBeCloseTo(6 + chipW('MCP 도구 ?') + 6 + 24 + 6, 9)
    // 번호 자리 9 는 모든 상자 위에 둔다(그림 위 여백 8 뒤). 한 줄에서 가장 큰 상자 p(58) 기준
    expect(l.boxes.p.y - 29).toBe(8 + 9)
    expect(layout({ nodes: [node('s', '가')], edges: [] }).boxes.s.y - 18).toBe(8)
  })

  it('real case: the mockup names every lane in a lane corner, so the lanes stay narrow (609 wide, not 1131)', () => {
    const lk = look5(MOCKUP)
    const l = place(MOCKUP, lk, 0)
    expect(l.lanes).toHaveLength(4)
    for (const ln of l.lanes) expect(isCorner(ln), ln.name).toBe(true)
    expect(Math.round(l.width)).toBe(609)
    // 폭 1000 패널(그림 칸 636)에서도 레인을 지킨다
    expect(layout(MOCKUP, { ...lk, room: 636 }).lanes).toHaveLength(4)
    // 레인이 있으면 줄 간격이 넓다(52): 레인 위 · 아래 띠에 이름이 들어간다
    expect(RANK_LANE).toBe(52)
    const flat = place(MOCKUP, { ...lk, lane: null }, 0)
    expect(l.boxes.p.y - l.boxes.x.y).toBeGreaterThan(flat.boxes.p.y - flat.boxes.x.y + 15)
    expect(flat.lanes).toEqual([])
  })

  it('a lane with no free corner gets its name placed by dagre as a box (random case)', () => {
    const d = { nodes: [node('n0', ko(9), '스킬'), node('n1', ko(5), '파일'), node('n2', ko(1), '파일'), node('n3', ko(9), '파일'), node('n4', ko(5))], edges: [edge('n3', 'n2'), edge('n1', 'n3'), edge('n0', 'n4'), edge('n2', 'n2'), edge('n4', 'n2'), edge('n1', 'n0'), edge('n1', 'n2'), edge('n2', 'n1')] }
    const where = [['settings.json'], undefined, ['settings.json'], ['settings.json'], undefined]
    const subs = [ko(6), ko(26), ko(8), ko(4), undefined]
    const lk = { cardKind: () => null, guess: () => false, others: () => 0, no: numbers(flowOrder(d)), sub: (i: number) => subs[i], lane: lanes(d, () => null, (i) => where[i]) }
    const l = place(d, lk, 1)
    expect(l.lanes.every(isCorner)).toBe(false)
    expect(problems(d, lk, undefined, 1)).toEqual([])
  })

  it('real cases: a laned diagram too wide at every step falls back to the same steps without lanes', () => {
    const dir = fileURLToPath(new URL('../../orca-plugin-dev/fixtures/layout-cases/', import.meta.url))
    const all = readdirSync(dir).filter((n) => n.endsWith('.json')).map((n) => JSON.parse(readFileSync(dir + n, 'utf8')))
    for (const title of ['xxxxxxxxx 가가가가가 가가가 가가가', '가가가가가 가가 가 가가 가가']) {
      const d = all.find((x) => x.title === title)
      const lk = look5(d)
      expect(lk.lane, title).not.toBeNull()
      for (const s of STEPS) expect(place(d, lk, s).width * MIN_SCALE, `${title} ${s}`).toBeGreaterThan(636)
      const l = layout(d, { ...lk, room: 636 })
      expect(l.lanes, title).toEqual([])
      expect(l.width * MIN_SCALE).toBeLessThanOrEqual(636)
      // 레인 없이도 넓은 칸에서는 레인을 지킨다
      expect(layout(d, { ...lk, room: 5000 }).lanes.length).toBeGreaterThan(1)
    }
  })
})

describe('corner: where a lane name fits', () => {
  const ln = { name: '모드', x: 100, y: 50, w: 200, h: 120 }
  const w = sans('모드', TITLE_FS) + 12
  const empty = { boxes: {}, edges: [] }
  const box = (x: number, y: number, bw: number, bh: number) => ({ x, y, w: bw, h: bh })
  const at = (t: any) => [t.cx - w / 2, t.cy - 9]

  it('top left first, the text 6 in from the slot and its baseline 4.5 under the middle', () => {
    const t = corner(empty, ln, [], [0, 0])
    expect(at(t)).toEqual([104, 53])
    expect(t).toEqual({ x: 104 + 6, y: 53 + 9 + 4.5, w, cx: 104 + w / 2, cy: 53 + 9 })
  })

  it('then top right, bottom left, bottom right, then none', () => {
    // 상자 사각형은 위로 배지 자리 9 까지 친다
    const tl = box(110, 80 + 9 + 1, 20, 20) // 위 끝 = 90 - 10 - 9 = 71: 이름 칸(53~71) + 여백 1 에 닿는다
    expect(at(corner({ boxes: { tl }, edges: [] }, ln, [], [0, 0]))).toEqual([300 - 4 - w, 53])
    const tr = box(290, 60, 20, 20)
    expect(at(corner({ boxes: { tl, tr }, edges: [] }, ln, [], [0, 0]))).toEqual([104, 170 - 3 - 18])
    const bl = box(110, 160, 20, 20)
    expect(at(corner({ boxes: { tl, tr, bl }, edges: [] }, ln, [], [0, 0]))).toEqual([300 - 4 - w, 149])
    const br = box(290, 160, 20, 20)
    expect(corner({ boxes: { tl, tr, bl, br }, edges: [] }, ln, [], [0, 0])).toBeNull()
  })

  it('a box just clear of the slot, counting its badge room and a 1px margin, leaves it free', () => {
    const clear = box(110, 72 + 10 + 9 + 0.01, 20, 20) // 배지 위 끝 72.01 > 71 + 1
    expect(at(corner({ boxes: { clear }, edges: [] }, ln, [], [0, 0]))).toEqual([104, 53])
    const near = box(104 + w + 1 + 10 - 0.01, 60, 20, 20) // 왼쪽 끝이 이름 칸 오른쪽 + 1 바로 안
    expect(at(corner({ boxes: { near }, edges: [] }, ln, [], [0, 0]))).not.toEqual([104, 53])
    const far = box(104 + w + 1 + 10 + 0.01, 60, 20, 20)
    expect(at(corner({ boxes: { far }, edges: [] }, ln, [], [0, 0]))).toEqual([104, 53])
    const left = box(103 - 10 - 0.01 + 0.02, 60, 20, 20) // 오른쪽 끝 103.01 > 103
    expect(at(corner({ boxes: { left }, edges: [] }, ln, [], [0, 0]))).not.toEqual([104, 53])
    const above = box(120, 52 - 10 - 0.02, 20, 20) // 아래 끝 51.98 < 52
    expect(at(corner({ boxes: { above }, edges: [] }, ln, [], [0, 0]))).toEqual([104, 53])
    // 이름 칸(여백 포함 103~143 · 52~72)의 테두리에 딱 닿기만 하는 상자는 막지 않는다
    expect(w).toBe(38)
    for (const touch of [box(93, 60, 20, 20), box(153, 60, 20, 20), box(120, 42, 20, 20), box(120, 72 + 9 + 10, 20, 20)]) {
      expect(at(corner({ boxes: { touch }, edges: [] }, ln, [], [0, 0])), JSON.stringify(touch)).toEqual([104, 53])
    }
  })

  it('an arrow through the slot, even a slanted one, blocks it; one passing by does not', () => {
    const through = { pts: [[110, 0], [110, 40], [112, 300]], label: null }
    expect(at(corner({ boxes: {}, edges: [through] }, ln, [{}], [0, 0]))).toEqual([300 - 4 - w, 53])
    const slant = { pts: [[90, 50], [130, 80]], label: null }
    expect(at(corner({ boxes: {}, edges: [slant] }, ln, [{}], [0, 0]))).toEqual([300 - 4 - w, 53])
    const by = { pts: [[102.5, 0], [102.5, 300]], label: null }
    expect(at(corner({ boxes: {}, edges: [by] }, ln, [{}], [0, 0]))).toEqual([104, 53])
  })

  it('an arrow label blocks it, measured like the label (middle or start anchored), plus the pill room in v5', () => {
    const lw = (est('가가') * 14) / 16
    const mid = (x: number) => ({ pts: [[0, 0], [0, 1]], label: { x, y: 60, 'text-anchor': 'middle' } })
    // 가운데 정렬 글의 왼쪽 끝이 이름 칸 오른쪽 + 1 에서 2 떨어짐: 알약 여백 3 이면 닿는다
    const x = 104 + w + 1 + 2 + lw / 2
    expect(at(corner({ boxes: {}, edges: [mid(x)] }, ln, [{ label: '가가' }], [0, 0]))).toEqual([104, 53])
    expect(at(corner({ boxes: {}, edges: [mid(x)] }, ln, [{ label: '가가' }], LAB_PAD))).toEqual([300 - 4 - w, 53])
    const start = { pts: [[0, 0], [0, 1]], label: { x: 104 + w, y: 60, 'text-anchor': 'start' } }
    expect(at(corner({ boxes: {}, edges: [start] }, ln, [{ label: '가가' }], [0, 0]))).toEqual([300 - 4 - w, 53])
    // 'start' 글은 x 에서 오른쪽으로 뻗는다: 왼쪽 끝이 이름 칸 왼쪽 0.5 안. 가운데 정렬로 쟀다면 닿지 않을 자리
    const startLeft = { pts: [[0, 0], [0, 1]], label: { x: 103 - lw + 0.5, y: 60, 'text-anchor': 'start' } }
    expect(at(corner({ boxes: {}, edges: [startLeft] }, ln, [{ label: '가가' }], [0, 0]))).toEqual([300 - 4 - w, 53])
    // 글 없는 화살표와 글 있는 화살표가 섞여도 글은 제 화살표의 글 폭으로 잰다
    const plain = { pts: [[0, 0], [0, 1]], label: null }
    expect(at(corner({ boxes: {}, edges: [plain, startLeft] }, ln, [{}, { label: '가가' }], [0, 0]))).toEqual([300 - 4 - w, 53])
    expect(at(corner({ boxes: {}, edges: [plain, startLeft] }, ln, [{}, { label: '가' }], [0, 0]))).toEqual([104, 53])
    // 위아래: 글 몸통(기준선 위 12 · 아래 3)에 알약 1
    const low = { pts: [[0, 0], [0, 1]], label: { x: 110, y: 71 + 1 + 12 + 0.5, 'text-anchor': 'middle' } }
    expect(at(corner({ boxes: {}, edges: [low] }, ln, [{ label: '가가' }], [0, 0]))).toEqual([104, 53])
    expect(at(corner({ boxes: {}, edges: [low] }, ln, [{ label: '가가' }], [0, 1]))).not.toEqual([104, 53])
    const high = { pts: [[0, 0], [0, 1]], label: { x: 110, y: 52 - 3 - 0.5, 'text-anchor': 'middle' } }
    expect(at(corner({ boxes: {}, edges: [high] }, ln, [{ label: '가가' }], [0, 0]))).toEqual([104, 53])
    expect(at(corner({ boxes: {}, edges: [high] }, ln, [{ label: '가가' }], [0, 1]))).not.toEqual([104, 53])
    const left = { pts: [[0, 0], [0, 1]], label: { x: 103 - lw / 2 - 2, y: 60, 'text-anchor': 'middle' } }
    expect(at(corner({ boxes: {}, edges: [left] }, ln, [{ label: '가가' }], [0, 0]))).toEqual([104, 53])
    expect(at(corner({ boxes: {}, edges: [left] }, ln, [{ label: '가가' }], LAB_PAD))).not.toEqual([104, 53])
  })

  it('through: a segment counts only when it goes inside the box, not along or onto its border', () => {
    const r = [103, 52, 143, 72]
    const yes: number[][][] = [
      [[110, 0], [110, 300]], [[110, 300], [110, 0]], [[0, 60], [300, 60]], [[300, 60], [0, 60]], [[90, 50], [130, 80]],
      [[110, 60], [110, 60]], // 점 하나가 안에
      [[110, 40], [110, 53]], [[110, 71], [110, 200]], // 끝 · 처음만 안에
      [[100, 49], [106, 55]], // 귀퉁이를 조금 스침(점 찍기로는 놓칠 만큼)
    ]
    const no: number[][][] = [
      [[102.5, 0], [102.5, 300]], [[103, 0], [103, 300]], [[143, 0], [143, 300]], [[150, 0], [150, 300]],
      [[0, 52], [300, 52]], [[0, 72], [300, 72]], [[0, 80], [300, 80]],
      [[103, 60], [103, 60]], [[143, 72], [143, 72]],
      [[96, 57], [106, 47]], // 두 범위는 겹쳐도 선은 귀퉁이 밖
      [[110, 0], [110, 51]], [[110, 73], [110, 200]], [[110, 0], [110, 52]], [[110, 72], [110, 200]],
      [[0, 0], [10, 300]],
    ]
    for (const [a, b] of yes) expect(through(a, b, r), JSON.stringify([a, b])).toBe(true)
    for (const [a, b] of no) expect(through(a, b, r), JSON.stringify([a, b])).toBe(false)
  })

  it('a lane too narrow or too short for the name has no corner', () => {
    expect(corner(empty, { ...ln, w: w + 8 }, [], [0, 0])).not.toBeNull()
    expect(corner(empty, { ...ln, w: w + 7.9 }, [], [0, 0])).toBeNull()
    expect(corner(empty, { ...ln, h: 24 }, [], [0, 0])).not.toBeNull()
    expect(corner(empty, { ...ln, h: 23.9 }, [], [0, 0])).toBeNull()
  })
})

describe('drawDiagram v5: styles, chips, numbers, pills', () => {
  const draw = (style?: string, extra: any = {}) => {
    const svg = fakeDoc().createElementNS('', 'svg')
    const placed = drawDiagram(svg, MOCKUP as any, { ...look5(MOCKUP), seed: 1, ...(style ? { style } : {}), ...extra })
    return { svg, placed }
  }
  const byClass = (svg: any, cls: string) => all(svg).filter((e) => e.attrs.class === cls)
  const nodes = (svg: any) => byClass(svg, 'node')

  it('the style becomes the svg class; sketch is the default and the only one drawn with rough', () => {
    expect(draw().svg.attrs.class).toBe('st-sketch')
    for (const s of ['clean', 'chalk']) {
      const { svg } = draw(s)
      expect(svg.attrs.class).toBe(`st-${s}`)
      expect(all(svg).some((e) => e.what)).toBe(false)
      expect(byClass(svg, 'l')).toHaveLength(MOCKUP.edges.length)
      expect(byClass(svg, 'hd')).toHaveLength(MOCKUP.edges.length)
    }
    expect(all(draw('sketch').svg).filter((e) => e.what === 'rectangle')).toHaveLength(MOCKUP.nodes.length)
  })

  it('lanes are drawn first, each named at its place', () => {
    const { svg, placed } = draw('clean')
    const n = placed.lanes.length
    expect(n).toBe(4)
    expect(svg.children.slice(0, n).map((g: any) => g.attrs.class)).toEqual(Array(n).fill('lane'))
    svg.children.slice(0, n).forEach((g: any, j: number) => {
      const [rect, text] = g.children
      expect(rect.attrs).toMatchObject({ x: String(placed.lanes[j].x), width: String(placed.lanes[j].w), rx: '10' })
      expect(text.attrs).toMatchObject({ class: 'lt', x: String(placed.lanes[j].title.x), y: String(placed.lanes[j].title.y) })
      expect(text.textContent).toBe(placed.lanes[j].name)
    })
  })

  it('every box has its number top right, a ring, its name and identity; parts get a kind chip top left', () => {
    const { svg, placed } = draw('clean')
    const lk = look5(MOCKUP)
    nodes(svg).forEach((g: any, i: number) => {
      const nd = MOCKUP.nodes[i]
      const p = placed.boxes[nd.id]
      const top = p.y - p.h / 2
      expect(g.attrs['data-i']).toBe(String(i))
      const nb = g.children.find((c: any) => c.attrs.class === 'nb')
      const [circle, num] = nb.children
      expect(circle.attrs).toMatchObject({ cx: String(p.x + p.w / 2 - 9 - 3), cy: String(top), r: '9' })
      expect(num.textContent).toBe(String(lk.no[i]))
      expect(g.children.filter((c: any) => c.attrs.class === 'ring')).toHaveLength(1)
      const t = g.children.find((c: any) => c.attrs.class === 't')
      expect(t.textContent).toBe(nd.label)
      expect(t.attrs.y).toBe(String(top + 28))
      const s = g.children.find((c: any) => c.attrs.class === 's')
      expect(s.textContent).toBe(p.sub)
      expect(s.attrs.y).toBe(String(top + 47))
      const chip = g.children.find((c: any) => c.attrs.class === 'chip')
      if (nd.part) {
        expect(chip.textContent).toBe(nd.kind)
        expect(chip.attrs.x).toBe(String(p.x - p.w / 2 + 6 + chipW(nd.kind) / 2))
      } else expect(chip).toBeUndefined()
      expect(g.children[0].attrs.class).toBe(nd.part ? 'box' : 'box np')
    })
    // 번호 순서: q h a t f x p b
    expect(nodes(svg).map((g: any) => g.children.find((c: any) => c.attrs.class === 'nb').children[1].textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
  })

  it('only clipped identities expose their full text for the hover bubble', () => {
    const svg = fakeDoc().createElementNS('', 'svg')
    const d = {
      nodes: ['단계', '단계', '판단', '단계'].map((kind, i) => ({ id: String(i), label: '가', kind })),
      edges: [],
    }
    const long = '가나다라마바사아자차카타파하'
    drawDiagram(svg, d as any, { no: [1, 2, 3, 4], sub: (i: number) => [long, '가…', long, ''][i], style: 'clean' })
    expect(nodes(svg).map((g: any) => g.attrs['data-full-sub'])).toEqual([long, undefined, undefined, undefined])
    expect(byClass(svg, 's').map((s: any) => s.textContent)).toEqual(['가나다라마바사…', '가…'])
  })

  it('marks complete terms in labels and visible identities using the known preference', () => {
    const svg = fakeDoc().createElementNS('', 'svg')
    const d = {
      nodes: [node('a', 'run()과 code.run()'), node('b', '시작'), node('c', 'NotPreToolUse')],
      edges: [],
      terms: [
        { term: 'run()', means: '명령을 실행한다.' },
        { term: 'code.run()', means: '코드를 실행한다.' },
        { term: 'PreToolUse', means: '도구 실행 직전에 호출한다.' },
        { term: 'PreToolUseManager', means: '도구 실행 전 훅 관리' },
      ],
    }
    const look = { big: true, no: [1, 2, 3], sub: (i: number) => [
      'PreToolUse를 아주 길게 풀어 쓰다가 잘린다.', 'PreToolUseManager라는 이름도 잘린다.', '',
    ][i], style: 'clean', termKnown: (term: string) => term === 'run()' }
    const plain = drawDiagram(svg, { ...d, terms: [] } as any, look)
    const annotated = drawDiagram(svg, d as any, look)
    expect(annotated).toEqual(plain)
    expect(all(svg).filter((e) => e.tag === 'tspan').map((e) => [e.textContent, e.attrs.class, e.attrs['data-term-means']])).toEqual([
      ['run()', '', '명령을 실행한다.'],
      ['code.run()', 'term-unfamiliar', '코드를 실행한다.'],
      ['PreToolUse', 'term-unfamiliar', '도구 실행 직전에 호출한다.'],
    ])
  })

  it('a box without identity puts its name in the middle', () => {
    const svg = fakeDoc().createElementNS('', 'svg')
    const d = { nodes: [{ id: 'a', label: '가', kind: '단계' }], edges: [] }
    const placed = drawDiagram(svg, d as any, { ...look5(d), style: 'clean' })
    const t = all(svg).find((e) => e.attrs.class === 't')
    expect(t.attrs.y).toBe(String(placed.boxes.a.y + 6))
    expect(all(svg).some((e) => e.attrs.class === 's')).toBe(false)
  })

  it('arrow labels sit in a pill 3 wider each side and 1 taller than the label room; the pill carries the arrow number', () => {
    const { svg, placed } = draw('clean')
    const pills = byClass(svg, 'lab')
    const labeled = MOCKUP.edges.flatMap((e, k) => (e.label ? [k] : []))
    expect(pills.map((p: any) => p.attrs['data-k'])).toEqual(labeled.map(String))
    pills.forEach((p: any, j: number) => {
      const k = labeled[j]
      const at = placed.edges[k].label
      const w = PILL(MOCKUP.edges[k].label!)
      const [rect, text] = p.children
      expect(Number(rect.attrs.x)).toBeCloseTo(at.x - w / 2 - 3, 9)
      expect(Number(rect.attrs.width)).toBeCloseTo(w + 6, 9)
      expect(rect.attrs).toMatchObject({ y: String(at.y - 13), height: '17' })
      expect(text.textContent).toBe(MOCKUP.edges[k].label)
      expect(text.attrs['data-k']).toBeUndefined()
    })
    // 손그림은 글에 data-k
    const sk = byClass(draw('sketch').svg, 'el')
    expect(sk.map((t: any) => t.attrs['data-k'])).toEqual(labeled.map(String))
    expect(byClass(draw('sketch').svg, 'lab')).toEqual([])
    // 글은 상자 뒤에 붙는다(상자에 가리지 않게)
    const kids = svg.children.map((c: any) => c.attrs.class)
    expect(kids.lastIndexOf('node')).toBeLessThan(kids.indexOf('lab'))
    expect(byClass(svg, 'edge').map((g: any) => g.attrs['data-k'])).toEqual(MOCKUP.edges.map((_, k) => String(k)))
  })

  it('a start-anchored pill starts at the label', () => {
    const svg = fakeDoc().createElementNS('', 'svg')
    const d = { nodes: [{ id: 'a', label: '가', kind: '단계' }], edges: [{ from: 'a', to: 'a', label: '다시' }] }
    const placed = drawDiagram(svg, d as any, { ...look5(d), style: 'clean' })
    const rect = byClass(svg, 'lab')[0].children[0]
    expect(placed.edges[0].label['text-anchor']).toBe('start')
    expect(Number(rect.attrs.x)).toBe(placed.edges[0].label.x - 3)
  })

  it('chalk mixes kind colours 45% toward white and inks chips and numbers in the board colour', () => {
    expect(chalkOf('#000000')).toBe('#737373')
    expect(chalkOf('#ffffff')).toBe('#ffffff')
    expect(chalkOf('#ea580c')).toBe('#f3a379') // ea·58·0c = 234·88·12 → 243·163·121
    const { svg } = draw('chalk')
    const h = nodes(svg)[1]
    expect(h.children[0].attrs.stroke).toBe(chalkOf(KIND_COLORS['모드']))
    expect(h.children[0].attrs.fill).toBe(chalkOf(KIND_COLORS['모드']) + '26')
    expect(h.children.find((c: any) => c.attrs.class === 'chip').attrs.fill).toBe(CHALK_BG)
    const clean = nodes(draw('clean').svg)[1]
    expect(clean.children[0].attrs.fill).toBe(KIND_COLORS['모드'] + '1f')
    expect(clean.children.find((c: any) => c.attrs.class === 'chip').attrs.fill).toBe('#fff')
  })

  it('boxes are buttons named "N. name" for keyboards and screen readers', () => {
    const { svg } = draw('clean', { onBox: () => {} })
    expect(nodes(svg).map((g: any) => g.attrs['aria-label'])).toEqual(['1. 사용자 질문', '2. 판별 훅', '3. 세션 에이전트', '4. 그림 제출 도구', '5. 대신 그리기 훅', '6. 공용 폴더', '7. Orca 플러그인 워커', '8. 개념 보드'])
  })
})

describe('along: the point a share of the way along an arrow', () => {
  const pts = [[0, 0], [10, 0], [10, 30]]
  it('walks the bends by length, holds at both ends', () => {
    expect(along(pts, 0)).toEqual([0, 0])
    expect(along(pts, 0.25)).toEqual([10, 0])
    expect(along(pts, 0.125)).toEqual([5, 0])
    expect(along(pts, 0.5)).toEqual([10, 10])
    expect(along(pts, 1)).toEqual([10, 30])
    expect(along(pts, -1)).toEqual([0, 0])
    expect(along(pts, 2)).toEqual([10, 30])
  })
  it('a zero-length piece does not divide by zero', () => {
    expect(along([[5, 5], [5, 5]], 0.5)).toEqual([5, 5])
    expect(along([[0, 0], [0, 0], [0, 10]], 0.5)).toEqual([0, 5])
  })
})
