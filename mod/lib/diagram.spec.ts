import { describe, expect, test } from 'vitest'
import cases from '../../format/fixtures/cases.json' with { type: 'json' }
import {
  ALL_KINDS,
  buildDiagramFile,
  checkDiagramInput,
  DIAGRAM_INPUT_SCHEMA,
  diagramFileName,
  PART_KINDS,
  type DiagramMeta,
} from './diagram.ts'

const inputOf = (f: any) => ({ title: f.title, nodes: f.nodes, edges: f.edges, ...f.terms !== undefined && { terms: f.terms } })
const first = cases.cases[0].file as any
const META: DiagramMeta = {
  id: first.id,
  session: first.session,
  sessionKind: first.sessionKind,
  workspacePath: first.workspacePath,
  project: first.project,
  createdAt: first.createdAt,
  turnId: first.turnId,
  reask: first.reask,
  via: first.via,
}

// 첫 사례(노드 b 스크립트·d 판단·e 결과·m 모드, 화살표 3개)를 고쳐 가며 시험한다.
const errs = (edit: (x: any) => void) => {
  const x: any = structuredClone(inputOf(first))
  edit(x)
  return checkDiagramInput(x)
}
const ko = (n: number, ch = '가') => ch.repeat(n)

describe('shared format cases (scope input)', () => {
  for (const c of cases.cases.filter(c => c.scope === 'input'))
    test(c.name, () => expect(checkDiagramInput(inputOf(c.file))).toEqual(c.errors))
})

test('real mistake: design v2 example pointed an edge at a missing node', () => {
  const c = cases.cases.find(c => c.name === 'edge-to-missing-node')!
  expect(checkDiagramInput(inputOf(c.file))).toEqual(['edges[0].to: 없는 노드다 ("c")'])
})

test('string nodes is a fixable error', () => {
  expect(checkDiagramInput({ title: 't', nodes: '[{"id":"a"}]', edges: [] })).toEqual(['nodes: 배열이어야 한다'])
})

describe('input shape', () => {
  test.each([null, 5, 'x', [], undefined])('not an object: %j', v =>
    expect(checkDiagramInput(v)).toEqual(['입력: 객체여야 한다']))

  test('missing edges is allowed and means none', () => {
    expect(errs(x => delete x.edges)).toEqual([])
  })
  test('null or non-array edges is wrong', () => {
    expect(errs(x => (x.edges = null))).toEqual(['edges: 배열이어야 한다'])
    expect(errs(x => (x.edges = {}))).toEqual(['edges: 배열이어야 한다'])
  })
  test('missing nodes', () => {
    expect(errs(x => delete x.nodes)).toEqual(['nodes: 없다'])
  })
  test('nodes count boundaries', () => {
    const node = (i: number) => ({ id: `n${i}`, label: 'l', kind: '단계' })
    expect(errs(x => ((x.nodes = [node(0)]), (x.edges = [])))).toEqual([])
    expect(errs(x => ((x.nodes = Array.from({ length: 10 }, (_, i) => node(i))), (x.edges = [])))).toEqual([])
    expect(errs(x => (x.nodes = []))).toEqual(['nodes: 1~10개여야 한다 (지금 0개)'])
    expect(errs(x => (x.nodes = Array.from({ length: 11 }, (_, i) => node(i))))).toEqual(['nodes: 1~10개여야 한다 (지금 11개)'])
  })
  test('wrong node count: node insides and edge targets are not looked at', () => {
    expect(errs(x => (x.nodes = Array.from({ length: 11 }, () => ({ color: 1 }))))).toEqual(['nodes: 1~10개여야 한다 (지금 11개)'])
  })
  test('edges count boundaries', () => {
    const e = (n: number) => Array.from({ length: n }, () => ({ from: 'b', to: 'd' }))
    expect(errs(x => (x.edges = e(20)))).toEqual([])
    expect(errs(x => (x.edges = e(21)))).toEqual(['edges: 20개 이하여야 한다 (지금 21개)'])
    expect(errs(x => (x.edges = []))).toEqual([])
  })
  test('too many edges: edge insides are not looked at', () => {
    expect(errs(x => (x.edges = Array.from({ length: 21 }, () => ({}))))).toEqual(['edges: 20개 이하여야 한다 (지금 21개)'])
  })
  test('unknown top-level keys come last, mod-filled fields included', () => {
    expect(errs(x => ((x.v = 1), (x.id = 'a'), (x.edges = [{ from: 'b', to: 'zz' }]), delete x.title))).toEqual([
      'title: 없다',
      'edges[0].to: 없는 노드다 ("zz")',
      'v: 모르는 칸이다',
      'id: 모르는 칸이다',
    ])
  })
  test('errors come in format order: title, nodes, edges', () => {
    expect(
      errs(x => {
        x.title = 5
        x.nodes[2].label = 5
        x.edges[0].from = 5
      }),
    ).toEqual(['title: 글이어야 한다', 'nodes[2].label: 글이어야 한다', 'edges[0].from: 글이어야 한다'])
  })
})

// 글 칸마다: 한계 안, 한계 넘침, 글 아님, 빈 글, 없음.
type Field = { path: string; max: number; required: boolean; missing?: string[]; set: (x: any, v: any) => void; prep?: (x: any) => void }
const fields: Field[] = [
  { path: 'title', max: 40, required: true, set: (x, v) => (x.title = v) },
  { path: 'nodes[1].id', max: 12, required: true, prep: x => (x.edges = []), set: (x, v) => (x.nodes[1].id = v) },
  { path: 'nodes[2].label', max: 20, required: true, set: (x, v) => (x.nodes[2].label = v) },
  { path: 'nodes[1].does', max: 200, required: false, set: (x, v) => (x.nodes[1].does = v) },
  { path: 'nodes[0].part.key', max: 60, required: false, set: (x, v) => (x.nodes[0].part.key = v) },
  { path: 'nodes[0].part.is', max: 200, required: true, set: (x, v) => (x.nodes[0].part.is = v) },
  { path: 'nodes[0].part.who', max: 200, required: false, set: (x, v) => (x.nodes[0].part.who = v) },
  { path: 'nodes[0].part.me', max: 200, required: false, set: (x, v) => (x.nodes[0].part.me = v) },
  { path: 'nodes[0].part.when', max: 200, required: false, set: (x, v) => (x.nodes[0].part.when = v) },
  { path: 'nodes[0].part.where[1]', max: 60, required: true, set: (x, v) => (x.nodes[0].part.where[1] = v) },
  { path: 'nodes[0].part.src', max: 200, required: true, missing: ['nodes[0].part: src 와 guess 중 정확히 하나만 있어야 한다'], set: (x, v) => (x.nodes[0].part.src = v) },
  { path: 'nodes[3].part.who', max: 200, required: true, missing: ['nodes[3].part.who: 없다 (모드 부품은 필수)'], set: (x, v) => (x.nodes[3].part.who = v) },
  { path: 'edges[1].label', max: 12, required: false, set: (x, v) => (x.edges[1].label = v) },
]
const fieldEdit = (f: Field, v: any) => errs(x => (f.prep?.(x), f.set(x, v)))

describe.each(fields)('text field $path', f => {
  test('at the limit passes', () => expect(fieldEdit(f, ko(f.max))).toEqual([]))
  test('one over the limit', () =>
    expect(fieldEdit(f, ko(f.max + 1))).toEqual([`${f.path}: ${f.max}자 이하여야 한다 (지금 ${f.max + 1}자)`]))
  test('not a string', () => {
    expect(fieldEdit(f, 5)).toEqual([`${f.path}: 글이어야 한다`])
    expect(fieldEdit(f, null)).toEqual([`${f.path}: 글이어야 한다`])
  })
  test('empty string', () => expect(fieldEdit(f, '')).toEqual([`${f.path}: 없다`]))
  test('missing', () => expect(errs(x => (f.prep?.(x), f.set(x, undefined)))).toEqual(f.missing ?? (f.required ? [`${f.path}: 없다`] : [])))
})

test('lengths count code points, not UTF-16 units', () => {
  expect(errs(x => (x.title = ko(40, '😀')))).toEqual([])
  expect(errs(x => (x.title = ko(41, '😀')))).toEqual(['title: 40자 이하여야 한다 (지금 41자)'])
})

describe('nodes', () => {
  test('node is not an object', () => {
    expect(errs(x => (x.nodes[1] = 'd'))).toEqual(['nodes[1]: 객체여야 한다'])
    expect(errs(x => (x.nodes[1] = null))).toEqual(['nodes[1]: 객체여야 한다'])
    expect(errs(x => (x.nodes[1] = []))).toEqual(['nodes[1]: 객체여야 한다'])
  })
  test('duplicate ids report every later copy only', () => {
    expect(errs(x => ((x.nodes[1].id = 'b'), (x.nodes[2].id = 'b'), (x.edges = [])))).toEqual([
      'nodes[1].id: 겹친다 ("b")',
      'nodes[2].id: 겹친다 ("b")',
    ])
  })
  test('an invalid id is never entered in the duplicate check', () => {
    for (const bad of [undefined, 5, '', ko(13, 'a')]) {
      const e = errs(x => {
        x.edges = []
        x.nodes[1].id = bad
        x.nodes[2].id = bad
      })
      expect(e.filter(l => l.includes('겹친다'))).toEqual([])
      expect(e).toHaveLength(2)
    }
  })
  test('edge targets are not matched to ids while any node has a problem (shared case duplicate-id)', () => {
    expect(errs(x => ((x.nodes[2].id = 'abcdefghijklm'), (x.edges = [{ from: 'b', to: 'e' }])))).toEqual([
      'nodes[2].id: 12자 이하여야 한다 (지금 13자)',
    ])
    expect(errs(x => ((x.nodes[2].kind = 'zz'), (x.edges = [{ from: 'b', to: 'q' }])))).toEqual([
      'nodes[2].kind: 정해진 종류가 아니다 ("zz")',
    ])
    expect(errs(x => ((x.nodes[2] = 5), (x.edges = [{ from: 'b', to: 'q' }])))).toEqual(['nodes[2]: 객체여야 한다'])
  })
  test('an earlier title problem does not hide edge targets', () => {
    expect(errs(x => ((x.title = 5), (x.edges = [{ from: 'b', to: 'q' }])))).toEqual([
      'title: 글이어야 한다',
      'edges[0].to: 없는 노드다 ("q")',
    ])
  })
  test('edge shape is still checked while node problems hide target matching', () => {
    expect(errs(x => ((x.nodes[2].label = 5), (x.edges = [{ from: 5, to: 'q' }])))).toEqual([
      'nodes[2].label: 글이어야 한다',
      'edges[0].from: 글이어야 한다',
    ])
  })
  test('kind missing, not a string, unknown', () => {
    expect(errs(x => delete x.nodes[2].kind)).toEqual(['nodes[2].kind: 없다'])
    expect(errs(x => (x.nodes[2].kind = 5))).toEqual(['nodes[2].kind: 글이어야 한다'])
    expect(errs(x => (x.nodes[2].kind = ''))).toEqual(['nodes[2].kind: 없다'])
    expect(errs(x => (x.nodes[2].kind = '스킬 '))).toEqual(['nodes[2].kind: 정해진 종류가 아니다 ("스킬 ")'])
  })
  test('every kind is accepted with the right shape', () => {
    for (const kind of ALL_KINDS) {
      const part = (PART_KINDS as readonly string[]).includes(kind)
      const node = { id: 'x', label: 'x', kind, ...(part ? { part: { is: 'a', who: 'w', src: 's' } } : {}) }
      expect(errs(x => ((x.nodes = [node]), (x.edges = [])))).toEqual([])
    }
  })
  test('an unknown kind hides part and does problems', () => {
    expect(errs(x => ((x.nodes[2].kind = 'zz'), (x.nodes[2].part = 5), (x.nodes[2].does = 5)))).toEqual([
      'nodes[2].kind: 정해진 종류가 아니다 ("zz")',
    ])
  })
  test('non-part kind: part is forbidden whatever it holds, does is optional text', () => {
    expect(errs(x => (x.nodes[2].part = { is: 'a', src: 's' }))).toEqual(['nodes[2].part: 부품 종류에만 쓴다'])
    expect(errs(x => (x.nodes[2].part = 5))).toEqual(['nodes[2].part: 부품 종류에만 쓴다'])
    expect(errs(x => (x.nodes[2].does = 'ok'))).toEqual([])
  })
  test('part kind: does is forbidden, part is required', () => {
    expect(errs(x => (x.nodes[3].does = 'x'))).toEqual(['nodes[3].does: 부품이 아닌 상자에만 쓴다'])
    expect(errs(x => (x.nodes[3].does = ''))).toEqual(['nodes[3].does: 부품이 아닌 상자에만 쓴다'])
    expect(errs(x => delete x.nodes[3].part)).toEqual(['nodes[3].part: 없다 (부품 종류는 필수)'])
  })
  test('unknown node fields come last, in order', () => {
    expect(
      errs(x => {
        Object.assign(x.nodes[1], { color: 1, size: 2 })
        x.nodes[1].label = 5
        x.nodes[1].part = 5
        x.nodes[1].does = 5
      }),
    ).toEqual(['nodes[1].label: 글이어야 한다', 'nodes[1].part: 부품 종류에만 쓴다', 'nodes[1].does: 글이어야 한다', 'nodes[1].color: 모르는 칸이다', 'nodes[1].size: 모르는 칸이다'])
  })
  test('node fields are reported in format order', () => {
    expect(
      errs(x => {
        x.edges = []
        Object.assign(x.nodes[0], { id: ko(13, 'a'), label: ko(21), kind: 'zz', color: 1 })
      }),
    ).toEqual(['nodes[0].id: 12자 이하여야 한다 (지금 13자)', 'nodes[0].label: 20자 이하여야 한다 (지금 21자)', 'nodes[0].kind: 정해진 종류가 아니다 ("zz")', 'nodes[0].color: 모르는 칸이다'])
  })
})

describe('part card', () => {
  test('part is not an object', () => {
    expect(errs(x => (x.nodes[0].part = 'x'))).toEqual(['nodes[0].part: 객체여야 한다'])
    expect(errs(x => (x.nodes[0].part = null))).toEqual(['nodes[0].part: 객체여야 한다'])
    expect(errs(x => (x.nodes[0].part = []))).toEqual(['nodes[0].part: 객체여야 한다'])
  })
  test('who is optional except for mod parts', () => {
    expect(errs(x => delete x.nodes[0].part.who)).toEqual([])
    expect(errs(x => delete x.nodes[3].part.who)).toEqual(['nodes[3].part.who: 없다 (모드 부품은 필수)'])
    expect(errs(x => (x.nodes[3].part.who = ''))).toEqual(['nodes[3].part.who: 없다'])
  })
  test('io shape', () => {
    const io = (v: any) => errs(x => (x.nodes[0].part.io = v))
    expect(io(['a', 'b'])).toEqual([])
    expect(io(['', ''])).toEqual([])
    expect(io('ab')).toEqual(['nodes[0].part.io: 배열이어야 한다'])
    expect(io(null)).toEqual(['nodes[0].part.io: 배열이어야 한다'])
    expect(io([])).toEqual(['nodes[0].part.io: [인풋, 아웃풋] 두 칸이어야 한다'])
    expect(io(['a', 'b', 'c'])).toEqual(['nodes[0].part.io: [인풋, 아웃풋] 두 칸이어야 한다'])
    expect(io([1, 'b'])).toEqual(['nodes[0].part.io[0]: 글이어야 한다'])
    expect(io(['a', null])).toEqual(['nodes[0].part.io[1]: 글이어야 한다'])
    expect(errs(x => delete x.nodes[0].part.io)).toEqual([])
  })
  test('where shape and count', () => {
    const where = (v: any) => errs(x => (x.nodes[0].part.where = v))
    expect(where(['a'])).toEqual([])
    expect(where(Array(6).fill('a'))).toEqual([])
    expect(where([])).toEqual(['nodes[0].part.where: 1~6칸이어야 한다 (지금 0칸)'])
    expect(where(Array(7).fill('a'))).toEqual(['nodes[0].part.where: 1~6칸이어야 한다 (지금 7칸)'])
    expect(where('a/b')).toEqual(['nodes[0].part.where: 배열이어야 한다'])
    expect(where(null)).toEqual(['nodes[0].part.where: 배열이어야 한다'])
    expect(where([5, 'b'])).toEqual(['nodes[0].part.where[0]: 글이어야 한다'])
    expect(errs(x => delete x.nodes[0].part.where)).toEqual([])
  })
  test('src and guess: exactly one', () => {
    const sg = (v: any) => errs(x => ((x.nodes[0].part = { is: 'a' }), Object.assign(x.nodes[0].part, v)))
    const both = ['nodes[0].part: src 와 guess 중 정확히 하나만 있어야 한다']
    expect(sg({ guess: true })).toEqual([])
    expect(sg({ src: 's' })).toEqual([])
    expect(sg({})).toEqual(both)
    expect(sg({ src: 's', guess: true })).toEqual(both)
    expect(sg({ src: 5, guess: true })).toEqual(both)
    expect(sg({ src: 5 })).toEqual(['nodes[0].part.src: 글이어야 한다'])
    expect(sg({ guess: false })).toEqual(['nodes[0].part.guess: 정해진 값이 아니다 (false)'])
    expect(sg({ guess: 'true' })).toEqual(['nodes[0].part.guess: 정해진 값이 아니다 ("true")'])
    expect(sg({ guess: null })).toEqual(['nodes[0].part.guess: 정해진 값이 아니다 (null)'])
  })
  test('unknown part fields come after everything else in the card', () => {
    expect(
      errs(x => {
        Object.assign(x.nodes[0].part, { extra: 1 })
        delete x.nodes[0].part.src
        x.nodes[0].part.is = 5
      }),
    ).toEqual(['nodes[0].part.is: 글이어야 한다', 'nodes[0].part: src 와 guess 중 정확히 하나만 있어야 한다', 'nodes[0].part.extra: 모르는 칸이다'])
  })
  test('card fields are reported in format order', () => {
    expect(
      errs(x => {
        x.nodes[0].part = { key: 1, is: 2, who: 3, io: 4, me: 5, when: 6, where: 7, src: 8 }
      }),
    ).toEqual([
      'nodes[0].part.key: 글이어야 한다',
      'nodes[0].part.is: 글이어야 한다',
      'nodes[0].part.who: 글이어야 한다',
      'nodes[0].part.io: 배열이어야 한다',
      'nodes[0].part.me: 글이어야 한다',
      'nodes[0].part.when: 글이어야 한다',
      'nodes[0].part.where: 배열이어야 한다',
      'nodes[0].part.src: 글이어야 한다',
    ])
  })
})

describe('edges', () => {
  test('edge is not an object', () => {
    expect(errs(x => (x.edges[0] = 'x'))).toEqual(['edges[0]: 객체여야 한다'])
    expect(errs(x => (x.edges[0] = null))).toEqual(['edges[0]: 객체여야 한다'])
    expect(errs(x => (x.edges[0] = []))).toEqual(['edges[0]: 객체여야 한다'])
  })
  test('from and to: missing, not a string, no such node', () => {
    expect(errs(x => delete x.edges[0].from)).toEqual(['edges[0].from: 없다'])
    expect(errs(x => delete x.edges[0].to)).toEqual(['edges[0].to: 없다'])
    expect(errs(x => (x.edges[0].from = 5))).toEqual(['edges[0].from: 글이어야 한다'])
    expect(errs(x => (x.edges[0].to = null))).toEqual(['edges[0].to: 글이어야 한다'])
    expect(errs(x => (x.edges[2].from = 'zz'))).toEqual(['edges[2].from: 없는 노드다 ("zz")'])
    expect(errs(x => (x.edges[0].to = ''))).toEqual(['edges[0].to: 없다'])
    expect(errs(x => (x.edges[0].from = ''))).toEqual(['edges[0].from: 없다'])
    expect(errs(x => ((x.edges[0].from = 'q'), (x.edges[0].to = 'r')))).toEqual(['edges[0].from: 없는 노드다 ("q")', 'edges[0].to: 없는 노드다 ("r")'])
  })
  test('unknown edge fields come last', () => {
    expect(errs(x => ((x.edges[1].color = 1), (x.edges[1].label = 5)))).toEqual(['edges[1].label: 글이어야 한다', 'edges[1].color: 모르는 칸이다'])
  })
  test('an edge may point at itself or repeat', () => {
    expect(errs(x => (x.edges = [{ from: 'b', to: 'b' }, { from: 'b', to: 'b' }]))).toEqual([])
  })
})

describe('constants', () => {
  test('kinds', () => {
    expect(PART_KINDS).toEqual(['MCP 도구', '스킬', '훅', '모드', '스크립트', '파일', '도구', '시험', '에이전트'])
    expect(ALL_KINDS).toEqual(['단계', '판단', '결과', ...PART_KINDS])
  })
})

describe('file helpers', () => {
  test('file name', () => {
    expect(diagramFileName({ createdAt: '2026-12-02T01:23:45.678Z', id: 't-0001-1' })).toBe('2026-12-02T01-23-45-678Z_t-0001-1.json')
  })
  test('buildDiagramFile puts v and meta first and keeps input', () => {
    const f = buildDiagramFile(inputOf(first) as any, META)
    expect(Object.keys(f)).toEqual(['v', 'id', 'session', 'sessionKind', 'workspacePath', 'project', 'createdAt', 'turnId', 'reask', 'via', 'title', 'nodes', 'edges'])
    expect(f).toEqual({ ...first, v: 2 })
    expect(f.edges).toEqual(first.edges)
  })
  test('buildDiagramFile fills missing edges and drops stray meta keys', () => {
    const input: any = inputOf(first)
    delete input.edges
    const f = buildDiagramFile(input, { ...META, extra: 1 } as any)
    expect(f.edges).toEqual([])
    expect(Object.keys(f)).not.toContain('extra')
  })
  test('built file keeps its meta values', () => {
    const meta: DiagramMeta = { id: 'i', session: 's', sessionKind: 'bot', workspacePath: 'w', project: 'p', createdAt: 'c', turnId: 't', reask: true, via: 'fallback' }
    expect(buildDiagramFile(inputOf(first) as any, meta)).toMatchObject({ v: 2, ...meta })
  })
})

// 스키마는 도구 inputSchema 와 대신 그리기 schema 에 같이 쓴다. 검사 코드와 한계가 같아야 한다.
const s = (maxLength: number) => ({ type: 'string', minLength: 1, maxLength })
describe('DIAGRAM_INPUT_SCHEMA', () => {
  test('exact shape', () => {
    expect(DIAGRAM_INPUT_SCHEMA).toEqual({
      type: 'object',
      additionalProperties: false,
      required: ['title', 'nodes'],
      properties: {
        title: s(40),
        terms: {
          type: 'array', maxItems: 40,
          items: { type: 'object', additionalProperties: false, required: ['term', 'means'], properties: { term: s(60), means: s(200) } },
        },
        nodes: {
          type: 'array',
          minItems: 1,
          maxItems: 10,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'label', 'kind'],
            properties: {
              id: s(12),
              label: s(20),
              kind: { type: 'string', enum: ['단계', '판단', '결과', 'MCP 도구', '스킬', '훅', '모드', '스크립트', '파일', '도구', '시험', '에이전트'] },
              does: s(200),
              part: {
                type: 'object',
                additionalProperties: false,
                required: ['is'],
                properties: {
                  key: s(60),
                  is: s(200),
                  who: s(200),
                  io: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'string' } },
                  me: s(200),
                  when: s(200),
                  where: { type: 'array', minItems: 1, maxItems: 6, items: s(60) },
                  src: s(200),
                  guess: { type: 'boolean', const: true },
                },
              },
            },
          },
        },
        edges: {
          type: 'array',
          maxItems: 20,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['from', 'to'],
            properties: { from: { type: 'string', minLength: 1 }, to: { type: 'string', minLength: 1 }, label: s(12) },
          },
        },
      },
    })
  })
  test('every object level forbids extra keys', () => {
    const walk = (n: any, path: string): string[] =>
      n && typeof n === 'object'
        ? [
            ...(n.type === 'object' && n.additionalProperties !== false ? [path] : []),
            ...Object.entries(n).flatMap(([k, v]) => walk(v, `${path}.${k}`)),
          ]
        : []
    expect(walk(DIAGRAM_INPUT_SCHEMA, '$')).toEqual([])
  })
})

describe('용어 검사', () => {
  const coverage = (line: string, terms?: unknown) => checkDiagramInput({
    title: '코드식 이름',
    nodes: [{ id: 'x', label: '단계', kind: '단계', does: line }],
    terms,
  })
  const missing = (name: string) => `${name}: 뜻이 없다. terms 에 적어라`

  test.each(['PreToolUse', 'onStart', 'HTTPServer', 'read_file', 'MAX_SIZE', 'mcp__board__submit', 'board.get', 'board.ioMethod', 'run()', 'fs.open()'])(
    '%s 의 뜻이 없으면 되돌린다', (name) => expect(coverage(`이름: ${name}.`)).toEqual([missing(name)]),
  )
  test('붙여 쓴 한국어·콜론·마침표·반복과 대소문자를 처리한다', () => {
    expect(coverage('PreToolUse:호출. SessionStart에서 PreToolUse도 사용. PreToolUse:call')).toEqual([
      missing('PreToolUse'), missing('SessionStart'),
    ])
    expect(coverage('PreToolUse', [{ term: 'preToolUse', means: '도구 전' }])).toEqual([missing('PreToolUse')])
    expect(coverage('...SessionStart...')).toEqual([missing('SessionStart')])
  })
  test('제품명·흔한 약어·보통 낱말·파일·경로·URL 은 그대로 쓴다', () => {
    expect(coverage('GitLab GitHub JavaScript TypeScript PowerShell OpenAI ChatGPT macOS VSCode')).toEqual([])
    expect(coverage('Claude MR CI API4 hook serviceHook://example.kr/PreToolUse C:/PreToolUse config.yml')).toEqual([])
    expect(coverage('project.cfg.json C:/repo/PreToolUse D:\\src\\PreToolUse ./src/SessionStart pre-commit')).toEqual([])
  })
  test('상자 id·그림 제목·화살표 글에는 뜻을 강제하지 않는다', () => {
    expect(checkDiagramInput({
      title: 'ReadFile', nodes: [{ id: 'my_node', label: '단계', kind: '단계' }],
      edges: [{ from: 'my_node', to: 'my_node', label: 'run()' }],
    })).toEqual([])
  })
  test('부품의 문자열과 배열 칸을 모두 본다', () => {
    const part = { key: 'BindKey', is: 'PartIdentity', who: 'ReadFile', io: ['GetInput', 'SetOutput'],
      me: 'TakeAction', when: 'RunTask', where: ['ModuleRoot'], src: 'WorkerEntry' }
    expect(checkDiagramInput({ title: '부품', nodes: [{ id: 'x', label: 'PartLabel', kind: '모드', part }] }))
      .toEqual(['PartLabel', 'BindKey', 'PartIdentity', 'ReadFile', 'GetInput', 'SetOutput', 'TakeAction',
        'RunTask', 'ModuleRoot', 'WorkerEntry'].map(missing))
  })
  test('빈 목록과 한도 40개를 허용하고 41개에서 원소 검사를 멈춘다', () => {
    expect(coverage('단계', [])).toEqual([])
    expect(coverage('단계', Array.from({ length: 40 }, (_, i) => ({ term: '용어' + i, means: '뜻' })))).toEqual([])
    expect(coverage('단계', Array(41).fill(null))).toEqual(['terms: 40개 이하여야 한다 (지금 41개)'])
  })
  test('누락·비문자·공백·한도와 모르는 칸을 확인한다', () => {
    expect(coverage('단계', [null, {}, { term: 0, means: false }, { term: '', means: '   ', other: 0 },
      { term: '글'.repeat(61), means: '뜻'.repeat(201) }])).toEqual([
      'terms[0]: 객체여야 한다',
      'terms[1].term: 없다', 'terms[1].means: 없다',
      'terms[2].term: 글이어야 한다', 'terms[2].means: 글이어야 한다',
      'terms[3].term: 없다', 'terms[3].means: 없다', 'terms[3].other: 모르는 칸이다',
      'terms[4].term: 60자 이하여야 한다 (지금 61자)', 'terms[4].means: 200자 이하여야 한다 (지금 201자)',
    ])
    expect(coverage('단계', [{ term: '글'.repeat(60), means: '뜻'.repeat(200) }])).toEqual([])
  })
  test('빈 뜻은 이름을 설명한 것으로 세지 않고 공백을 뺀 같은 이름은 한 번만 쓴다', () => {
    expect(coverage('PreToolUse', [{ term: 'PreToolUse', means: ' ' }])).toEqual(['terms[0].means: 없다', missing('PreToolUse')])
    expect(coverage('PreToolUse', [{ term: ' PreToolUse ', means: '도구 전' }, { term: 'PreToolUse', means: '다른 뜻' }]))
      .toEqual(['terms[1].term: 겹친다 ("PreToolUse")'])
  })
  test('잘못된 상자 종류에서는 용어 검사까지 하지 않는다', () => {
    expect(checkDiagramInput({ title: '그림', nodes: [{ id: 'x', label: 'PreToolUse', kind: '기타' }] }))
      .toEqual(['nodes[0].kind: 정해진 종류가 아니다 ("기타")'])
  })
})
