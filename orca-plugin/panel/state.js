// 지금 그림의 고름 · 종류로 보기 · 흐름 재생 상태와, 그 상태에서 어느 상자 · 화살표를 밝히고 흐리게 할지.
// DOM 을 모른다. 시험: state.spec.ts, 변이 시험: Stryker.

/** sel: 펼친 상자(번호 아닌 상자 자리), lens: 남긴 종류, play: 재생 중이면 { i: 단계, auto: 저절로 넘기나 } */
export const INITIAL = { sel: null, lens: null, play: null }

/**
 * n 은 단계 수(= 상자 수).
 * - pick: 상자나 목록 줄을 누름. 펼친 것을 다시 누르면 접고, 다른 것이면 펼침만 옮긴다. 재생 중이면 재생을 멈추고 그 상자를 펼친다.
 * - esc: 펼침 · 재생을 닫는다. 닫을 것이 없으면 종류로 보기를 끈다. 빈 곳 누르기는 상태를 바꾸지 않는다(패널이 보내지 않는다).
 * - lens: 그 종류만 남긴다. 다시 누르면 끈다. 펼침 · 재생은 닫는다(흐림이 겹쳐 렌즈가 안 보이지 않게).
 * - play: 첫 단계부터 저절로 넘긴다. step: 한 단계씩(재생 중이 아니면 첫 단계에서 시작), 저절로 넘기기는 멈춘다.
 * - tick: 저절로 넘기는 중이면 다음 단계, 마지막 단계에 닿으면 멈춰 그 자리에 둔다.
 */
export function reduce(s, a, n) {
  switch (a.type) {
    case 'pick':
      return { ...s, play: null, sel: !s.play && s.sel === a.i ? null : a.i }
    case 'esc':
      return s.sel !== null || s.play ? { ...s, sel: null, play: null } : { ...s, lens: null }
    case 'lens':
      return { sel: null, play: null, lens: s.lens === a.kind ? null : a.kind }
    case 'play':
      return { sel: null, lens: null, play: { i: 0, auto: n > 1 } }
    case 'step': {
      const i = s.play ? Math.max(0, Math.min(n - 1, s.play.i + a.by)) : 0
      return { sel: null, lens: null, play: { i, auto: false } }
    }
    case 'tick':
      if (!s.play?.auto) return s
      return { ...s, play: { i: s.play.i + 1, auto: s.play.i + 2 < n } }
    default:
      return s
  }
}

/** 목록에서 펼쳐 둘 상자: 재생 중이면 그 단계의 상자. */
export const openOf = (s, order) => (s.play ? order[s.play.i] : s.sel)

/**
 * 상자마다 { dim, sel, now }, 화살표마다 { dim, now }.
 * 재생: 지난 단계만 밝게, 지금 상자는 now, 이미 지난 상자에서 지금 상자로 들어오는 화살표가 now(점이 흐르는 화살표).
 * 고름: 고른 상자와 화살표로 이어진 상자 · 그 화살표만 밝게. 종류로 보기: 그 종류 상자와 그 종류끼리 잇는 화살표만 밝게.
 * 셋이 겹치면 재생 → 고름 → 종류 순으로 하나만 따른다.
 */
export function emphasis(d, s, order, kindOf) {
  const at = new Map(d.nodes.map((nd, i) => [nd.id, i]))
  const ends = (d.edges ?? []).map((e) => [at.get(e.from), at.get(e.to)])
  const off = { sel: false, now: false }
  if (s.play) {
    const cur = order[s.play.i]
    const past = new Set(order.slice(0, s.play.i + 1))
    return {
      nodes: d.nodes.map((_, i) => ({ ...off, dim: !past.has(i), now: i === cur })),
      edges: ends.map(([a, b]) => ({ dim: !(past.has(a) && past.has(b)), now: b === cur && a !== cur && past.has(a) })),
    }
  }
  if (s.sel !== null) {
    const keep = new Set([s.sel])
    for (const [a, b] of ends) if (a === s.sel || b === s.sel) [a, b].forEach((x) => keep.add(x))
    return {
      nodes: d.nodes.map((_, i) => ({ ...off, dim: !keep.has(i), sel: i === s.sel })),
      edges: ends.map(([a, b]) => ({ dim: a !== s.sel && b !== s.sel, now: false })),
    }
  }
  const lit = (i) => s.lens === null || kindOf(i) === s.lens
  return {
    nodes: d.nodes.map((_, i) => ({ ...off, dim: !lit(i) })),
    edges: ends.map(([a, b]) => ({ dim: !(lit(a) && lit(b)), now: false })),
  }
}

/** 지금 단계 상자로 들어오는(점을 흘릴) 화살표 번호들. */
export const flowing = (em) => em.edges.flatMap((e, k) => (e.now ? [k] : []))
