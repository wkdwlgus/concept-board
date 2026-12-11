import { describe, expect, test } from 'vitest'
import cases from '../../../format/fixtures/cases.json' with { type: 'json' }
import { emptyBoard, ingest, type Board } from './board'
import type { DiagramFile, DiagramNode } from './types'
import { norm, type FocusView } from './focus'
import { buildPage, buildView, PAGE_BYTES } from './view'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const base = (): DiagramFile => structuredClone(cases.cases.find((c) => c.name === 'valid-base')!.file) as any
const DAY = 86_400_000
const NOW = Date.parse('2026-12-02T00:00:00.000Z')
const at = (daysAgo: number, extraMs = 0) => new Date(NOW - daysAgo * DAY + extraMs).toISOString()
const n = (id: string, label: string, kind: DiagramNode['kind'], part?: DiagramNode['part']): DiagramNode => ({ id, label, kind, part })
const d = (o: Partial<DiagramFile> & { id: string }): DiagramFile => ({ ...base(), nodes: [n('s', '단계', '단계')], edges: [], ...o })
const boardOf = (...files: DiagramFile[]): Board => files.reduce(ingest, emptyBoard())
const view = (board: Board, rejected: { name: string; errors: string[] }[] = []) => buildView(board, rejected, NOW)

describe('buildView', () => {
  describe('focus', () => {
    const W = 'C:\\w\\a'
    const fv = (o: Partial<FocusView>): FocusView => ({ main: null, focus: null, label: () => null, fresh: () => false, ...o })
    const board = () => boardOf(
      d({ id: 'a1', session: 'A', workspacePath: W, turnId: 'TA', createdAt: at(1) }),
      d({ id: 'a2', session: 'A', workspacePath: W, turnId: 'TA', createdAt: at(1, 1) }),
      d({ id: 'b1', session: 'B', workspacePath: 'C:\\w\\b', turnId: 'TB', createdAt: at(0) }),
    )
    test('now is the newest turn of the main workspace, not the newest overall', () => {
      expect(buildView(board(), [], NOW, fv({ main: norm(W), focus: 'w:a' }))).toMatchObject({ now: ['a1', 'a2'], focus: 'w:a' })
      expect(buildView(board(), [], NOW, fv({})).now).toEqual(['b1'])
    })
    test('sessions carry the Orca label (or their own name) and the fresh mark', () => {
      const v = buildView(board(), [], NOW, fv({ label: (p) => (p === W ? 'proj · A 이름' : null), fresh: (p) => p !== W }))
      expect(v.sessions.map((s) => [s.name, s.label, s.fresh])).toEqual([['B', 'B', true], ['A', 'proj · A 이름', false]])
    })
  })

  test('empty board gives empty groups', () => {
    const v = view(emptyBoard())
    expect(v).toEqual({ diagrams: {}, cards: {}, nodeKeys: {}, usage: {}, total: 0, now: [], focus: null, hard: { n: 0, items: [], next: null }, sessions: [], parts: [], rejected: [] })
  })

  test('now is the latest turn with its pages', () => {
    const v = view(boardOf(
      d({ id: 'a', session: 's1', turnId: 'T1', createdAt: at(1) }),
      d({ id: 'c', session: 's2', turnId: 'T2', createdAt: at(0, -2000) }),
      d({ id: 'b', session: 's2', turnId: 'T2', createdAt: at(0, -3000) }),
      d({ id: 'e', session: 's2', turnId: 'T2', createdAt: at(0, -1000) }),
    ))
    expect(v.now).toEqual(['b', 'c', 'e'])
  })

  test('equal createdAt is broken by id', () => {
    const t = at(0)
    const v = view(boardOf(d({ id: 'y', turnId: 'T1', createdAt: t }), d({ id: 'x', turnId: 'T1', createdAt: t })))
    expect(v.now).toEqual(['x', 'y'])
    // 가장 최근 = createdAt 같으면 id 가 큰 쪽의 턴.
    const w = view(boardOf(d({ id: 'a', turnId: 'T1', createdAt: t }), d({ id: 'b', turnId: 'T2', createdAt: t })))
    expect(w.now).toEqual(['b'])
  })

  test('createdAt is compared as a time, not as text (fraction digits vary)', () => {
    const order = (times: string[]) => view(boardOf(...times.map((t, i) => d({ id: `i${i}`, reask: true, createdAt: t })))).hard.items.map((r) => r.createdAt)
    // 문자열로는 '45Z' > '45.5Z' 지만 실제는 45.5 가 더 늦다. hard 는 최신 먼저.
    expect(order(['2026-12-01T00:00:45Z', '2026-12-01T00:00:45.5Z'])).toEqual(['2026-12-01T00:00:45.5Z', '2026-12-01T00:00:45Z'])
    expect(order(['2026-12-01T00:00:45.5Z', '2026-12-01T00:00:45.51Z'])).toEqual(['2026-12-01T00:00:45.51Z', '2026-12-01T00:00:45.5Z'])
    // '.5Z' 와 '.50Z' 는 같은 시각이라 id 로 갈린다(최신 먼저 = id 큰 쪽 먼저).
    const same = view(boardOf(d({ id: 'a', reask: true, createdAt: '2026-12-01T00:00:45.5Z' }), d({ id: 'b', reask: true, createdAt: '2026-12-01T00:00:45.50Z' })))
    expect(same.hard.items.map((r) => r.id)).toEqual(['b', 'a'])
  })

  test('now and stale use the numeric time too', () => {
    const v = view(boardOf(
      d({ id: 'a', session: 's', turnId: 'T1', createdAt: '2026-12-01T00:00:45Z' }),
      d({ id: 'b', session: 's', turnId: 'T2', createdAt: '2026-12-01T00:00:45.5Z' }),
    ))
    expect(v.now).toEqual(['b'])
    expect(v.sessions[0].items.map((i) => i.id)).toEqual(['b', 'a'])
  })

  test('hard collects reask newest first', () => {
    const t = at(0)
    const v = view(boardOf(
      d({ id: 'old', reask: true, createdAt: at(2) }),
      d({ id: 'no', reask: false, createdAt: at(1) }),
      d({ id: 'a', reask: true, createdAt: t }),
      d({ id: 'b', reask: true, createdAt: t, via: 'fallback', session: 'z', title: '제목' }),
    ))
    expect(v.hard.items.map((r) => r.id)).toEqual(['b', 'a', 'old'])
    expect(v.hard.items[0]).toEqual({ id: 'b', title: '제목', session: 'z', createdAt: t, reask: true, via: 'fallback' })
    expect(v.hard).toMatchObject({ n: 3, next: null })
  })

  test('sessions are newest first and stale after 7 days', () => {
    const v = view(boardOf(
      d({ id: 'o', session: 'old', turnId: 'T0', createdAt: at(8) }),
      d({ id: 'm', session: 'mid', turnId: 'T1', createdAt: at(6) }),
      d({ id: 'n1', session: 'new', turnId: 'T2', createdAt: at(1) }),
      d({ id: 'n2', session: 'new', turnId: 'T3', createdAt: at(3) }),
    ))
    // 처음 펼쳐 두는 가장 최근 세션만 그림을 싣고, 나머지는 수와 다음 자리(0)만
    expect(v.sessions.map((s) => [s.name, s.stale, s.n, s.items.map((i) => i.id), s.next])).toEqual([
      ['new', false, 2, ['n1', 'n2'], null],
      ['mid', false, 1, [], 0],
      ['old', true, 1, [], 0],
    ])
    expect(Object.keys(v.diagrams).sort()).toEqual(['n1', 'n2'])
  })

  test('stale is judged by the newest diagram of the session, strictly over 7 days', () => {
    const v = view(boardOf(
      d({ id: 'a', session: 'mixed', createdAt: at(30) }),
      d({ id: 'b', session: 'mixed', createdAt: at(1) }),
      d({ id: 'c', session: 'exact', createdAt: at(7) }),
      d({ id: 'e', session: 'over', createdAt: at(7, -1) }),
    ))
    const stale = Object.fromEntries(v.sessions.map((s) => [s.name, s.stale]))
    expect(stale).toEqual({ mixed: false, exact: false, over: true })
  })

  test('sessions with equal newest time order by name', () => {
    const t = at(1)
    const v = view(boardOf(d({ id: 'a', session: 'b', createdAt: t }), d({ id: 'b', session: 'a', createdAt: t })))
    expect(v.sessions.map((s) => s.name)).toEqual(['a', 'b'])
  })

  test('usage counts diagrams per card', () => {
    const part = { key: 'k', is: '무엇' }
    const v = view(boardOf(
      d({ id: 'b', createdAt: at(1), nodes: [n('p', 'k', '스킬', part)] }),
      d({ id: 'a', createdAt: at(2), nodes: [n('p', 'k', '스킬', part)] }),
    ))
    expect(v.usage['global:k']).toEqual({ n: 2, refs: [{ id: 'b', title: base().title }, { id: 'a', title: base().title }], sib: [] })
  })

  test('usage lists a diagram once even when it has the key twice', () => {
    const part = { key: 'k', is: '무엇' }
    const v = view(boardOf(d({ id: 'a', nodes: [n('p1', 'k', '스킬', part), n('p2', 'k', '스킬', part)] })))
    expect(v.usage['global:k'].n).toBe(1)
  })

  test('nodeKeys follow node order with null for non-parts', () => {
    const v = view(boardOf(d({
      id: 'a',
      project: 'proj',
      nodes: [n('1', '입력', '단계'), n('2', 'run.py', '스크립트', { is: '실행' }), n('3', '판단', '판단'), n('4', 'x', '스킬', { key: 'kk', is: 'i' })],
    })))
    expect(v.nodeKeys['a']).toEqual([null, 'proj:run.py', null, 'global:kk'])
  })

  test('parts follow PART_KINDS order, labels in Korean order, empty kinds omitted', () => {
    const v = view(boardOf(d({
      id: 'a',
      project: 'p',
      nodes: [
        n('1', '나', '스킬', { key: 'n', is: 'i' }),
        n('2', 'run.py', '스크립트', { is: 'i' }),
        n('3', '가', '스킬', { key: 'g', is: 'i' }),
        n('4', 'sub', '에이전트', { key: 'sub', is: 'i' }),
        n('5', '다', '스킬', { key: 'd', is: 'i' }),
      ],
    })))
    expect(v.parts).toEqual([
      { kind: '스킬', n: 3 },
      { kind: '스크립트', n: 1 },
      { kind: '에이전트', n: 1 },
    ])
    expect(buildPage(v as never, 'p:스킬', 0).keys).toEqual(['global:g', 'global:n', 'global:d'])
  })

  test('loaded diagrams come with their cards and rejected is untouched', () => {
    const b = boardOf(d({ id: 'a', nodes: [n('1', 'k', '스킬', { key: 'k', is: 'i' })] }))
    const rejected = [{ name: 'bad.json', errors: ['x'] }]
    const v = view(b, rejected)
    expect(v.diagrams).toEqual(b.diagrams)
    expect(v.cards).toEqual(b.cards)
    expect(v.rejected).toBe(rejected)
  })

  test('same place lists the other parts under the same parent folder', () => {
    const at2 = (label: string, where: string[]) => n(label, label, '파일', { is: 'i', where })
    const v = view(boardOf(d({ id: 'a', project: 'p', nodes: [at2('a.ts', ['src', 'a.ts']), at2('b.ts', ['src', 'b.ts']), at2('c.ts', ['lib', 'c.ts'])] })))
    expect(v.usage['p:a.ts'].sib).toEqual(['b.ts'])
    expect(v.usage['p:c.ts'].sib).toEqual([])
  })
})

describe('thousands of diagrams (board.get · board.page answers are capped at 1 MiB)', () => {
  const MiB = 1024 * 1024
  const size = (v: unknown) => Buffer.byteLength(JSON.stringify(v))
  // 칸을 모두 한도까지 채운 가장 큰 그림(상자 10개, 화살표 20개)
  const ko = (k: number) => '가'.repeat(k)
  const fat = (i: number, session: string, reask: boolean): DiagramFile => ({
    ...base(),
    id: `t-${i}-1`,
    turnId: `t-${i}`,
    session,
    reask,
    createdAt: new Date(NOW - i * 60_000).toISOString(),
    title: ko(40),
    nodes: Array.from({ length: 10 }, (_, j) =>
      n(`n${j}`, ko(20), '파일', { key: `${i % 300}-${j}`, is: ko(200), who: ko(200), io: [ko(200), ko(200)], me: ko(200), when: ko(200), where: Array.from({ length: 6 }, () => ko(60)), src: ko(200) }),
    ),
    edges: Array.from({ length: 20 }, (_, j) => ({ from: `n${j % 10}`, to: `n${(j + 1) % 10}`, label: ko(12) })),
  })
  const N = 3000
  const board = boardOf(...Array.from({ length: N }, (_, i) => fat(i, `s${i % 7}`, i % 3 === 0)))

  test('board.get stays under 1 MiB and says how many there are', () => {
    const v = view(board)
    expect(size(v)).toBeLessThan(MiB)
    expect(v.total).toBe(N)
    expect(v.hard.n).toBe(1000)
    expect(v.sessions.reduce((a, s) => a + s.n, 0)).toBe(N)
  })

  test('walking every page of every group reaches every diagram and card, each page under 1 MiB', () => {
    const v = view(board)
    const walk = (group: string, field: 'items' | 'keys') => {
      const got: string[] = []
      for (let next: number | null = 0; next !== null; ) {
        const page = buildPage(board, group, next)
        expect(size(page)).toBeLessThan(MiB)
        expect(size(page)).toBeLessThan(PAGE_BYTES + 200 * 1024)
        got.push(...(field === 'items' ? page.items.map((r) => r.id) : page.keys))
        for (const r of page.items) expect(page.diagrams[r.id]).toBeDefined()
        next = page.next
      }
      return got
    }
    const seen = v.sessions.flatMap((s) => walk(`s:${s.name}`, 'items'))
    expect(new Set(seen).size).toBe(N)
    expect(walk('hard', 'items')).toHaveLength(1000)
    expect(v.parts).toEqual([{ kind: '파일', n: 3000 }])
    expect(new Set(walk('p:파일', 'keys')).size).toBe(3000)
  }, 120_000) // 약 200쪽을 다 걷는다(한 쪽 10~20ms)
})

describe('buildPage', () => {
  const b = boardOf(
    d({ id: 'a', session: 's', reask: true, createdAt: at(2), nodes: [n('1', 'k', '스킬', { key: 'k', is: 'i' })] }),
    d({ id: 'b', session: 's', createdAt: at(1) }),
    d({ id: 'c', session: 't', createdAt: at(0) }),
  )
  test('a session page is newest first with its diagrams and their cards', () => {
    const p = buildPage(b, 's:s', 0)
    expect(p.items.map((r) => r.id)).toEqual(['b', 'a'])
    expect(Object.keys(p.diagrams).sort()).toEqual(['a', 'b'])
    expect(p.cards['global:k']).toBeDefined()
    expect(p.usage['global:k'].n).toBe(1)
    expect(p.next).toBeNull()
    expect(buildPage(b, 's:s', 1).items.map((r) => r.id)).toEqual(['a'])
  })
  test('hard, one diagram by id, and unknown groups', () => {
    expect(buildPage(b, 'hard', 0).items.map((r) => r.id)).toEqual(['a'])
    expect(buildPage(b, 'd:c', 0).items.map((r) => r.id)).toEqual(['c'])
    expect(buildPage(b, 'd:nope', 0)).toMatchObject({ items: [], keys: [], next: null })
    expect(buildPage(b, 'd:toString', 0).items).toEqual([])
    expect(buildPage(b, 'zzz', 0)).toMatchObject({ items: [], keys: [], next: null })
  })
  test('a page stops at 24 diagrams', () => {
    const many = boardOf(...Array.from({ length: 30 }, (_, i) => d({ id: `x${i}`, session: 'm', createdAt: at(0, -i * 1000) })))
    const p = buildPage(many, 's:m', 0)
    expect(p.items).toHaveLength(24)
    expect(p.next).toBe(24)
    expect(buildPage(many, 's:m', 24).items).toHaveLength(6)
  })
})

test('용어는 세션을 넘어 최신 뜻과 출처를 한 쪽씩 보여 준다', () => {
  const earlier = d({ id: 'a', session: '전 세션', v: 2, createdAt: at(8),
    terms: [{ term: ' PreToolUse ', means: '이전 뜻' }, { term: 'SessionStart', means: '세션 시작 훅' }] })
  const recent = d({ id: 'b', session: '새 세션', v: 2, createdAt: at(1), title: '플러그인 구성',
    terms: [{ term: 'PreToolUse', means: '도구 호출 전 훅' }] })
  const board = boardOf(recent, earlier)
  expect(buildPage(board, 'terms', 0)).toMatchObject({
    diagrams: {}, next: null, terms: [
      { term: 'PreToolUse', means: '도구 호출 전 훅', source: { id: 'b', title: '플러그인 구성' } },
      { term: 'SessionStart', means: '세션 시작 훅', source: { id: 'a' } },
    ],
  })
  expect(buildPage(board, 'terms', 1).terms?.map((x) => x.term)).toEqual(['SessionStart'])
  expect(buildPage(board, 'd:a', 0).diagrams.a).toBeDefined()
})
