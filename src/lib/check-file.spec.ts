import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import cases from '../../../format/fixtures/cases.json' with { type: 'json' }
import { checkDiagramFile } from './check-file'
import { PART_KINDS } from './types'

// docs/format-v1.md 3절 그대로. types.ts 의 PART_KINDS 와 달라지면 시험이 실패한다.
const SPEC_PART_KINDS = ['MCP 도구', '스킬', '훅', '모드', '스크립트', '파일', '도구', '시험', '에이전트']
const SPEC_NON_PART_KINDS = ['단계', '판단', '결과']

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any
const caseFile = (name: string): Any => structuredClone(cases.cases.find((c) => c.name === name)!.file)
const base = (): Any => caseFile('valid-base')
/** valid-base 를 edit 로 고친 뒤 검사한다. */
const run = (edit: (f: Any) => void, file: Any = base()) => (edit(file), checkDiagramFile(file))
const without = (f: Any, key: string) => delete f[key]
const n0 = (f: Any) => f.nodes[0]
const p0 = (f: Any) => f.nodes[0].part
const rep = (s: string, n: number) => s.repeat(n)

describe('공용 사례 (format/fixtures/cases.json)', () => {
  for (const c of cases.cases) test(`shared case ${c.name}`, () => expect(checkDiagramFile(c.file)).toEqual(c.errors))
})

// 패널 확인용 그림(orca-plugin/fixtures/demo). 이름은 format-v1 2절.
test('demo fixtures are valid', () => {
  const dir = new URL('../../fixtures/demo/', import.meta.url)
  const names = readdirSync(dir).filter((n) => n.endsWith('.json'))
  expect(names).toHaveLength(7)
  for (const n of names) {
    const f = JSON.parse(readFileSync(new URL(n, dir), 'utf8'))
    expect(checkDiagramFile(f), n).toEqual([])
    expect(n).toBe(`${f.createdAt.replace(/[:.]/g, '-')}_${f.id}.json`)
  }
})

describe('실제로 있었던 실수', () => {
  test('real mistake: edge pointing at a missing node (design v2 example)', () =>
    expect(checkDiagramFile(caseFile('edge-to-missing-node'))).toEqual(['edges[0].to: 없는 노드다 ("c")']))
  test('real mistake: fallback drawing that claims a source', () =>
    expect(checkDiagramFile(caseFile('fallback-with-src'))).toEqual(['nodes[0].part.src: 대신 그린 그림에는 쓸 수 없다']))
  test('createdAt must be ISO', () =>
    expect(checkDiagramFile({ ...caseFile('valid-base'), createdAt: '어제' })).toEqual(['createdAt: ISO 날짜여야 한다']))
  test('unknown top-level field', () =>
    expect(checkDiagramFile({ ...caseFile('valid-base'), extra: 1 })).toEqual(['extra: 모르는 칸이다']))
  test('not an object', () => expect(checkDiagramFile([])).toEqual(['입력: 객체여야 한다']))
  test.each([null, undefined, 'x', 3, true])('not an object: %s', (v) => expect(checkDiagramFile(v)).toEqual(['입력: 객체여야 한다']))
})

describe('모드가 채우는 칸', () => {
  test.each(['id', 'session', 'workspacePath', 'project', 'turnId'])('%s 없음 · 글 아님', (k) => {
    expect(run((f) => without(f, k))).toEqual([`${k}: 없다`])
    expect(run((f) => (f[k] = 5))).toEqual([`${k}: 글이어야 한다`])
    expect(run((f) => (f[k] = null))).toEqual([`${k}: 글이어야 한다`])
    // 규칙 2: 빈 글은 없는 것
    expect(run((f) => (f[k] = ''))).toEqual([`${k}: 없다`])
  })
  test('v', () => {
    expect(run((f) => without(f, 'v'))).toEqual(['v: 없다'])
    expect(run((f) => (f.v = '1'))).toEqual(['v: 정해진 값이 아니다 ("1")'])
  })
  test('sessionKind', () => {
    expect(run((f) => without(f, 'sessionKind'))).toEqual(['sessionKind: 없다'])
    expect(run((f) => (f.sessionKind = 'worker'))).toEqual(['sessionKind: 정해진 값이 아니다 ("worker")'])
    expect(run((f) => (f.sessionKind = 5))).toEqual(['sessionKind: 정해진 값이 아니다 (5)'])
    expect(run((f) => (f.sessionKind = 'bot'))).toEqual([])
  })
  test('via', () => {
    expect(run((f) => without(f, 'via'))).toEqual(['via: 없다'])
    expect(run((f) => (f.via = 3))).toEqual(['via: 정해진 값이 아니다 (3)'])
  })
  test('reask', () => {
    expect(run((f) => without(f, 'reask'))).toEqual(['reask: 없다'])
    expect(run((f) => (f.reask = 'yes'))).toEqual(['reask: 참/거짓이어야 한다'])
    expect(run((f) => (f.reask = 0))).toEqual(['reask: 참/거짓이어야 한다'])
    expect(run((f) => (f.reask = true))).toEqual([])
  })
  test('createdAt', () => {
    expect(run((f) => without(f, 'createdAt'))).toEqual(['createdAt: 없다'])
    expect(run((f) => (f.createdAt = 20261202))).toEqual(['createdAt: 글이어야 한다'])
    expect(run((f) => (f.createdAt = ''))).toEqual(['createdAt: 없다']) // 규칙 2
    // 소수점 없는 것 · 소수점 있는 것은 통과
    expect(run((f) => (f.createdAt = '2026-12-02T01:23:45Z'))).toEqual([])
    expect(run((f) => (f.createdAt = '2026-12-02T01:23:45.5Z'))).toEqual([])
  })
  test.each([
    '2026-12-02',
    'x2026-12-02T01:23:45Z',
    '2026-12-02T01:23:45Zx',
    '26-12-02T01:23:45Z',
    '2026-1-02T01:23:45Z',
    '2026-12-2T01:23:45Z',
    '2026-12-02T1:23:45Z',
    '2026-12-02T01:3:45Z',
    '2026-12-02T01:23:5Z',
    '2026-12-02 01:23:45Z',
    '2026-12-02T01:23:45.Z',
    '2026-12-02T01:23:45.5',
    '2026-12-02T01:23:45+09:00',
    '2026-12-02T01:23:45.5xZ',
    '2026-13-45T01:23:45Z', // 모양은 맞지만 없는 날짜
    '+002026-12-02T01:23:45Z', // Date.parse 는 받지만 정규식 ^ 에서 탈락(확장 연도)
    '2026-12-02T01:23:45Z\u0000', // Date.parse 는 받지만 정규식 $ 에서 탈락(끝에 NUL)
  ])('createdAt 틀림: %j', (v) => expect(run((f) => (f.createdAt = v))).toEqual(['createdAt: ISO 날짜여야 한다']))
})

describe('title', () => {
  test('없음 · 글 아님 · 빈 글', () => {
    expect(run((f) => without(f, 'title'))).toEqual(['title: 없다'])
    expect(run((f) => (f.title = 5))).toEqual(['title: 글이어야 한다'])
    expect(run((f) => (f.title = ''))).toEqual(['title: 없다'])
  })
  test('40자까지, 코드 포인트로 센다', () => {
    expect(run((f) => (f.title = rep('가', 40)))).toEqual([])
    expect(run((f) => (f.title = rep('가', 41)))).toEqual(['title: 40자 이하여야 한다 (지금 41자)'])
    expect(run((f) => (f.title = rep('😀', 40)))).toEqual([])
    expect(run((f) => (f.title = rep('😀', 41)))).toEqual(['title: 40자 이하여야 한다 (지금 41자)'])
  })
})

describe('nodes 개수', () => {
  test('없음 · 배열 아님', () => {
    expect(run((f) => without(f, 'nodes'))).toEqual(['nodes: 없다'])
    expect(run((f) => (f.nodes = 'x'))).toEqual(['nodes: 배열이어야 한다'])
    expect(run((f) => (f.nodes = {}))).toEqual(['nodes: 배열이어야 한다'])
  })
  test('1개도 통과', () => {
    const f = base()
    f.nodes = [{ id: 'a', label: '하나', kind: '단계' }]
    f.edges = []
    expect(checkDiagramFile(f)).toEqual([])
  })
  test('10개는 통과', () => {
    const f = base()
    f.nodes = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}`, label: `단계 ${i}`, kind: '단계' }))
    f.edges = []
    expect(checkDiagramFile(f)).toEqual([])
  })
  test('개수가 틀리면 상자 안은 보지 않는다', () => {
    const f = caseFile('eleven-nodes')
    f.nodes[0].color = 'red'
    f.nodes[1].label = 3
    f.edges = [{ from: 'n0', to: 'zz' }, { from: 'n0', to: 'n1', label: 3 }]
    expect(checkDiagramFile(f)).toEqual(['nodes: 1~10개여야 한다 (지금 11개)', 'edges[1].label: 글이어야 한다'])
  })
  test('상자가 객체가 아님', () => {
    for (const v of ['x', null, 5, []]) expect(run((f) => (f.nodes[1] = v))).toEqual(['nodes[1]: 객체여야 한다'])
  })
})

describe('상자', () => {
  test('PART_KINDS 는 형식 문서 3절의 부품 9종과 같다', () => expect([...PART_KINDS]).toEqual(SPEC_PART_KINDS))

  test('id', () => {
    expect(run((f) => without(n0(f), 'id'))).toEqual(['nodes[0].id: 없다'])
    expect(run((f) => (n0(f).id = 5))).toEqual(['nodes[0].id: 글이어야 한다'])
    expect(run((f) => (f.nodes[2].id = rep('a', 13)))).toEqual(['nodes[2].id: 12자 이하여야 한다 (지금 13자)'])
    expect(run((f) => (f.nodes[2].id = ''))).toEqual(['nodes[2].id: 없다'])
    // 12자(코드 포인트)는 통과. 화살표가 가리키던 'e' 만 없어진다.
    expect(run((f) => (f.nodes[2].id = rep('a', 12)))).toEqual(['edges[1].to: 없는 노드다 ("e")'])
    expect(run((f) => (f.nodes[2].id = rep('😀', 12)))).toEqual(['edges[1].to: 없는 노드다 ("e")'])
  })
  test('상자에 틀린 곳이 있으면 화살표가 가리키는 곳은 보지 않는다', () => {
    const f = base()
    f.nodes[1].label = 1
    f.edges[0].to = 'zz'
    expect(checkDiagramFile(f)).toEqual(['nodes[1].label: 글이어야 한다'])
    f.nodes[1].label = 'ok'
    expect(checkDiagramFile(f)).toEqual(['edges[0].to: 없는 노드다 ("zz")'])
  })
  test('id 겹침은 두 번째부터', () => {
    const f = base()
    f.nodes[1].id = 'b'
    f.nodes[2].id = 'b'
    f.edges = []
    expect(checkDiagramFile(f)).toEqual(['nodes[1].id: 겹친다 ("b")', 'nodes[2].id: 겹친다 ("b")'])
  })
  test('label', () => {
    expect(run((f) => without(f.nodes[2], 'label'))).toEqual(['nodes[2].label: 없다'])
    expect(run((f) => (f.nodes[2].label = ''))).toEqual(['nodes[2].label: 없다'])
    expect(run((f) => (f.nodes[2].label = rep('가', 20)))).toEqual([])
    expect(run((f) => (f.nodes[2].label = rep('😀', 20)))).toEqual([])
    expect(run((f) => (f.nodes[2].label = rep('😀', 21)))).toEqual(['nodes[2].label: 20자 이하여야 한다 (지금 21자)'])
  })
  test('kind', () => {
    expect(run((f) => without(f.nodes[2], 'kind'))).toEqual(['nodes[2].kind: 없다'])
    expect(run((f) => (f.nodes[2].kind = 3))).toEqual(['nodes[2].kind: 정해진 종류가 아니다 (3)'])
    expect(run((f) => (f.nodes[2].kind = null))).toEqual(['nodes[2].kind: 정해진 종류가 아니다 (null)'])
  })
  test('종류가 틀리면 part · does 는 보지 않지만 모르는 칸은 본다', () => {
    const f = base()
    f.nodes[2].kind = '없는종류'
    f.nodes[2].part = 5
    f.nodes[2].does = 5
    f.nodes[2].zz = 1
    expect(checkDiagramFile(f)).toEqual(['nodes[2].kind: 정해진 종류가 아니다 ("없는종류")', 'nodes[2].zz: 모르는 칸이다'])
  })
  test('kind 가 없거나 글이 아니어도 part · does 는 보지 않는다', () => {
    for (const [kind, msg] of [[undefined, 'nodes[2].kind: 없다'], [7, 'nodes[2].kind: 정해진 종류가 아니다 (7)'], [{}, 'nodes[2].kind: 정해진 종류가 아니다 ({})']] as const) {
      const f = base()
      f.nodes[2] = { id: 'e', label: 'x', kind, part: 5, does: 5 }
      expect(checkDiagramFile(f)).toEqual([msg])
    }
  })
  test.each(SPEC_PART_KINDS)('부품 종류 %s 는 part 필수', (kind) => {
    const f = base()
    f.nodes[1] = { id: 'd', label: 'x', kind, part: { is: 'a', who: 'b', guess: true } }
    expect(checkDiagramFile(f)).toEqual([])
    delete f.nodes[1].part
    expect(checkDiagramFile(f)).toEqual(['nodes[1].part: 없다 (부품 종류는 필수)'])
  })
  test.each(SPEC_NON_PART_KINDS)('부품이 아닌 %s', (kind) => {
    const f = base()
    f.nodes[1] = { id: 'd', label: 'x', kind }
    expect(checkDiagramFile(f)).toEqual([])
    f.nodes[1].part = { is: 'a', guess: true }
    expect(checkDiagramFile(f)).toEqual(['nodes[1].part: 부품 종류에만 쓴다'])
  })
  test('does (부품 아닌 상자에만, 1~200자)', () => {
    expect(run((f) => (f.nodes[1].does = 5))).toEqual(['nodes[1].does: 글이어야 한다'])
    expect(run((f) => (f.nodes[1].does = ''))).toEqual(['nodes[1].does: 없다'])
    expect(run((f) => (f.nodes[1].does = rep('가', 200)))).toEqual([])
    expect(run((f) => (f.nodes[1].does = rep('가', 201)))).toEqual(['nodes[1].does: 200자 이하여야 한다 (지금 201자)'])
    expect(run((f) => without(f.nodes[1], 'does'))).toEqual([])
  })
  test('부품에 does 를 쓰면 does 내용은 보지 않는다', () => {
    expect(run((f) => (n0(f).does = 5))).toEqual(['nodes[0].does: 부품이 아닌 상자에만 쓴다'])
  })
  test('부품이 아닌 상자의 part 는 내용을 보지 않는다', () => {
    expect(run((f) => (f.nodes[1].part = 5))).toEqual(['nodes[1].part: 부품 종류에만 쓴다'])
  })
  test('모르는 칸', () => {
    expect(run((f) => (f.nodes[1].color = 'r'))).toEqual(['nodes[1].color: 모르는 칸이다'])
    expect(run((f) => ((f.nodes[1].a = 1), (f.nodes[1].b = 2)))).toEqual(['nodes[1].a: 모르는 칸이다', 'nodes[1].b: 모르는 칸이다'])
  })
})

describe('부품 카드', () => {
  test('part 가 객체가 아님', () => {
    for (const v of [5, 'x', null, []]) expect(run((f) => (n0(f).part = v))).toEqual(['nodes[0].part: 객체여야 한다'])
  })
  test('key', () => {
    expect(run((f) => without(p0(f), 'key'))).toEqual([])
    expect(run((f) => (p0(f).key = 5))).toEqual(['nodes[0].part.key: 글이어야 한다'])
    expect(run((f) => (p0(f).key = ''))).toEqual(['nodes[0].part.key: 없다'])
    expect(run((f) => (p0(f).key = rep('가', 60)))).toEqual([])
    expect(run((f) => (p0(f).key = rep('가', 61)))).toEqual(['nodes[0].part.key: 60자 이하여야 한다 (지금 61자)'])
  })
  test.each(['is', 'me', 'when', 'src'])('%s 는 200자까지', (k) => {
    expect(run((f) => (p0(f)[k] = 5))).toEqual([`nodes[0].part.${k}: 글이어야 한다`])
    expect(run((f) => (p0(f)[k] = ''))).toEqual([`nodes[0].part.${k}: 없다`])
    expect(run((f) => (p0(f)[k] = rep('가', 200)))).toEqual([])
    expect(run((f) => (p0(f)[k] = rep('가', 201)))).toEqual([`nodes[0].part.${k}: 200자 이하여야 한다 (지금 201자)`])
  })
  test('is 는 필수, me · when 은 선택', () => {
    expect(run((f) => without(p0(f), 'is'))).toEqual(['nodes[0].part.is: 없다'])
    expect(run((f) => without(p0(f), 'me'))).toEqual([])
    expect(run((f) => without(p0(f), 'when'))).toEqual([])
  })
  test('who: 모드 부품은 필수, 그 밖은 선택, 1~200자', () => {
    expect(run((f) => without(f.nodes[3].part, 'who'))).toEqual(['nodes[3].part.who: 없다 (모드 부품은 필수)'])
    expect(run((f) => without(p0(f), 'who'))).toEqual([])
    expect(run((f) => (p0(f).who = 5))).toEqual(['nodes[0].part.who: 글이어야 한다'])
    expect(run((f) => (f.nodes[3].part.who = 5))).toEqual(['nodes[3].part.who: 글이어야 한다'])
    expect(run((f) => (f.nodes[3].part.who = ''))).toEqual(['nodes[3].part.who: 없다'])
    expect(run((f) => (f.nodes[3].part.who = rep('가', 200)))).toEqual([])
    expect(run((f) => (f.nodes[3].part.who = rep('가', 201)))).toEqual(['nodes[3].part.who: 200자 이하여야 한다 (지금 201자)'])
  })
  test('io: [인풋, 아웃풋] 두 칸의 글', () => {
    expect(run((f) => without(p0(f), 'io'))).toEqual([])
    expect(run((f) => (p0(f).io = 'x'))).toEqual(['nodes[0].part.io: 배열이어야 한다'])
    expect(run((f) => (p0(f).io = []))).toEqual(['nodes[0].part.io: [인풋, 아웃풋] 두 칸이어야 한다'])
    expect(run((f) => (p0(f).io = ['a', 'b', 'c']))).toEqual(['nodes[0].part.io: [인풋, 아웃풋] 두 칸이어야 한다'])
    expect(run((f) => (p0(f).io = [1, 'b']))).toEqual(['nodes[0].part.io[0]: 글이어야 한다'])
    expect(run((f) => (p0(f).io = ['a', 2]))).toEqual(['nodes[0].part.io[1]: 글이어야 한다'])
    expect(run((f) => (p0(f).io = ['a', '']))).toEqual([])
    // 규칙 5: 원소는 글이기만 하면 길이 제한이 없다
    expect(run((f) => (p0(f).io = [rep('가', 1000), rep('나', 5000)]))).toEqual([])
  })
  test('where: 글 1~6칸, 칸마다 1~60자', () => {
    expect(run((f) => without(p0(f), 'where'))).toEqual([])
    expect(run((f) => (p0(f).where = 'x'))).toEqual(['nodes[0].part.where: 배열이어야 한다'])
    expect(run((f) => (p0(f).where = []))).toEqual(['nodes[0].part.where: 1~6칸이어야 한다 (지금 0칸)'])
    expect(run((f) => (p0(f).where = ['a', 'b', 'c', 'd', 'e', 'f']))).toEqual([])
    expect(run((f) => (p0(f).where = ['a', 'b', 'c', 'd', 'e', 'f', 'g']))).toEqual(['nodes[0].part.where: 1~6칸이어야 한다 (지금 7칸)'])
    expect(run((f) => (p0(f).where = ['a', 5]))).toEqual(['nodes[0].part.where[1]: 글이어야 한다'])
    expect(run((f) => (p0(f).where = ['a', '']))).toEqual(['nodes[0].part.where[1]: 없다'])
    expect(run((f) => (p0(f).where = [rep('가', 60)]))).toEqual([])
    expect(run((f) => (p0(f).where = ['a', rep('가', 61)]))).toEqual(['nodes[0].part.where[1]: 60자 이하여야 한다 (지금 61자)'])
  })
  test('src · guess 는 정확히 하나', () => {
    expect(run((f) => (p0(f).guess = true))).toEqual(['nodes[0].part: src 와 guess 중 정확히 하나만 있어야 한다'])
    expect(run((f) => ((p0(f).guess = true), without(p0(f), 'src')))).toEqual([])
    expect(run((f) => ((p0(f).guess = false), without(p0(f), 'src')))).toEqual(['nodes[0].part.guess: 정해진 값이 아니다 (false)'])
    expect(run((f) => ((p0(f).guess = 'yes'), without(p0(f), 'src')))).toEqual(['nodes[0].part.guess: 정해진 값이 아니다 ("yes")'])
  })
  test('모르는 칸', () => {
    expect(run((f) => (p0(f).zz = 1))).toEqual(['nodes[0].part.zz: 모르는 칸이다'])
  })
  test('대신 그린 그림: src 는 쓸 수 없고 guess 만 된다', () => {
    const f = caseFile('valid-fallback')
    expect(checkDiagramFile(f)).toEqual([])
    f.nodes[0].part.src = '근거'
    expect(checkDiagramFile(f)).toEqual(['nodes[0].part: src 와 guess 중 정확히 하나만 있어야 한다', 'nodes[0].part.src: 대신 그린 그림에는 쓸 수 없다'])
    delete f.nodes[0].part.guess
    expect(checkDiagramFile(f)).toEqual(['nodes[0].part.src: 대신 그린 그림에는 쓸 수 없다'])
    f.via = 'agent'
    expect(checkDiagramFile(f)).toEqual([])
  })
})

describe('화살표', () => {
  test('edges 없음 · 배열 아님 · 개수', () => {
    expect(run((f) => without(f, 'edges'))).toEqual([]) // 칸이 아예 없으면 화살표 0개
    expect(run((f) => (f.edges = 'x'))).toEqual(['edges: 배열이어야 한다'])
    // 규칙 4: null 은 칸이 있는 것이므로 없다 가 아니라 배열이어야 한다
    expect(run((f) => (f.edges = null))).toEqual(['edges: 배열이어야 한다'])
    expect(run((f) => (f.nodes = null))).toEqual(['nodes: 배열이어야 한다'])
    const e = (n: number) => Array.from({ length: n }, () => ({ from: 'b', to: 'd' }))
    expect(run((f) => (f.edges = e(0)))).toEqual([])
    expect(run((f) => (f.edges = e(20)))).toEqual([])
    expect(run((f) => (f.edges = e(21)))).toEqual(['edges: 20개 이하여야 한다 (지금 21개)'])
    // 개수가 틀리면 화살표 안은 보지 않는다(모드 도구와 같다, cases.json too-many-edges-insides-unchecked)
    expect(run((f) => ((f.edges = e(21)), (f.edges[20].to = 'zz')))).toEqual(['edges: 20개 이하여야 한다 (지금 21개)'])
  })
  test('화살표가 객체가 아님', () => {
    for (const v of ['x', null, 5, []]) expect(run((f) => (f.edges[1] = v))).toEqual(['edges[1]: 객체여야 한다'])
  })
  test('from · to', () => {
    expect(run((f) => without(f.edges[0], 'from'))).toEqual(['edges[0].from: 없다'])
    expect(run((f) => without(f.edges[0], 'to'))).toEqual(['edges[0].to: 없다'])
    expect(run((f) => (f.edges[0].from = ''))).toEqual(['edges[0].from: 없다']) // 규칙 2
    expect(run((f) => (f.edges[0].to = ''))).toEqual(['edges[0].to: 없다'])
    expect(run((f) => (f.edges[0].from = 5))).toEqual(['edges[0].from: 글이어야 한다'])
    expect(run((f) => (f.edges[0].to = 5))).toEqual(['edges[0].to: 글이어야 한다'])
    expect(run((f) => (f.edges[0].from = 'zz'))).toEqual(['edges[0].from: 없는 노드다 ("zz")'])
    expect(run((f) => (f.edges[0].to = 'zz'))).toEqual(['edges[0].to: 없는 노드다 ("zz")'])
    expect(run((f) => ((f.edges[0].from = 'zz'), (f.edges[0].to = 'yy')))).toEqual(['edges[0].from: 없는 노드다 ("zz")', 'edges[0].to: 없는 노드다 ("yy")'])
  })
  test('label 은 선택, 1~12자', () => {
    expect(run((f) => (f.edges[1].label = rep('가', 12)))).toEqual([])
    expect(run((f) => (f.edges[1].label = rep('가', 13)))).toEqual(['edges[1].label: 12자 이하여야 한다 (지금 13자)'])
    expect(run((f) => (f.edges[1].label = ''))).toEqual(['edges[1].label: 없다'])
    expect(run((f) => (f.edges[1].label = 5))).toEqual(['edges[1].label: 글이어야 한다'])
  })
  test('모르는 칸', () => {
    expect(run((f) => (f.edges[0].w = 1))).toEqual(['edges[0].w: 모르는 칸이다'])
  })
})

describe('빈 글 ("") 은 io 원소 말고 모든 글 칸에서 없다', () => {
  const empty: [string, (f: Any) => void][] = [
    ['id', (f) => (f.id = '')],
    ['session', (f) => (f.session = '')],
    ['workspacePath', (f) => (f.workspacePath = '')],
    ['project', (f) => (f.project = '')],
    ['turnId', (f) => (f.turnId = '')],
    ['createdAt', (f) => (f.createdAt = '')],
    ['sessionKind', (f) => (f.sessionKind = '')],
    ['via', (f) => (f.via = '')],
    ['title', (f) => (f.title = '')],
    ['nodes[2].id', (f) => (f.nodes[2].id = '')],
    ['nodes[2].label', (f) => (f.nodes[2].label = '')],
    ['nodes[2].kind', (f) => (f.nodes[2].kind = '')],
    ['nodes[1].does', (f) => (f.nodes[1].does = '')],
    ['nodes[0].part.key', (f) => (p0(f).key = '')],
    ['nodes[0].part.is', (f) => (p0(f).is = '')],
    ['nodes[0].part.who', (f) => (p0(f).who = '')],
    ['nodes[0].part.me', (f) => (p0(f).me = '')],
    ['nodes[0].part.when', (f) => (p0(f).when = '')],
    ['nodes[0].part.where[1]', (f) => (p0(f).where[1] = '')],
    ['nodes[0].part.src', (f) => (p0(f).src = '')],
    ['edges[0].from', (f) => (f.edges[0].from = '')],
    ['edges[0].to', (f) => (f.edges[0].to = '')],
    ['edges[1].label', (f) => (f.edges[1].label = '')],
  ]
  test.each(empty)('%s', (path, edit) => expect(run(edit)).toEqual([`${path}: 없다`]))
  test('v 는 글 칸이 아니라 정해진 값이다', () => expect(run((f) => (f.v = ''))).toEqual(['v: 정해진 값이 아니다 ("")']))
  test('kind 가 빈 글이면 part · does 는 보지 않는다', () => {
    const f = base()
    f.nodes[2] = { id: 'e', label: 'x', kind: '', part: 5, does: 5 }
    expect(checkDiagramFile(f)).toEqual(['nodes[2].kind: 없다'])
  })
  test('io 원소의 빈 글은 통과', () => expect(run((f) => (p0(f).io = ['', '']))).toEqual([]))
})

describe('검사 순서', () => {
  test('모드 칸 → title → nodes → edges → 모르는 칸', () => {
    const f = base()
    f.zz = 1
    f.v = 3
    f.id = 1
    f.session = 1
    f.sessionKind = 'x'
    f.workspacePath = 1
    f.project = 1
    f.createdAt = 'x'
    f.turnId = 1
    f.reask = 1
    f.via = 'x'
    f.title = 1
    f.nodes[0].id = 1
    f.edges[0].label = 1
    expect(checkDiagramFile(f)).toEqual([
      'v: 정해진 값이 아니다 (3)',
      'id: 글이어야 한다',
      'session: 글이어야 한다',
      'sessionKind: 정해진 값이 아니다 ("x")',
      'workspacePath: 글이어야 한다',
      'project: 글이어야 한다',
      'createdAt: ISO 날짜여야 한다',
      'turnId: 글이어야 한다',
      'reask: 참/거짓이어야 한다',
      'via: 정해진 값이 아니다 ("x")',
      'title: 글이어야 한다',
      'nodes[0].id: 글이어야 한다',
      'edges[0].label: 글이어야 한다',
      'zz: 모르는 칸이다',
    ])
  })
  test('상자 안의 순서: id label kind part does 모르는 칸', () => {
    const f = base()
    f.nodes[3] = { zz: 1, does: 1, part: { is: 1, who: 1, io: 1, me: 1, when: 1, where: 1, src: 1, yy: 1 }, kind: '모드', label: 1, id: 1 }
    f.edges = []
    expect(checkDiagramFile(f)).toEqual([
      'nodes[3].id: 글이어야 한다',
      'nodes[3].label: 글이어야 한다',
      'nodes[3].part.is: 글이어야 한다',
      'nodes[3].part.who: 글이어야 한다',
      'nodes[3].part.io: 배열이어야 한다',
      'nodes[3].part.me: 글이어야 한다',
      'nodes[3].part.when: 글이어야 한다',
      'nodes[3].part.where: 배열이어야 한다',
      'nodes[3].part.src: 글이어야 한다',
      'nodes[3].part.yy: 모르는 칸이다',
      'nodes[3].does: 부품이 아닌 상자에만 쓴다',
      'nodes[3].zz: 모르는 칸이다',
    ])
  })
  test('여러 상자 · 여러 화살표는 차례로', () => {
    const f = base()
    f.nodes[1].label = 1
    f.nodes[2].label = 1
    f.edges[0].label = 1
    f.edges[1].from = 5
    expect(checkDiagramFile(f)).toEqual(['nodes[1].label: 글이어야 한다', 'nodes[2].label: 글이어야 한다', 'edges[0].label: 글이어야 한다', 'edges[1].from: 글이어야 한다'])
  })
  test('규칙 1·4: edges 칸이 없으면 화살표 0개, null 은 모양을 본다(상자 오류가 있어도)', () => {
    const f = base()
    f.nodes[1].label = 1
    delete f.edges
    expect(checkDiagramFile(f)).toEqual(['nodes[1].label: 글이어야 한다'])
    f.edges = null
    expect(checkDiagramFile(f)).toEqual(['nodes[1].label: 글이어야 한다', 'edges: 배열이어야 한다'])
  })
  test('규칙 3: 모르는 맨 위 칸은 edges 검사 뒤 맨 끝', () => {
    const f = base()
    f.zz = 1
    f.edges[0].to = 5
    f.edges = [...f.edges, 'x']
    expect(checkDiagramFile(f)).toEqual(['edges[0].to: 글이어야 한다', 'edges[3]: 객체여야 한다', 'zz: 모르는 칸이다'])
  })
  test('화살표 id 가 둘 다 틀리면 from 먼저', () => {
    const f = base()
    f.edges[1] = { from: 'x', to: 'y' }
    f.edges[2].to = 'z'
    expect(checkDiagramFile(f)).toEqual(['edges[1].from: 없는 노드다 ("x")', 'edges[1].to: 없는 노드다 ("y")', 'edges[2].to: 없는 노드다 ("z")'])
  })
})

test('v1 그림은 계속 읽고 v1에 terms를 더하면 거절한다', () => {
  const f = caseFile('valid-base')
  expect(checkDiagramFile(f)).toEqual([])
  expect(checkDiagramFile({ ...f, terms: [] })).toEqual(['terms: 모르는 칸이다'])
})
