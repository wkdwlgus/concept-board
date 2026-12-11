// 그림 배치: 상자 · 화살표 · 화살표 글의 자리와 그림 칸에 맞출 배율. 그리기(draw.js)와 Orca 를 모른다.
// 겹침 시험(draw.spec.ts)과 변이 시험(Stryker)이 이 파일 전체를 지킨다.
import { T } from './texts.js'
import { Graph, layout as dagreLayout } from './vendor/dagre.esm.js'

export const PART_KINDS = ['MCP 도구', '스킬', '훅', '모드', '스크립트', '파일', '도구', '시험', '에이전트']
export const OTHERS_W = 60
const est = (s) => [...s].reduce((w, ch) => w + (ch.codePointAt(0) < 128 ? 8 : 15), 0)
export const badgeW = (s) => est(s) * 0.68 + 10
/** 시스템 글꼴 글 폭 추정(fs px): 한글은 글자 크기만큼, 아스키는 0.6 배(대문자 여유). 실측 2026-12-08: 맑은 고딕 한글 1.0 · 아스키 0.5 */
export const sans = (s, fs) => [...s].reduce((w, ch) => w + (ch.codePointAt(0) < 128 ? 0.6 : 1) * fs, 0)
// 5판 큰 그림의 작은 글: 하한 배율(0.875)에서도 11px 이상
export const SMALL = 12.6
export const SUB = 13
export const chipW = (s) => sans(s, SMALL) + 10
export const NUM_R = 9
const NUM_ROOM = 2 * NUM_R + 6 // 번호 동그라미가 오른쪽 위에서 차지하는 폭
const SUB_MIN = 110
/** 한 줄 정체를 상자 폭에 맞게 자른다: 이름 폭(작아도 SUB_MIN)까지, 넘치면 … */
export function cut(s, room) {
  const chars = [...s]
  if (sans(s, SUB) <= room) return s
  while (chars.length && sans(chars.join('') + '…', SUB) > room) chars.pop()
  return chars.join('').trimEnd() + '…'
}
export const TITLE_FS = 13
const TITLE_H = 18
export const RANK_LANE = 52
// 레인 묶음 · 이름 칸의 dagre id. 상자 id 는 에이전트가 쓴 글이라 쓸 수 없는 글자(0000)로 시작해 겹치지 않게 한다
const LANE = '\u0000lane:'
const TITLE = '\u0000title:'

// 색·배지는 상자 kind 가 아니라 저장된 카드 kind 를 따른다
export function face(d, i, look) {
  const kind = look.cardKind?.(i) ?? d.nodes[i].kind
  const part = PART_KINDS.includes(kind)
  const guess = !!look.guess?.(i)
  return { kind, part, guess, badge: kind + (guess ? T.guessMark : ''), others: part ? look.others?.(i) ?? 0 : 0 }
}

export const BADGE = 9 // 부품 상자의 종류 배지(5판은 모든 상자의 번호)가 상자 위로 나오는 높이
const LAB_H = 18
const labW = (s) => (est(s) * 14) / 16 // 화살표 글(.el)은 14px

/**
 * 계층 배치는 dagre 가 한다: 화살표 글을 줄 사이의 상자처럼 놓아 글이 상자 · 다른 글과 겹치지 않고,
 * 줄을 건너뛰는 화살표는 빈 자리로 돈다. 배지 자리는 상자 높이에 넣어 재고 그릴 때 빼낸다.
 * look 은 배지 자리를 잴 때 쓰고(없으면 배지 없음), look.room 은 그림 칸 폭이다:
 * 글자 하한(MIN_SCALE)에서도 칸보다 넓으면 가로 간격을 줄여, 그래도 넓으면 가지가 많은 상자의 자식을 두 줄 · 세 줄로 나눠 다시 놓는다.
 * 그래도 넓으면 왼쪽 → 오른쪽으로 놓아 보고 더 좁은 쪽을 쓴다(칸 안에 들면 늘 더 좁다).
 */
export function layout(d, look = {}) {
  let l = place(d, look, 0)
  // room 이 없으면 비교가 늘 거짓이라 보통 배치 그대로다. 다시 놓은 것이 더 좁을 때만 받는다(두 줄 나누기가 오히려 넓어지는 그림이 있다)
  // 레인으로 묶어 놓은 그림이 어느 단계로도 칸에 안 들면 레인 없이 같은 단계들을 놓아 본다(레인은 묶음마다 폭을 더 쓴다)
  const flat = { ...look, lane: null }
  const tries = [[look, 1], [look, 2], [look, 3], [look, 'lr']]
  if (look.lane) tries.push(...[0, 1, 2, 3, 'lr'].map((step) => [flat, step]))
  for (const [lk, step] of tries) {
    if (l.width * MIN_SCALE > look.room) {
      const next = place(d, lk, step)
      if (next.width < l.width) l = next
    }
  }
  return l
}

/**
 * step 0 보통, 1 가로 간격을 줄임, 2 · 3 거기에 가지가 넷 이상인 상자의 자식을 화살표 순서대로 돌아가며 두 줄 · 세 줄로 나눈다.
 * 'lr' 는 왼쪽 → 오른쪽: 위 → 아래로 놓은 뒤 x · y 를 바꾼다. dagre 에는 상자를 눕혀 주고(배지 자리는 양쪽에 둬 몸통이 가운데),
 * 아래 화살표 길 계산은 그 눕힌 자리에서 그대로 한다. 시험이 단계마다 직접 부른다.
 */
export function place(d, look, step) {
  const lr = step === 'lr'
  const edges = d.edges ?? []
  const lane = look.lane ?? null
  // 방향은 dagre 기본(위 → 아래), 화살표 글은 기본대로 선 오른쪽
  // 간격 줄이기는 위 → 아래에서만(왼쪽 → 오른쪽의 nodesep 은 세로 간격이고, 상자 아래로 가는 자기 고리 자리다)
  const tight = step !== 0 && !lr
  // 5판 큰 그림(look.no 가 있음): 모든 상자 오른쪽 위에 번호, 이름 아래 한 줄 정체, 사는 곳별 레인. 없으면(썸네일 · 예전 시험) 4판 모양 그대로
  const v5 = !!look.no
  const sized = (w, h, pad) => (lr ? { width: h + 2 * pad, height: w, side: h, deep: w } : { width: w, height: h + pad, side: w, deep: h })
  const nodes = d.nodes.map((nd, i) => {
    const f = face(d, i, look)
    const diamond = nd.kind === '판단'
    const lw = est(nd.label) + (diamond ? 50 : 30)
    let box
    if (v5) {
      // 마름모는 이름만(한 줄 정체까지 넣으면 마름모가 너무 커진다). 정체는 목록에 늘 있다
      const identity = diamond ? '' : look.sub?.(i) ?? ''
      const sub = cut(identity, Math.max(lw - 30, SUB_MIN))
      const fullSub = sub !== identity ? identity : null
      const room = (f.part ? 6 + chipW(f.badge) + 6 : 0) + NUM_ROOM + 6
      const w = Math.max(lw, sub ? sans(sub, SUB) + 20 : 0, room)
      box = { w, h: diamond ? 46 : sub ? 58 : 40, diamond, part: f.part, sub, fullSub }
    } else {
      // 이름이 짧은 상자도 종류 배지와 "다른 그림" 배지가 겹치지 않게 최소 폭을 둔다
      const room = f.part ? badgeW(f.badge) + (f.others ? OTHERS_W + 30 : 16) : 16
      box = { w: Math.max(lw, room), h: diamond ? 46 : 36, diamond, part: f.part }
    }
    // side 는 화살표가 닿는 변의 길이, deep 은 화살표 방향의 몸통 길이
    const pad = f.part || v5 ? BADGE : 0
    return { ...sized(box.w, box.h, pad), pad, box }
  })
  const laneIds = [...new Set(lane?.filter((l) => l !== null))]
  /** dagre 로 놓는다. titled 면 레인마다 이름 칸을 묶음 안의 상자처럼 넣어 선 · 글이 비켜 가게 한다 */
  const build = (titled) => {
    // 묶음 기능은 레인이 있을 때만 켠다: 켜기만 해도 dagre 가 줄을 더 만들어 레인 없는 그림의 배치가 바뀐다
    const g = new Graph({ multigraph: true, compound: !!lane })
    // 레인이 있으면 줄 간격을 넓혀 레인 위 · 아래 띠에 이름(18)이 들어갈 자리를 둔다(폭은 그대로)
    g.setGraph({ nodesep: tight ? 12 : 28, ranksep: lr ? 28 : lane ? RANK_LANE : 36, edgesep: tight ? 8 : 18, marginx: 8, marginy: 8 })
    d.nodes.forEach((nd, i) => g.setNode(nd.id, nodes[i]))
    for (const name of laneIds) {
      g.setNode(LANE + name, {})
      if (!titled) continue
      const tw = titleW(name)
      g.setNode(TITLE + name, { ...sized(tw, TITLE_H, 0), box: { w: tw, h: TITLE_H } })
      g.setParent(TITLE + name, LANE + name)
    }
    d.nodes.forEach((nd, i) => lane?.[i] && g.setParent(nd.id, LANE + lane[i]))
    const nth = new Map() // 상자마다 지금까지 센 나가는 화살표 수
    edges.forEach((e, k) => {
      const j = nth.get(e.from) ?? 0
      nth.set(e.from, j + 1)
      // step > 1 을 >= 1 로 바꾸는 변이는 동등하다: step 1 이면 j % 1 이 늘 0
      // Stryker disable next-line EqualityOperator
      const row = step > 1 && edges.filter((x) => x.from === e.from).length >= 4 ? j % step : 0
      const [lw, lh] = [labW(e.label ?? '') + 8, LAB_H]
      const lab = e.label ? { width: lr ? lh : lw, height: lr ? lw : lh, labeloffset: 6 } : {}
      g.setEdge(e.from, e.to, { minlen: 1 + row, ...lab }, String(k))
    })
    dagreLayout(g)
    return g
  }
  const res = route(build(false), false)
  if (!laneIds.length) return res
  // 레인 이름은 먼저 레인 귀퉁이(왼쪽 위 → 오른쪽 위 → 왼쪽 아래 → 오른쪽 아래)에서 상자 · 선 · 글과 닿지 않는 곳을 찾는다.
  // 이름 칸을 상자로 넣으면 레인이 계단처럼 옆으로 밀려 폭이 커진다(시안 그림이 960 → 1131). 빈 귀퉁이가 없는 레인이 있을 때만 그렇게 다시 놓는다
  // 레인은 5판에만 있고, 5판 깔끔 · 칠판은 글을 알약에 담는다
  const spots = res.lanes.map((ln) => corner(res, ln, edges, LAB_PAD))
  if (spots.every(Boolean)) {
    res.lanes.forEach((ln, j) => (ln.title = spots[j]))
    return res
  }
  return route(build(true), true)

  /** 놓인 그래프에서 상자 · 화살표 길 · 글 자리 · 레인을 뽑는다. */
  function route(g, titled) {
    const boxes = {}
    for (const nd of d.nodes) {
      const n = g.node(nd.id)
      boxes[nd.id] = lr ? { x: n.y, y: n.x, ...n.box } : { x: n.x, y: n.y + n.pad / 2, ...n.box }
    }
    const ge = edges.map((e, k) => g.edge(e.from, e.to, String(k)))
    // 글 자리는 바꾼 뒤의 좌표(글은 늘 가로로 쓴다)
    const labels = edges.map((e, k) => (e.label ? { x: lr ? ge[k].y : ge[k].x, y: (lr ? ge[k].x : ge[k].y) + 5, 'text-anchor': 'middle' } : null))

    // 줄마다 가장 큰 반 높이: 화살표는 줄 안에서는 세로로만 지나고, 비스듬한 선은 줄 사이 빈 띠에만 둔다
    const band = new Map()
    const addBand = (y, hh) => band.set(Math.round(y), Math.max(band.get(Math.round(y)) ?? 0, hh))
    const titles = titled ? laneIds.map((name) => TITLE + name) : []
    for (const id of [...d.nodes.map((nd) => nd.id), ...titles]) addBand(g.node(id).y, g.node(id).height / 2)
    edges.forEach((e, k) => e.label && addBand(ge[k].y, ge[k].height / 2))
    const half = (y) => band.get(Math.round(y)) ?? 0

    // 한 상자의 같은 변에 닿는 화살표들은 다른 끝의 x 순서대로 그 변 위에 나눠 벌린다
    const ends = new Map() // `${k}:0` 출발 · `${k}:1` 도착 -> x
    const sides = new Map()
    const at = (id, bottom, k, toward) => {
      const key = (bottom ? 'b' : 't') + id
      sides.set(key, [...(sides.get(key) ?? []), { k, toward }])
    }
    // 1 은 아래로, -1 은 위로(되돌아가는 화살표), 0 은 자기에게 돌아오는 화살표. dagre 는 두 상자를 같은 줄에 두지 않는다
    const dir = edges.map((e) => Math.sign(g.node(e.to).y - g.node(e.from).y))
    edges.forEach((e, k) => {
      if (!dir[k]) return
      const pts = ge[k].points
      at(e.from, dir[k] === 1, `${k}:0`, pts[1].x)
      at(e.to, dir[k] === -1, `${k}:1`, pts[pts.length - 2].x)
    })
    for (const [key, list] of sides) {
      const b = g.node(key.slice(1))
      // 마름모는 아래 · 위 꼭짓점 가까이만 쓸 수 있다
      const gap = Math.min(22, (b.side * (b.box.diamond ? 0.3 : 0.7)) / Math.max(1, list.length - 1))
      list.sort((p, q) => p.toward - q.toward).forEach((a, j) => ends.set(a.k, b.x + (j - (list.length - 1) / 2) * gap))
    }
    // 마름모의 변은 꼭짓점에서 멀어질수록 안으로 들어온다
    const edgeY = (n, x, side) => n.y + side * (n.height / 2 - (n.box.diamond ? (n.deep / 2) * Math.min(1, Math.abs(x - n.x) / (n.side / 2)) : 0))

    const flip = (pts) => (lr ? pts.map(([x, y]) => [y, x]) : pts)
    const out = edges.map((e, k) => {
      const A = g.node(e.from)
      if (!dir[k]) {
        // 자기에게 돌아오는 화살표: 오른쪽 변에서 작은 고리, 글은 고리 오른쪽(dagre 가 그 줄 오른쪽에 글 자리를 비워 둔다)
        // 왼쪽 → 오른쪽에서는 고리가 상자 아래로 가고, 글은 dagre 가 비워 둔 자리 그대로
        const r = A.x + A.side / 2
        const label = labels[k] && (lr ? labels[k] : { x: r + 20, y: A.y + 5, 'text-anchor': 'start' })
        return { pts: flip([[r, A.y - 8], [r + 14, A.y - 8], [r + 14, A.y + 8], [r + 3, A.y + 8]]), label }
      }
      const B = g.node(e.to)
      const s = dir[k]
      const [sx, ex] = [ends.get(`${k}:0`), ends.get(`${k}:1`)]
      const tip = edgeY(B, ex, -s) - s * 3
      const pts = [[sx, edgeY(A, sx, s)], [sx, A.y + s * half(A.y)]]
      for (const p of ge[k].points.slice(1, -1)) pts.push([p.x, p.y - s * half(p.y)], [p.x, p.y + s * half(p.y)])
      pts.push([ex, B.y - s * (half(B.y) + 3)], [ex, tip])
      // 같은 높이의 이웃 점은 늘 같은 점이다(줄 안 세로선이 상자 끝과 닿을 때): 지운다
      return { pts: flip(pts.filter((p, i) => i === 0 || p[1] !== pts[i - 1][1])), label: labels[k] }
    })
    // 레인 사각형(묶음 테두리)과, 이름 칸을 넣었으면 그 자리(글 왼쪽 끝 · 기준선 · 칸 가운데)
    const lanes = laneIds.map((name) => {
      const c = g.node(LANE + name)
      const [cx, cy, cw, ch] = lr ? [c.y, c.x, c.height, c.width] : [c.x, c.y, c.width, c.height]
      const ln = { name, x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch, title: null }
      if (titled) {
        const t = g.node(TITLE + name)
        ln.title = titleAt(lr ? t.y : t.x, lr ? t.x : t.y, t.box.w)
      }
      return ln
    })
    const { width, height } = g.graph()
    return lr ? { width: height, height: width, boxes, edges: out, lanes } : { width, height, boxes, edges: out, lanes }
  }
}

/** 레인 이름 자리: 칸 가운데(cx, cy)와 폭 w → 글 왼쪽 끝 · 기준선 */
const titleAt = (cx, cy, w) => ({ x: cx - w / 2 + 6, y: cy + 4.5, w, cx, cy })
const titleW = (name) => sans(name, TITLE_FS) + 12
/** 5판 깔끔 · 칠판의 화살표 글 알약: 글 자리보다 양옆 · 위아래로 더 차지하는 만큼 */
export const LAB_PAD = [3, 1]
/** 레인 귀퉁이 중 이름 칸(폭 titleW · 높이 18)이 상자(배지 자리 포함) · 화살표 · 화살표 글과 닿지 않는 첫 자리. 없으면 null */
export function corner(l, ln, edges, [px, py]) {
  const w = titleW(ln.name)
  const meets = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
  const labels = l.edges.map((e, k) => [e.label, edges[k].label]).filter(([at]) => at)
  const taken = [
    ...Object.values(l.boxes).map((b) => [b.x - b.w / 2, b.y - b.h / 2 - BADGE, b.x + b.w / 2, b.y + b.h / 2]),
    ...labels.map(([at, text]) => {
      const lw = labW(text)
      const x = at['text-anchor'] === 'start' ? at.x : at.x - lw / 2
      return [x - px, at.y - 12 - py, x + lw + px, at.y + 3 + py]
    }),
  ]
  const hits = (r) => taken.some((t) => meets(r, t)) || l.edges.some((e) => e.pts.slice(1).some((b, i) => through(e.pts[i], b, r)))
  const [x0, x1, y0, y1] = [ln.x + 4, ln.x + ln.w - 4 - w, ln.y + 3, ln.y + ln.h - 3 - TITLE_H]
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    const r = [x - 1, y - 1, x + w + 1, y + TITLE_H + 1]
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && !hits(r)) return titleAt(x + w / 2, y + TITLE_H / 2, w)
  }
  return null
}

/**
 * 선분 a-b 가 사각형 r([왼, 위, 오른, 아래]) 안을 지나는가(테두리에만 닿으면 아니다). 축마다 안에 있는 t 구간을 좁힌다.
 * 한 축으로 움직이지 않으면 그 축의 나눗셈이 ±Infinity(안 · 밖) 또는 NaN(테두리 위)이 되어 따로 가르지 않아도 된다.
 */
export function through([ax, ay], [bx, by], r) {
  let [t0, t1] = [0, 1]
  for (const [p, d, lo, hi] of [[ax, bx - ax, r[0], r[2]], [ay, by - ay, r[1], r[3]]]) {
    const [u, v] = [(lo - p) / d, (hi - p) / d]
    t0 = Math.max(t0, Math.min(u, v))
    t1 = Math.min(t1, Math.max(u, v))
  }
  return t0 < t1
}

/** 그림 칸(W × H)에 맞출 배율. 글자가 하한(상자 14px · 화살표 12px)보다 작아질 만큼이면 줄이지 않는다: 칸이 스크롤한다. */
export const MIN_SCALE = 0.875 // 상자 글 16px · 화살표 글 14px 기준
export const MAX_SCALE = 2
export const fitScale = (placed, W, H) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, W / placed.width, H / placed.height))

