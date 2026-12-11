// 패널 화면: worker 가 보낸 PanelView 를 5판 시안(2026-12-08 board-v5-smooth) 모양으로 그린다.
import { along, drawDiagram, KIND_COLORS, PART_KINDS, STYLES } from './draw.js'
import { flowOrder, lanes, numbers } from './flow.js'
import { face, fitScale, SUB } from './layout.js'
import { emphasis, flowing, INITIAL, openOf, reduce } from './state.js'
import { T } from './texts.js'

const NS = 'http://www.w3.org/2000/svg'
const HEIGHT_KEY = 'mainHeight'
const STYLE_KEY = 'drawStyle'
const $ = (id) => document.getElementById(id)
// 그림 글은 에이전트가 쓴 것이라 innerHTML 에 넣지 않고 글자로만 붙인다
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag)
  for (const k in attrs) e.setAttribute(k, attrs[k])
  e.append(...kids.filter((k) => k != null && k !== false))
  return e
}
// 링크 · 썸네일 · 목록 줄을 키보드로도 누르게: Tab 으로 들르고 Enter · Space 가 클릭과 같다
const pressable = (e, fn) => {
  e.setAttribute('tabindex', '0')
  e.setAttribute('role', 'button')
  e.onclick = fn
  e.onkeydown = (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return
    ev.preventDefault()
    fn(ev)
  }
  return e
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

let view = null
let nowSig = ''
let picked = null // 썸네일 · 링크로 고른 그림 id. null 이면 "지금" 목록
let page = 0
let placed = null
let areaH = null // 사람이 손잡이로 정한 그림 칸 높이(px, 패널 저장소에 기억). null 이면 기본
let full = false
let style = 'clean' // 그리기 스타일(패널 저장소에 기억)
let st = INITIAL // 지금 그림의 고름 · 종류로 보기 · 재생(state.js)
let cur = null // 지금 그림: { d, order, kindOf, svg, items }

const KNOWN_KEY = 'knownTerms'
let knownTerms = new Set()
let savingTerms = Promise.resolve()
const nodeTip = $('node-tip')
let tipTimer
function hideTip() {
  clearTimeout(tipTimer)
  nodeTip.hidden = true
}
const tipTarget = (target) => target?.closest?.('.term-unfamiliar, g.node[data-full-sub]')
$('main').addEventListener('pointerover', (event) => {
  if (event.pointerType !== 'mouse') return
  const target = tipTarget(event.target)
  if (!target || target === tipTarget(event.relatedTarget)) return
  hideTip()
  tipTimer = setTimeout(() => {
    if (!target.isConnected || !target.matches(':hover')) return
    const node = target.closest('g.node')
    const anchor = node.getBoundingClientRect()
    const center = target.getBoundingClientRect()
    const margin = 6
    const isTerm = target.classList.contains('term-unfamiliar')
    nodeTip.textContent = isTerm ? target.dataset.termMeans : node.dataset.fullSub
    nodeTip.style.fontSize = Math.max(isTerm ? 15 : 14, SUB * node.getScreenCTM().a) + 'px'
    nodeTip.hidden = false
    const { width, height } = nodeTip.getBoundingClientRect()
    const x = (center.left + center.right - width) / 2
    const above = anchor.top - margin - height
    const below = anchor.bottom + margin
    const preferAbove = above >= margin || (below + height > innerHeight - margin && anchor.top > innerHeight - anchor.bottom)
    const y = preferAbove ? above : below
    nodeTip.style.left = Math.max(margin, Math.min(x, innerWidth - width - margin)) + 'px'
    nodeTip.style.top = Math.max(margin, Math.min(y, innerHeight - height - margin)) + 'px'
  }, 300)
})
$('main').addEventListener('pointerout', (event) => {
  const target = tipTarget(event.target)
  if (event.pointerType === 'mouse' && target && target !== tipTarget(event.relatedTarget)) hideTip()
})
$('main').addEventListener('click', hideTip, true)
addEventListener('scroll', hideTip, true)
addEventListener('resize', hideTip)
addEventListener('blur', hideTip)

const shownId = () => picked ?? view.now[page]
const keysOf = (id) => view.nodeKeys[id] ?? []
const cardOf = (id, i) => view.cards[keysOf(id)[i]]
const look = (d, isBig, onBox) => {
  const lk = {
    cardKind: (i) => cardOf(d.id, i)?.kind,
    guess: (i) => !!cardOf(d.id, i)?.guess,
    others: (i) => (keysOf(d.id)[i] ? view.usage[keysOf(d.id)[i]].n - 1 : 0),
    big: isBig,
    seed: isBig ? 3 : 7,
    style,
    onBox,
  }
  if (!isBig) return lk
  // 큰 그림: 흐름 번호, 이름 아래 한 줄 정체, 사는 곳별 레인
  return {
    ...lk,
    no: numbers(flowOrder(d)),
    termKnown: (term) => knownTerms.has(term),
    sub: (i) => cardOf(d.id, i)?.is ?? d.nodes[i].does,
    lane: lanes(d, lk.cardKind, (i) => cardOf(d.id, i)?.where ?? d.nodes[i].part?.where),
  }
}
const marks = (d) => [
  d.reask && el('span', { class: 'mark hard' }, T.hard),
  d.via === 'fallback' && el('span', { class: 'mark fb' }, T.fallback),
]

// ---- 부품 설명 줄(목록 펼침과 부품 탭이 함께 쓴다) ----
const row = (t, v) => (v ? [el('dt', {}, t), el('dd', {}, v)] : [])
function partRows(card, kind, use) {
  if (!card) return []
  return [
    ...row(T.who, card.who || T.WHO[kind]),
    ...row(T.io, card.io && el('span', { class: 'io' }, card.io[0], el('b', {}, T.ioArrow), card.io[1])),
    ...row(T.me, card.me),
    ...row(T.when, card.when),
    ...row(T.where, card.where && el('span', { class: 'crumb' }, ...card.where.flatMap((w, n) => (n ? [el('b', {}, T.whereSep), el('span', {}, w)] : [el('span', {}, w)])))),
    ...row(T.siblings, (use?.sib ?? []).join(T.listSep)),
  ]
}
/** 근거 줄과 다른 그림 링크. 그림 안에서 열면 "다른 그림", 부품 탭에서 열면(fromId 없음) 그 부품이 "나온 그림". 최근 몇 개만 오고 나머지는 수로 */
function foot(card, use, fromId) {
  const others = use ? use.refs.filter((r) => r.id !== fromId) : []
  const rest = use ? use.n - (fromId ? 1 : 0) - others.length : 0
  const links = others.flatMap((r, n) => {
    const a = pressable(el('a', {}, r.title), (e) => {
      e.stopPropagation()
      openDiagram(r.id)
    })
    return n ? [T.listSep, a] : [a]
  })
  if (rest > 0) links.push(T.andMore(rest))
  return el('div', { class: 'foot' },
    card.guess ? el('span', { class: 'guess' }, T.guess) : card.src ? T.src + card.src : T.noSrc,
    links.length ? el('div', { class: 'also' }, fromId ? T.otherDiagramsLink : T.appearsIn, ...links) : null,
  )
}
// 부품 탭의 설명 칸
function explain(pop, key) {
  const card = view.cards[key]
  const c = KIND_COLORS[card.kind] ?? KIND_COLORS.결과
  pop.style.setProperty('--kc', c)
  pop.replaceChildren(
    el('h4', {}, card.label, el('span', { class: 'k', style: `background:${c}` }, card.kind)),
    el('p', { class: 'is' }, card.is),
    el('div', { class: 'xp' }, el('dl', {}, ...partRows(card, card.kind, view.usage[key])), foot(card, view.usage[key], null)),
  )
}

// ---- 지금 그림: 부품 목록 ----
function items(d, lk) {
  const at = new Map(d.nodes.map((n, i) => [n.id, i]))
  const ins = (i) => (d.edges ?? []).filter((e) => at.get(e.to) === i && at.get(e.from) !== i).map((e) => [at.get(e.from), e.label])
  const outs = (i) => (d.edges ?? []).filter((e) => at.get(e.from) === i && at.get(e.to) !== i).map((e) => [at.get(e.to), e.label])
  // 받는 곳 · 넘기는 곳: 누르면 그 상자를 펼친다
  const links = (js) => (js.length
    ? js.flatMap(([j, lab], n) => [
      n ? T.listSep : null,
      pressable(el('a', {}, d.nodes[j].label), (e) => {
        e.stopPropagation()
        dispatch({ type: 'pick', i: j })
      }),
      lab ? T.edgeNote(lab) : null,
    ])
    : [T.none])
  return d.nodes.map((n, i) => {
    const f = face(d, i, lk)
    const c = KIND_COLORS[f.kind] ?? KIND_COLORS.결과
    const key = keysOf(d.id)[i]
    const card = key ? view.cards[key] : null
    const use = key ? view.usage[key] : null
    const one = card?.is ?? n.does
    const r = pressable(el('div', { class: 'row', 'aria-expanded': 'false' },
      el('span', { class: 'n', style: `background:${c}` }, String(lk.no[i])),
      el('div', {},
        el('b', {}, n.label),
        f.part ? el('span', { class: 'kk', style: `background:${c}` }, f.badge) : null,
        f.others ? el('span', { class: 'oth' }, `${T.otherDiagrams} ${f.others}`) : null,
        one ? el('div', { class: 'one' }, one) : null),
    ), () => dispatch({ type: 'pick', i }))
    const xp = el('div', { class: 'xp' }, el('div', {},
      el('dl', {},
        ...row(T.thisStep, !card && n.does),
        ...row(T.from, el('span', {}, ...links(ins(i)))),
        ...row(T.to, el('span', {}, ...links(outs(i)))),
        ...partRows(card, f.kind, use),
      ),
      card ? foot(card, use, d.id) : null,
    ))
    const it = el('div', { class: 'item', style: `--kc:${c}` }, r, xp)
    it.row = r
    it.onmouseenter = () => hover(i, true)
    it.onmouseleave = () => hover(i, false)
    return it
  })
}
// 올리면 상자와 목록 줄이 같이 테두리만 굵어진다(배치는 그대로)
function hover(i, on) {
  if (!cur) return
  cur.items[i]?.classList.toggle('hover', on)
  cur.svg.querySelector(`g.node[data-i="${i}"]`)?.classList.toggle('hover', on)
}

// ---- 지금 그림: 상태 → 화면 ----
let playTimer = 0
let shownOpen = null
let capKey = ''
let capGen = 0
let stepKey = ''
function dispatch(a) {
  if (!cur) return
  st = reduce(st, a, cur.order.length)
  paint()
}
function paint() {
  if (!cur) return
  const em = emphasis(cur.d, st, cur.order, cur.kindOf)
  cur.svg.querySelectorAll('g.node').forEach((g) => {
    const e = em.nodes[Number(g.dataset.i)]
    g.classList.toggle('dim', e.dim)
    g.classList.toggle('sel', e.sel)
    g.classList.toggle('now', e.now)
  })
  cur.svg.querySelectorAll('[data-k]').forEach((x) => {
    const e = em.edges[Number(x.dataset.k)]
    x.classList.toggle('dim', e.dim)
    x.classList.toggle('now', e.now)
  })
  const open = openOf(st, cur.order)
  $('list').classList.toggle('opened', open !== null)
  cur.items.forEach((it, i) => {
    it.classList.toggle('open', i === open)
    it.row.setAttribute('aria-expanded', String(i === open))
  })
  if (open !== shownOpen) {
    shownOpen = open
    if (open !== null) scrollRow(open)
  }
  $('lens').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === st.lens))
  caption()
  // 단계가 바뀔 때만 점을 흘린다(창 폭이 바뀌어 다시 그릴 때는 흘리지 않는다)
  const sk = st.play ? `${cur.d.id}:${st.play.i}` : ''
  if (sk !== stepKey) {
    stepKey = sk
    if (sk) flow(flowing(em))
  }
  clearTimeout(playTimer)
  if (st.play?.auto) playTimer = setTimeout(() => dispatch({ type: 'tick' }), 1600)
}
/** 펼침이 끝난 뒤(0.34초) 그 줄이 목록 칸 안에 보이게 부드럽게 스크롤한다. 목록이 스크롤하지 않는 좁은 패널에서는 두지 않는다. */
function scrollRow(i) {
  const it = cur.items[i]
  setTimeout(() => {
    const list = $('list')
    if (!it.isConnected || list.scrollHeight <= list.clientHeight) return
    const [a, b] = [it.getBoundingClientRect(), list.getBoundingClientRect()]
    const by = a.top < b.top || a.height > b.height ? a.top - b.top - 4 : a.bottom > b.bottom ? a.bottom - b.bottom + 4 : 0
    if (by) list.scrollBy({ top: by, behavior: reduced() ? 'auto' : 'smooth' })
  }, reduced() ? 0 : 340)
}
/** 아래 설명 줄: 재생 중이면 "이름 — 이 단계 설명", 아니면 쓰는 법. 바뀔 때 살짝 사라졌다 나타난다. */
function caption() {
  const i = st.play ? cur.order[st.play.i] : null
  const key = i === null ? 'hint' : `${cur.d.id}:${i}`
  if (key === capKey) return
  capKey = key
  const fill = () => {
    if (i === null) return $('cap').replaceChildren(T.capHint)
    const n = cur.d.nodes[i]
    const say = cardOf(cur.d.id, i)?.is ?? n.does
    $('cap').replaceChildren(el('b', {}, `${cur.order.indexOf(i) + 1}. ${n.label}`), say ? T.capSep + say : '')
  }
  const cap = $('cap')
  cap.classList.toggle('step', i !== null)
  if (reduced()) return fill()
  const g = ++capGen
  cap.classList.add('fade')
  setTimeout(() => {
    if (g !== capGen) return
    fill()
    cap.classList.remove('fade')
  }, 180)
}
/** 지금 단계로 들어오는 화살표 위로 점을 흘린다(0.7초). 움직임을 줄이라는 설정이면 흘리지 않는다. */
function flow(ks) {
  cur.svg.querySelectorAll('.dot').forEach((x) => x.remove())
  if (reduced()) return
  const svg = cur.svg
  for (const k of ks) {
    const pts = placed.edges[k].pts
    const dot = document.createElementNS(NS, 'circle')
    dot.setAttribute('class', 'dot')
    dot.setAttribute('r', '5')
    svg.append(dot)
    const t0 = performance.now()
    const go = (t) => {
      const p = along(pts, (t - t0) / 700)
      dot.setAttribute('cx', p[0])
      dot.setAttribute('cy', p[1])
      if (t - t0 < 700 && dot.isConnected) requestAnimationFrame(go)
      else dot.remove()
    }
    go(t0)
  }
}

// 그림 칸 높이: 기본은 패널 높이의 75%(사용자 요청), 손잡이로는 90% 까지. 모아 보기는 패널 전체 스크롤로 본다.
// 좁은 패널(목록이 그림 아래)에서는 목록 칸(listH)과 아래 설명 · 재생 단추까지 한 화면에 들어오게 그림 칸을 줄인다
const wide = () => matchMedia('(min-width:760px)').matches
const listH = () => Math.max(240, Math.min(420, Math.round(innerHeight * 0.35)))
const defaultH = () => {
  if (wide()) return Math.round(innerHeight * 0.75)
  const top = $('stage').getBoundingClientRect().top + scrollY
  const below = $('cap').offsetHeight + $('cap').nextElementSibling.offsetHeight + 36 // 손잡이 12 · 칸 사이 12 · 여백
  return Math.max(200, innerHeight - top - listH() - below - 12)
}
const maxH = () => Math.round(innerHeight * 0.9)
let nowDraw = null // 지금 그림을 칸 폭 W 에 맞춰 다시 그린다(폭이 모자라면 배치를 좁게 고른다)
let drawnW = -1
/** 그림을 칸의 폭과 높이 둘 다에 맞춘다. drawDiagram 이 실제로 쓴 크기(배지 자리 포함)로 잰다. */
function fit() {
  hideTip()
  const m = $('main')
  const H = full ? innerHeight - 24 : Math.min(areaH ?? defaultH(), maxH())
  $('grip').setAttribute('aria-valuenow', String(H))
  // 넓을 때 오른쪽 목록 칸은 그림 칸(+ 손잡이)과 같은 높이에서 스크롤한다
  $('stage').style.setProperty('--h', `${H + 12}px`)
  $('stage').style.setProperty('--lh', `${listH()}px`)
  if (!nowDraw) return
  const W = full ? innerWidth - 24 : m.parentElement.clientWidth
  if (W !== drawnW) {
    drawnW = W
    placed = nowDraw(W)
  }
  const s = fitScale(placed, W, H)
  const [w, h] = [placed.width * s, placed.height * s]
  const svg = m.querySelector('svg')
  svg.style.width = `${w}px`
  svg.style.height = `${h}px`
  // 칸은 늘 H: 그림 높이로 자르면 폭에 맞춰 준 그림에서 손잡이가 움직이지 않는다(사용자 지적). 그림은 위에 붙인다
  m.style.height = `${H}px`
  // 패널 폭 · 높이가 바뀌면 목록 칸도 바뀐다: 펼친 줄이 칸 밖으로 나갔으면 다시 보이게(보이면 그대로)
  if (shownOpen !== null && cur) scrollRow(shownOpen)
}
addEventListener('resize', fit)
// 목록 칸이 아래로 내려가거나 옆으로 오면(패널 폭이 760px 를 넘나들면) 그림 칸 폭이 바뀐다
new ResizeObserver(fit).observe($('main').parentElement)
const setH = (h) => {
  areaH = Math.max(120, Math.min(maxH(), Math.round(h)))
  fit()
}
const saveH = () => orca.storage.set(HEIGHT_KEY, areaH).catch(() => {})
// 손잡이: 끌거나, 들른 뒤 위 · 아래 화살표(Shift 는 크게)
$('grip').onpointerdown = (e) => {
  const grip = $('grip')
  grip.setPointerCapture(e.pointerId)
  const [y0, h0] = [e.clientY, $('main').clientHeight]
  grip.onpointermove = (ev) => setH(h0 + ev.clientY - y0)
  grip.onpointerup = grip.onpointercancel = () => {
    grip.onpointermove = grip.onpointerup = grip.onpointercancel = null
    saveH()
  }
}
$('grip').onkeydown = (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  if (!step) return
  e.preventDefault()
  setH($('main').clientHeight + step * (e.shiftKey ? 80 : 20))
  saveH()
}
// 두 번 누르기(또는 그림 칸에서 Enter)로 패널 전체를 그림으로, 다시 하면(또는 Esc) 돌아온다
const toggleFull = () => {
  full = !full
  $('main').classList.toggle('full', full)
  fit()
  $('main').focus()
}
$('main').ondblclick = toggleFull
$('main').onkeydown = (e) => {
  if (e.target === $('main') && e.key === 'Enter') toggleFull()
}
// Esc: 전체 화면이면 돌아오고, 아니면 펼친 줄 · 재생을 닫는다(빈 곳을 눌러도 닫히지 않는다)
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return
  if (full) toggleFull()
  else dispatch({ type: 'esc' })
})
$('go').onclick = () => dispatch({ type: 'play' })
$('stepPrev').onclick = () => dispatch({ type: 'step', by: -1 })
$('stepNext').onclick = () => dispatch({ type: 'step', by: 1 })

// ---- 그리기 스타일: 깔끔 · 손그림 · 칠판, 고른 값은 저장해 다음에도 그대로 ----
function setStyle(s, save = true) {
  style = s
  document.querySelectorAll('#style button').forEach((b) => b.classList.toggle('on', b.dataset.s === s))
  if (save) orca.storage.set(STYLE_KEY, s).catch(() => {})
  if (!view) return
  drawnW = -1
  fit()
  showGroups()
}
document.querySelectorAll('#style button').forEach((b) => {
  b.textContent = T.styles[b.dataset.s]
  b.onclick = () => setStyle(b.dataset.s)
})

function showMeta() {
  const d = view.diagrams[shownId()]
  // 세션 이름 대신 Orca 사이드바에 보이는 이름(worker 가 못 찾으면 세션 이름 그대로)
  const label = view.sessions.find((s) => s.name === d?.session)?.label ?? d?.session
  if (d) $('nowMeta').textContent = label + T.metaSep + T.ago(Date.now() - Date.parse(d.createdAt))
}

function showNow() {
  hideTip()
  const d = view.diagrams[shownId()]
  // 같은 그림을 다시 그릴 때(다른 세션에 새 그림이 와서 보드를 다시 받음)는 펼침 · 재생을 그대로 둔다
  if (cur?.d.id !== d?.id) {
    st = INITIAL
    shownOpen = null
    stepKey = ''
  }
  clearTimeout(playTimer)
  placed = null
  nowDraw = null
  cur = null
  $('nowPill').hidden = !d || !view.now.includes(d.id)
  $('pager').hidden = !(d && picked === null && view.now.length > 1)
  $('pageNo').textContent = T.page(page + 1, view.now.length)
  $('lens').replaceChildren()
  $('items').replaceChildren()
  $('stage').hidden = $('cap').hidden = !d
  document.querySelector('.tools').hidden = !d
  if (!d) {
    $('nowMeta').textContent = ''
    $('nowTitle').replaceChildren(el('p', { class: 'empty' }, T.empty))
    return
  }
  showMeta()
  $('nowTitle').replaceChildren(d.title, ...marks(d).filter(Boolean))
  const svg = document.createElementNS(NS, 'svg')
  $('main').replaceChildren(svg)
  const lk = look(d, true, (i, what) => (what === 'click' ? dispatch({ type: 'pick', i }) : hover(i, what === 'enter')))
  const kindOf = (i) => lk.cardKind(i) ?? d.nodes[i].kind
  const order = flowOrder(d)
  cur = { d, order, kindOf, svg, items: [] }
  // 목록은 흐름 순서대로
  const list = items(d, lk)
  cur.items = list
  $('items').replaceChildren(...order.map((i) => list[i]))
  nowDraw = (W) => {
    const p = drawDiagram(svg, d, { ...lk, style, room: W })
    // 다시 그리면 class 가 없어진다: 지금 상태를 다시 입힌다
    queueMicrotask(paint)
    return p
  }
  drawnW = -1
  fit()
  // 글자 하한 때문에 가로로 넘치면 가운데부터 보인다(맨 위 상자는 대개 가운데)
  $('main').scrollLeft = ($('main').scrollWidth - $('main').clientWidth) / 2
  // 종류로 보기: 이 그림에 나온 부품 종류와 수
  const count = new Map()
  d.nodes.forEach((_, i) => PART_KINDS.includes(kindOf(i)) && count.set(kindOf(i), (count.get(kindOf(i)) ?? 0) + 1))
  $('lens').replaceChildren(T.lens, ...PART_KINDS.filter((k) => count.has(k)).map((k) => {
    const b = el('button', { 'data-k': k }, el('i', { style: `background:${KIND_COLORS[k]}` }), `${k} ${count.get(k)}`)
    b.onclick = () => dispatch({ type: 'lens', kind: k })
    return b
  }))
  capKey = ''
  paint()
  document.querySelectorAll('.card').forEach((c) => c.classList.toggle('on', c.dataset.id === d.id))
}
// 링크로 고른 그림이 아직 안 왔으면 받아서 연다
function openDiagram(id) {
  const show = () => {
    tab('g')
    pick(id)
    scrollTo({ top: 0 })
  }
  if (view.diagrams[id]) return show()
  const g = gen
  orca.plugin.request('board.page', { group: 'd:' + id, offset: 0 }).then((p) => {
    if (g !== gen || !p.diagrams[id]) return
    merge(p)
    show()
  }, () => {})
}
function pick(id) {
  picked = view.now.includes(id) ? null : id
  if (picked === null) page = view.now.indexOf(id)
  showNow()
}
const turn = (step) => (e) => {
  e.stopPropagation()
  page = (page + step + view.now.length) % view.now.length
  showNow()
}
$('prev').onclick = turn(-1)
$('next').onclick = turn(1)

// ---- 모아 보기 ----
const opened = new Map() // 묶음 id -> 펼쳤나. 그림이 와서 다시 그려도 사람이 펼친 · 접은 그대로 둔다
/** 안(fill)은 처음 펼칠 때만 만든다: 접힌 묶음의 썸네일까지 그림마다 다 그리지 않게. */
function group(id, head, fill, open, cls = '') {
  const det = el('details', { class: cls }, el('summary', {}, ...head))
  let filled = false
  const show = () => {
    if (!det.open || filled) return
    filled = true
    det.append(...fill())
  }
  det.open = opened.get(id) ?? open
  show()
  det.addEventListener('toggle', () => {
    opened.set(id, det.open)
    show()
  })
  return det
}
// fresh: 메인이 아닌 작업공간에 새 그림이 왔다는 표시(메인을 그곳으로 옮기면 지워진다)
const head = (title, count, fresh = false) => [el('span', {}, title, fresh && el('span', { class: 'mark new' }, T.fresh)), el('span', { class: 'cnt' }, String(count))]
let gen = 0 // 다시 그릴 때마다 늘린다: 늦게 온 쪽은 버린다
const merge = (p) => ['diagrams', 'cards', 'nodeKeys', 'usage'].forEach((k) => Object.assign(view[k], p[k]))
/** 묶음 안을 쪽으로 받는다. first 는 board.get 에 실려 온 첫 쪽({ items | keys, next }); 비어 있으면 펼칠 때 받는다. */
function pages(gid, first, draw) {
  return () => {
    const body = el('div')
    const more = el('button', { class: 'more' }, T.more)
    let next = first.next
    let busy = false
    const g = gen
    const done = () => {
      busy = false
      more.disabled = false
      more.hidden = next === null
    }
    const load = () => {
      if (next === null || busy) return
      busy = true
      more.disabled = true
      orca.plugin.request('board.page', { group: gid, offset: next }).then(
        (p) => {
          if (g !== gen) return
          merge(p)
          body.append(draw(p))
          next = p.next
          done()
        },
        () => g === gen && done(),
      )
    }
    more.onclick = (e) => {
      e.stopPropagation()
      load()
    }
    const has = (first.items ?? first.keys ?? []).length > 0
    if (has) body.append(draw(first))
    done()
    if (!has) load()
    return [body, more]
  }
}
function thumbs({ items: refs }) {
  return el('div', { class: 'grid' }, ...refs.map((r) => {
    const d = view.diagrams[r.id]
    const svg = document.createElementNS(NS, 'svg')
    drawDiagram(svg, d, look(d, false))
    const m = marks(d).filter(Boolean)
    const c = el('div', { class: 'card', 'data-id': d.id }, el('b', {}, d.title), m.length ? el('div', {}, ...m) : null, el('div', { class: 'thumb' }, svg))
    c.classList.toggle('on', d.id === shownId())
    return pressable(c, (e) => {
      e.stopPropagation()
      pick(d.id)
    })
  }))
}
function showGroups() {
  const live = view.sessions.filter((s) => !s.stale)
  const stale = view.sessions.filter((s) => s.stale)
  const session = (s, open) => group('s:' + s.name, head(s.label, s.n, s.fresh), pages('s:' + s.name, s, thumbs), open)
  $('groups').replaceChildren(
    view.hard.n ? group('hard', head(T.hard, view.hard.n), pages('hard', view.hard, thumbs), true) : '',
    ...live.map((s, n) => session(s, n === 0)),
    // 7일 넘게 그림이 없는 세션은 "지난 세션" 아래로 접는다. 그림은 지우지 않고, 펼칠 때 받는다
    stale.length
      ? group('past', head(T.pastSessions, stale.reduce((a, s) => a + s.n, 0)), () => stale.map((s) => session(s, false)), false, 'past')
      : '',
  )
}
function showParts() {
  $('parts').replaceChildren(...view.parts.map((p, n) => {
    const sw = el('i', { class: 'sw', style: `background:${KIND_COLORS[p.kind]}` })
    return group('p:' + p.kind, [sw, el('span', { style: 'flex:1' }, p.kind), el('span', { class: 'cnt' }, String(p.n))], pages('p:' + p.kind, { keys: [], next: 0 }, (pg) =>
      pg.keys.flatMap((key) => {
        const card = view.cards[key]
        const pc = el('div', { class: 'pop', hidden: '' })
        const r = pressable(el('div', { class: 'prow' }, el('b', {}, card.label), el('span', {}, card.is)), (e) => {
          e.stopPropagation()
          const open = !pc.hidden
          $('parts').querySelectorAll('.pop').forEach((x) => (x.hidden = true))
          if (!open) {
            explain(pc, key)
            pc.hidden = false
          }
        })
        return [r, pc]
      })), n === 0)
  }))
}
function termRows({ terms }) {
  if (!terms.length) return el('p', { class: 'term-empty' }, T.emptyTerms)
  return el('div', {}, ...terms.map(({ term, means, source }) => {
    const mark = el('button', {
      class: 'term-known', 'data-known-term': term,
      'aria-pressed': String(knownTerms.has(term)), 'aria-label': T.knownTerm(term),
    }, T.known)
    mark.onclick = () => {
      mark.disabled = true
      mark.title = ''
      savingTerms = savingTerms.then(async () => {
        const next = new Set(knownTerms)
        if (next.has(term)) next.delete(term)
        else next.add(term)
        await orca.storage.set(KNOWN_KEY, [...next])
        knownTerms = next
        for (const button of $('terms').querySelectorAll('.term-known')) {
          if (button.dataset.knownTerm === term) button.setAttribute('aria-pressed', String(next.has(term)))
        }
        hideTip()
        for (const word of $('main').querySelectorAll('[data-term]')) {
          if (word.dataset.term === term) word.classList.toggle('term-unfamiliar', !next.has(term))
        }
      }).catch(() => {
        mark.title = T.termSaveFailed
      }).finally(() => {
        mark.disabled = false
      })
    }
    const link = pressable(el('a', {}, source.title), () => openDiagram(source.id))
    return el('div', { class: 'term-entry' }, el('b', {}, term), mark, el('p', {}, means),
      el('div', { class: 'also' }, T.appearsIn, link))
  }))
}

let activeTab = 'g'
function showTerms() {
  $('terms').replaceChildren(...pages('terms', { next: 0 }, termRows)())
}
function tab(t) {
  const openTerms = t === 't' && activeTab !== t
  activeTab = t
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t))
  $('groups').hidden = t !== 'g'
  $('parts').hidden = t !== 'p'
  $('terms').hidden = t !== 't'
  if (openTerms && view) showTerms()
}
document.querySelectorAll('.tabs button').forEach((b) => {
  b.textContent = { g: T.diagramsTab, p: T.partsTab, t: T.termsTab }[b.dataset.t]
  b.onclick = () => tab(b.dataset.t)
})

// ---- 받기 ----
function render(v) {
  gen++
  // 링크로 받아 둔 그림을 보고 있으면 새 화면 자료에도 넣어 둔다(틀린 파일 알림처럼 새 그림 없이 다시 받을 때)
  if (picked && view?.diagrams[picked] && !v.diagrams[picked]) {
    v.diagrams[picked] = view.diagrams[picked]
    v.nodeKeys[picked] = view.nodeKeys[picked]
    for (const k of v.nodeKeys[picked]) if (k && !v.cards[k]) [v.cards[k], v.usage[k]] = [view.cards[k], view.usage[k]]
  }
  view = v
  // 메인 작업공간에 새 그림이 오거나 포커스가 바뀌면 고른 그림을 버리고 다시 "지금" 으로 (설계 7-2)
  const sig = [v.focus, ...v.now].join('|')
  if (sig !== nowSig) {
    nowSig = sig
    picked = null
    page = 0
  }
  if (picked && !v.diagrams[picked]) picked = null
  $('counts').textContent = T.counts(v.total, v.sessions.length)
  $('rej').hidden = !v.rejected.length
  $('rej').textContent = T.rejected(v.rejected.length)
  $('rej').title = v.rejected.map((r) => [r.name, ...r.errors].join('\n')).join('\n\n')
  showGroups()
  showParts()
  if (activeTab === 't') showTerms()
  showNow()
}

$('title').textContent = T.title
$('nowPill').textContent = T.now
$('listHead').textContent = T.listHead
$('list').setAttribute('aria-label', T.list)
$('style').setAttribute('aria-label', T.styleLabel)
$('go').textContent = T.play
$('stepPrev').textContent = T.stepPrev
$('stepNext').textContent = T.stepNext
$('stepPrev').setAttribute('aria-label', T.stepPrevLabel)
$('stepNext').setAttribute('aria-label', T.stepNextLabel)
$('grip').setAttribute('aria-label', T.resize)
$('grip').setAttribute('aria-valuemin', '120')
$('main').setAttribute('aria-label', T.stage)
orca.storage.get(HEIGHT_KEY).then((h) => {
  if (typeof h === 'number' && h > 0) setH(h)
}, () => {})
$('collect').textContent = T.collect
$('prev').textContent = T.prev
$('next').textContent = T.next
$('prev').setAttribute('aria-label', T.prevLabel)
$('next').setAttribute('aria-label', T.nextLabel)
setInterval(() => view && showMeta(), 60000)
// 한글 글꼴 조각을 미리 불러 둔다(첫 그림이 시스템 글꼴로 번쩍이지 않게). 저장된 스타일도 먼저 읽는다
const fontsReady = document.fonts.load('700 16px Gaegu', '가나다라 MR').catch(() => {})
const termsReady = orca.storage.get(KNOWN_KEY).then((terms) => {
  if (Array.isArray(terms)) knownTerms = new Set(terms.filter((term) => typeof term === 'string'))
}, () => {})
const styleReady = orca.storage.get(STYLE_KEY).then((s) => setStyle(STYLES.includes(s) ? s : style, false), () => setStyle(style, false))
// board.changed 는 신호만 온다(알림은 256 KiB 한도라 그림을 싣지 않는다): 올 때마다 board.get 으로 다시 받는다.
// 요청이 겹치면 마지막 것만 그린다. 실패하면 2초 뒤 다시 묻고, 성공하면 멈춘다.
let asked = 0
let retry = 0
const ask = () => {
  clearTimeout(retry)
  const n = ++asked
  orca.plugin.request('board.get').then(
    (v) => Promise.all([fontsReady, styleReady, termsReady]).then(() => n === asked && render(v)),
    () => {
      if (n === asked) retry = setTimeout(ask, 2000)
    },
  )
}
orca.plugin.on('board.changed', ask)
ask()

// 토큰 하루 합계 · 절약 모드: 판별은 그림 없이도 늘므로 30초마다, 새 그림이 올 때도 다시 묻는다. 실패하면 숨긴다
const showUsage = () =>
  orca.plugin.request('usage.get').then(
    (u) => {
      $('usage').hidden = false
      $('usage').textContent = T.usage(u)
      $('usage').title = T.usageTip(u)
      $('saver').hidden = u.saver !== true
      $('saver').textContent = T.saver
      $('saver').title = $('usage').title
    },
    () => {
      $('usage').hidden = true
      $('saver').hidden = true
    },
  )
orca.plugin.on('board.changed', showUsage)
setInterval(showUsage, 30000)
showUsage()
