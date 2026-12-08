import { describe, expect, it } from 'vitest'
import { MOCKUP } from './fixtures'
import { flowOrder, LANE_OF_KIND, lanes, numbers } from './flow.js'

const node = (id: string, kind = '단계', part?: any) => ({ id, label: id, kind, ...(part ? { part } : {}) })
const edge = (from: string, to: string) => ({ from, to })
const ids = (d: any, order: number[]) => order.map((i) => d.nodes[i].id)

describe('flowOrder: numbers follow the arrows', () => {
  it('real case: the approved mockup numbers its boxes q h a t f x p b (the branch-only box f gets a number too)', () => {
    expect(ids(MOCKUP, flowOrder(MOCKUP))).toEqual(['q', 'h', 'a', 't', 'f', 'x', 'p', 'b'])
  })

  it('a box waits for every arrow coming in, then the box written first goes first', () => {
    // 그림에 c 가 먼저 적혀 있어도 b → c 가 지나야 c
    const d = { nodes: [node('c'), node('b'), node('a')], edges: [edge('a', 'b'), edge('b', 'c'), edge('a', 'c')] }
    expect(ids(d, flowOrder(d))).toEqual(['a', 'b', 'c'])
    // 들어오는 화살표가 없는 상자끼리는 적힌 순서
    const free = { nodes: [node('x'), node('y'), node('z')], edges: [] }
    expect(ids(free, flowOrder(free))).toEqual(['x', 'y', 'z'])
    expect(ids(free, flowOrder({ nodes: free.nodes }))).toEqual(['x', 'y', 'z'])
  })

  it('a loop is cut at the box with the fewest arrows still to come, then the box written first', () => {
    // d → b, a → b → c → a: d 다음엔 a · b · c 모두 하나씩 남는다 → 먼저 적힌 a
    const d = { nodes: [node('a'), node('b'), node('c'), node('d')], edges: [edge('d', 'b'), edge('a', 'b'), edge('b', 'c'), edge('c', 'a')] }
    expect(ids(d, flowOrder(d))).toEqual(['d', 'a', 'b', 'c'])
    // 남은 수가 다르면 적은 쪽: b 는 둘(a · e), c 는 하나(b) 남았는데 고리라 아무도 0 이 아니다
    const two = { nodes: [node('b'), node('c'), node('e')], edges: [edge('c', 'b'), edge('e', 'b'), edge('b', 'c'), edge('b', 'e')] }
    expect(ids(two, flowOrder(two))).toEqual(['c', 'b', 'e'])
  })

  it('an arrow back to its own box does not hold it; a repeated arrow counts twice; an arrow to a missing box is skipped', () => {
    const self = { nodes: [node('b'), node('a')], edges: [edge('b', 'b'), edge('a', 'b')] }
    expect(ids(self, flowOrder(self))).toEqual(['a', 'b'])
    const twice = { nodes: [node('b'), node('a'), node('c')], edges: [edge('a', 'b'), edge('a', 'b'), edge('c', 'b')] }
    expect(ids(twice, flowOrder(twice))).toEqual(['a', 'c', 'b'])
    const missing = { nodes: [node('b'), node('a')], edges: [edge('zz', 'b'), edge('b', 'zz'), edge('a', 'b')] }
    expect(ids(missing, flowOrder(missing))).toEqual(['a', 'b'])
  })

  it('an arrow from a missing box or back to its own box does not push the box behind the next one', () => {
    // 위 시험은 그 상자가 어차피 마지막이라 세든 안 세든 순서가 같다. 여기서는 세면 순서가 뒤집힌다.
    const fromMissing = { nodes: [node('b'), node('c')], edges: [edge('zz', 'b')] }
    expect(ids(fromMissing, flowOrder(fromMissing))).toEqual(['b', 'c'])
    const toMissing = { nodes: [node('b'), node('c')], edges: [edge('b', 'zz'), edge('zz', 'c')] }
    expect(ids(toMissing, flowOrder(toMissing))).toEqual(['b', 'c'])
    const self = { nodes: [node('b'), node('c')], edges: [edge('b', 'b')] }
    expect(ids(self, flowOrder(self))).toEqual(['b', 'c'])
  })

  it('numbers are the place in the order, from 1', () => {
    expect(numbers([2, 0, 1])).toEqual([2, 3, 1])
  })
})

describe('lanes: where each box lives', () => {
  const none = () => null
  const whereOf = (d: any) => (i: number) => d.nodes[i].part?.where
  const lane = (d: any, kindOf: (i: number) => string | null = none) => lanes(d, kindOf, whereOf(d))

  it('real case: the approved mockup groups into Claude Code 세션 · 모드 · 파일 시스템 · Orca', () => {
    expect(lane(MOCKUP)).toEqual(['Claude Code 세션', '모드', 'Claude Code 세션', '모드', '모드', '파일 시스템', 'Orca', 'Orca'])
  })

  it('a part without a known place goes by kind', () => {
    const kinds = Object.keys(LANE_OF_KIND)
    const d = { nodes: kinds.map((k, i) => node(`n${i}`, k, { is: 'x', src: 'x' })), edges: [] }
    expect(lane(d)).toEqual(kinds.map((k) => LANE_OF_KIND[k as keyof typeof LANE_OF_KIND]))
    expect(LANE_OF_KIND).toEqual({
      에이전트: 'Claude Code 세션', 스킬: 'Claude Code 세션', 훅: 'Claude Code 세션', 모드: '모드', 'MCP 도구': 'MCP 서버',
      파일: '파일 시스템', 스크립트: '프로그램', 도구: '프로그램', 시험: '프로그램',
    })
  })

  it('where first cell: a path is the file system (before Orca), then Orca, MCP, Claude Code; anything else falls back to kind', () => {
    const cases: [string, string][] = [
      ['~/.orca-concept-board', '파일 시스템'], ['%USERPROFILE%', '파일 시스템'], ['C:\\Users', '파일 시스템'], ['c:/x', '파일 시스템'],
      ['/etc', '파일 시스템'], ['\\\\server', '파일 시스템'], ['.claude', '파일 시스템'],
      ['Orca', 'Orca'], ['my ORCA app', 'Orca'], ['mcp 서버', 'MCP 서버'], ['the MCP', 'MCP 서버'],
      ['Claude Code', 'Claude Code 세션'], ['settings.json', 'Claude Code 세션'], ['xsettings.json', 'Claude Code 세션'],
      ['settingsxjson', '프로그램'], ['팀 위키', '프로그램'], ['C:', '프로그램'], ['x~', '프로그램'], ['x.y', '프로그램'],
    ]
    for (const [w, want] of cases) {
      const d = { nodes: [node('a', '도구', { is: 'x', where: [w], src: 'x' }), node('b', '모드', { is: 'x', who: 'x', src: 'x' })], edges: [] }
      expect(lane(d)?.[0], w).toBe(want)
    }
  })

  it('the stored card kind wins over the box kind', () => {
    const d = { nodes: [node('a', '도구', { is: 'x', src: 'x' }), node('b', '도구', { is: 'x', src: 'x' })], edges: [] }
    expect(lane(d, (i) => (i === 0 ? '훅' : null))).toEqual(['Claude Code 세션', '프로그램'])
    // 저장된 종류가 부품이 아니게 바뀌는 일은 없지만, 그래도 부품 아닌 종류면 레인을 받지 않는다
    expect(lane(d, (i) => (i === 0 ? '단계' : null))).toBeNull()
  })

  it('a box that is not a part follows the lane most of its neighbours are in; on a tie, the arrow written first', () => {
    const p = (kind: string) => ({ is: 'x', who: 'x', src: 'x', kind })
    const d = {
      nodes: [node('s'), node('m1', '모드', p('모드')), node('m2', '모드', p('모드')), node('f', '파일', p('파일'))],
      edges: [edge('f', 's'), edge('s', 'm1'), edge('m2', 's')],
    }
    expect(lane(d)?.[0]).toBe('모드')
    const tie = { nodes: d.nodes, edges: [edge('f', 's'), edge('s', 'm1')] }
    expect(lane(tie)?.[0]).toBe('파일 시스템')
    const tie2 = { nodes: d.nodes, edges: [edge('s', 'm1'), edge('f', 's')] }
    expect(lane(tie2)?.[0]).toBe('모드')
  })

  it('lanes spread through boxes that are not parts, one step at a time; a box never joined to a part has none', () => {
    const d = {
      nodes: [node('a'), node('b'), node('c'), node('h', '훅', { is: 'x', src: 'x' }), node('f', '파일', { is: 'x', src: 'x' }), node('lone'), node('lone2')],
      // h - a - b - c - f : a 는 h 쪽(1걸음), c 는 f 쪽(1걸음), b 는 둘째 걸음에 a · c 둘 다 → 먼저 적힌 화살표(a - b) 쪽
      edges: [edge('h', 'a'), edge('a', 'b'), edge('b', 'c'), edge('c', 'f'), edge('lone', 'lone2'), edge('lone', 'lone')],
    }
    expect(lane(d)).toEqual(['Claude Code 세션', 'Claude Code 세션', '파일 시스템', 'Claude Code 세션', '파일 시스템', null, null])
  })

  it('a neighbour without a lane does not count: two lone neighbours do not outvote one part', () => {
    const d = {
      nodes: [node('x'), node('y'), node('z'), node('p', '파일', { is: 'x', src: 'x' }), node('h', '훅', { is: 'x', src: 'x' })],
      edges: [edge('x', 'y'), edge('x', 'z'), edge('x', 'p')],
    }
    expect(lane(d)).toEqual(['파일 시스템', '파일 시스템', '파일 시스템', '파일 시스템', 'Claude Code 세션'])
    // 레인 없는 이웃이 셋이어도 세지 않는다: 파일 둘 > 훅 하나
    const f = (id: string) => node(id, '파일', { is: 'x', src: 'x' })
    const many = {
      nodes: [node('x'), f('a1'), f('a2'), node('n1'), node('n2'), node('n3'), node('b', '훅', { is: 'x', src: 'x' })],
      edges: ['a1', 'a2', 'n1', 'n2', 'n3', 'b'].map((id) => edge('x', id)),
    }
    expect(lane(many)?.[0]).toBe('파일 시스템')
  })

  it('no arrows at all, and arrows to a box that is not there, are fine', () => {
    const parts = [node('h', '훅', { is: 'x', src: 'x' }), node('f', '파일', { is: 'x', src: 'x' })]
    expect(lane({ nodes: parts })).toEqual(['Claude Code 세션', '파일 시스템'])
    const d = { nodes: [...parts, node('s')], edges: [edge('zz', 's'), edge('s', 'zz'), edge('s', 'f')] }
    expect(lane(d)).toEqual(['Claude Code 세션', '파일 시스템', '파일 시스템'])
  })

  it('one lane or none is no lanes', () => {
    const one = { nodes: [node('a', '훅', { is: 'x', src: 'x' }), node('b', '스킬', { is: 'x', src: 'x' }), node('c')], edges: [edge('a', 'c')] }
    expect(lane(one)).toBeNull()
    expect(lane({ nodes: [node('a'), node('b')], edges: [edge('a', 'b')] })).toBeNull()
  })
})
