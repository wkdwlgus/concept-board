import { describe, expect, it } from 'vitest'
import { MOCKUP } from './fixtures'
import { flowOrder } from './flow.js'
import { emphasis, flowing, INITIAL, openOf, reduce } from './state.js'

const N = MOCKUP.nodes.length
const run = (acts: any[], s: any = INITIAL) => acts.reduce((st, a) => reduce(st, a, N), s)
const at = (id: string) => MOCKUP.nodes.findIndex((n) => n.id === id)

describe('reduce: what a press does', () => {
  it('starts with nothing open, no lens, no play', () => expect(INITIAL).toEqual({ sel: null, lens: null, play: null }))

  it('pressing a box opens its row; pressing it again closes it; pressing another moves the open row', () => {
    expect(run([{ type: 'pick', i: 2 }])).toEqual({ sel: 2, lens: null, play: null })
    expect(run([{ type: 'pick', i: 2 }, { type: 'pick', i: 2 }])).toEqual(INITIAL)
    expect(run([{ type: 'pick', i: 2 }, { type: 'pick', i: 5 }]).sel).toBe(5)
    // 0 번 상자도 상자다(0 을 "없음" 으로 보지 않는다)
    expect(run([{ type: 'pick', i: 0 }, { type: 'pick', i: 0 }]).sel).toBeNull()
  })

  it('a lens stays while a box is open; Esc closes the open row first, then the lens', () => {
    const s = run([{ type: 'lens', kind: '모드' }, { type: 'pick', i: 1 }])
    expect(s).toEqual({ sel: 1, lens: '모드', play: null })
    const e1 = reduce(s, { type: 'esc' }, N)
    expect(e1).toEqual({ sel: null, lens: '모드', play: null })
    expect(reduce(e1, { type: 'esc' }, N)).toEqual(INITIAL)
    expect(run([{ type: 'pick', i: 0 }, { type: 'esc' }])).toEqual(INITIAL)
  })

  it('pressing a lens closes the open row and stops play; pressing it again turns it off', () => {
    expect(run([{ type: 'pick', i: 3 }, { type: 'lens', kind: '모드' }])).toEqual({ sel: null, lens: '모드', play: null })
    expect(run([{ type: 'play' }, { type: 'lens', kind: '파일' }])).toEqual({ sel: null, lens: '파일', play: null })
    expect(run([{ type: 'lens', kind: '모드' }, { type: 'lens', kind: '모드' }]).lens).toBeNull()
    expect(run([{ type: 'lens', kind: '모드' }, { type: 'lens', kind: '파일' }]).lens).toBe('파일')
  })

  it('play starts at the first step and moves on by itself; the last step stops there', () => {
    const p = run([{ type: 'pick', i: 3 }, { type: 'lens', kind: '모드' }, { type: 'play' }])
    expect(p).toEqual({ sel: null, lens: null, play: { i: 0, auto: true } })
    expect(reduce(p, { type: 'tick' }, N).play).toEqual({ i: 1, auto: true })
    const near = { ...p, play: { i: N - 3, auto: true } }
    expect(reduce(near, { type: 'tick' }, N).play).toEqual({ i: N - 2, auto: true })
    const last = reduce({ ...p, play: { i: N - 2, auto: true } }, { type: 'tick' }, N)
    expect(last.play).toEqual({ i: N - 1, auto: false })
    // 멈춘 뒤 · 재생 중이 아닐 때 · 한 단계씩 넘길 때의 tick 은 아무것도 바꾸지 않는다
    expect(reduce(last, { type: 'tick' }, N)).toBe(last)
    expect(reduce(INITIAL, { type: 'tick' }, N)).toBe(INITIAL)
    const manual = run([{ type: 'step', by: 1 }])
    expect(reduce(manual, { type: 'tick' }, N)).toBe(manual)
    // 상자 하나짜리 그림은 첫 단계가 마지막 단계
    expect(reduce(INITIAL, { type: 'play' }, 1).play).toEqual({ i: 0, auto: false })
    expect(reduce(INITIAL, { type: 'play' }, 2).play).toEqual({ i: 0, auto: true })
  })

  it('stepping goes one step at a time from the first, never past either end, and stops the automatic play', () => {
    expect(run([{ type: 'step', by: 1 }])).toEqual({ sel: null, lens: null, play: { i: 0, auto: false } })
    expect(run([{ type: 'step', by: -1 }]).play).toEqual({ i: 0, auto: false })
    expect(run([{ type: 'step', by: 1 }, { type: 'step', by: 1 }, { type: 'step', by: 1 }]).play).toEqual({ i: 2, auto: false })
    expect(run([{ type: 'step', by: 1 }, { type: 'step', by: -1 }]).play!.i).toBe(0)
    expect(run([{ type: 'play' }, { type: 'tick' }, { type: 'step', by: 1 }]).play).toEqual({ i: 2, auto: false })
    const end = { ...INITIAL, play: { i: N - 1, auto: false } }
    expect(reduce(end, { type: 'step', by: 1 }, N).play!.i).toBe(N - 1)
    expect(run([{ type: 'pick', i: 2 }, { type: 'lens', kind: '모드' }, { type: 'step', by: 1 }])).toMatchObject({ sel: null, lens: null })
  })

  it('pressing a box while playing stops play and opens that box, even the box of the current step', () => {
    expect(run([{ type: 'play' }, { type: 'pick', i: 0 }])).toEqual({ sel: 0, lens: null, play: null })
    expect(run([{ type: 'play' }, { type: 'pick', i: 4 }])).toEqual({ sel: 4, lens: null, play: null })
    expect(run([{ type: 'play' }, { type: 'esc' }])).toEqual(INITIAL)
  })

  it('an unknown action changes nothing', () => {
    const s = run([{ type: 'pick', i: 1 }])
    expect(reduce(s, { type: 'nope' }, N)).toBe(s)
  })
})

describe('openOf: the open row', () => {
  const order = flowOrder(MOCKUP)
  it('is the picked box, or the box of the current step while playing', () => {
    expect(openOf(INITIAL, order)).toBeNull()
    expect(openOf({ ...INITIAL, sel: 3 }, order)).toBe(3)
    expect(openOf({ ...INITIAL, play: { i: 4, auto: true } }, [7, 6, 5, 4, 3, 2, 1, 0])).toBe(3)
  })
})

describe('emphasis: what is bright and what is dim', () => {
  const order = flowOrder(MOCKUP)
  const kindOf = (i: number) => MOCKUP.nodes[i].kind
  const em = (s: any) => emphasis(MOCKUP, s, order, kindOf)
  const lit = (e: any) => e.nodes.flatMap((n: any, i: number) => (n.dim ? [] : [MOCKUP.nodes[i].id]))
  const litEdges = (e: any) => e.edges.flatMap((x: any, k: number) => (x.dim ? [] : [`${MOCKUP.edges[k].from}>${MOCKUP.edges[k].to}`]))

  it('every box gets all three marks, every arrow both (no missing key)', () => {
    expect(em(INITIAL).nodes[0]).toStrictEqual({ dim: false, sel: false, now: false })
    expect(em({ ...INITIAL, lens: '모드' }).nodes[0]).toStrictEqual({ dim: true, sel: false, now: false })
    expect(em({ ...INITIAL, sel: 0 }).nodes[0]).toStrictEqual({ dim: false, sel: true, now: false })
    expect(em({ ...INITIAL, sel: 0 }).nodes[7]).toStrictEqual({ dim: true, sel: false, now: false })
    expect(em({ ...INITIAL, play: { i: 0, auto: true } }).nodes[0]).toStrictEqual({ dim: false, sel: false, now: true })
    expect(em({ ...INITIAL, play: { i: 0, auto: true } }).nodes[7]).toStrictEqual({ dim: true, sel: false, now: false })
    expect(em({ ...INITIAL, sel: 0 }).edges[0]).toStrictEqual({ dim: false, now: false })
  })

  it('a picked box with no arrows stays bright', () => {
    const d = { nodes: [{ id: 'a' }, { id: 'b' }], edges: [] }
    expect(emphasis(d, { ...INITIAL, sel: 1 }, [0, 1], () => '단계').nodes.map((n: any) => n.dim)).toEqual([true, false])
  })

  it('nothing is dim with nothing chosen', () => {
    const e = em(INITIAL)
    expect(lit(e)).toHaveLength(N)
    expect(e.nodes.every((n: any) => !n.sel && !n.now)).toBe(true)
    expect(e.edges.every((x: any) => !x.dim && !x.now)).toBe(true)
  })

  it('real case: picking the agent in the mockup lights it, the boxes it is joined to and only those arrows', () => {
    const e = em({ ...INITIAL, sel: at('a') })
    expect(lit(e)).toEqual(['q', 'h', 'a', 't', 'f'])
    expect(e.nodes.map((n: any) => n.sel)).toEqual(MOCKUP.nodes.map((n) => n.id === 'a'))
    expect(litEdges(e)).toEqual(['q>a', 'h>a', 'a>t', 'a>f'])
    expect(e.edges.some((x: any) => x.now)).toBe(false)
    expect(e.nodes.some((n: any) => n.now)).toBe(false)
  })

  it('picking the first box: box 0 counts as a pick', () => {
    const e = em({ ...INITIAL, sel: 0 })
    expect(lit(e)).toEqual(['q', 'h', 'a'])
    expect(litEdges(e)).toEqual(['q>a', 'q>h'])
  })

  it('a lens lights its kind and the arrows between boxes of that kind', () => {
    const e = em({ ...INITIAL, lens: '모드' })
    expect(lit(e)).toEqual(['h', 't', 'f'])
    expect(litEdges(e)).toEqual([])
    const e2 = emphasis({ nodes: MOCKUP.nodes, edges: [...MOCKUP.edges, { from: 't', to: 'f' }] }, { ...INITIAL, lens: '모드' }, order, kindOf)
    expect(e2.edges.map((x: any) => x.dim)).toEqual([...MOCKUP.edges.map(() => true), false])
    expect(e.nodes.every((n: any) => !n.sel && !n.now)).toBe(true)
  })

  it('real case: step 4 of the mockup lights the steps so far, the current box, and the arrows into it from passed boxes', () => {
    // 흐름 순서 q h a t f x p b 의 넷째(i 3) = t. 들어오는 화살표 a > t
    const e = em({ ...INITIAL, play: { i: 3, auto: true } })
    expect(lit(e)).toEqual(['q', 'h', 'a', 't'])
    expect(e.nodes.map((n: any) => n.now)).toEqual(MOCKUP.nodes.map((n) => n.id === 't'))
    expect(litEdges(e)).toEqual(['q>a', 'q>h', 'h>a', 'a>t'])
    expect(flowing(e)).toEqual([3])
    expect(e.nodes.some((n: any) => n.sel)).toBe(false)
    // x 단계(i 5): t > x 와 f > x 둘 다 흐른다
    expect(flowing(em({ ...INITIAL, play: { i: 5, auto: false } }))).toEqual([5, 6])
    // 첫 단계는 들어오는 화살표가 없다
    expect(flowing(em({ ...INITIAL, play: { i: 0, auto: true } }))).toEqual([])
  })

  it('play wins over a pick and a lens; a pick wins over a lens', () => {
    expect(lit(em({ sel: at('b'), lens: '파일', play: { i: 0, auto: true } }))).toEqual(['q'])
    expect(lit(em({ sel: at('b'), lens: '파일', play: null }))).toEqual(['p', 'b'])
  })

  it('arrows from a box not yet passed, and an arrow back to the current box itself, do not flow', () => {
    const d = { nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], edges: [{ from: 'a', to: 'b' }, { from: 'c', to: 'b' }, { from: 'b', to: 'b' }, { from: 'b', to: 'c' }] }
    const e = emphasis(d, { ...INITIAL, play: { i: 1, auto: false } }, [0, 1, 2], () => '단계')
    expect(e.edges.map((x: any) => x.now)).toEqual([true, false, false, false])
    expect(e.edges.map((x: any) => x.dim)).toEqual([false, true, false, true])
    const none = emphasis({ nodes: d.nodes }, INITIAL, [0, 1, 2], () => '단계')
    expect(none.edges).toEqual([])
  })
})
