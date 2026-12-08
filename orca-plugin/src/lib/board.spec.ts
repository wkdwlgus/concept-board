import { describe, expect, test } from 'vitest'
import cases from '../../../format/fixtures/cases.json' with { type: 'json' }
import { emptyBoard, ingest } from './board'
import type { DiagramFile, DiagramNode } from './types'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const caseFile = (name: string): DiagramFile => structuredClone(cases.cases.find((c) => c.name === name)!.file) as any
const fileWith = (o: { id: string; via?: 'agent' | 'fallback'; project?: string; node?: DiagramNode; nodes?: DiagramNode[] }): DiagramFile => ({
  ...caseFile('valid-base'),
  id: o.id,
  via: o.via ?? 'agent',
  project: o.project ?? 'p',
  nodes: o.nodes ?? [o.node!],
  edges: [],
})
const n = (id: string, label: string, kind: DiagramNode['kind'], part?: DiagramNode['part']): DiagramNode => ({ id, label, kind, part })

describe('ingest', () => {
  test('real case: fallback guessed the mod tool as an MCP tool, the sourced 모드 card wins', () => {
    const b1 = ingest(emptyBoard(), fileWith({ id: 'a-1', node: n('t', 'submit_diagram', '모드', { key: 'submit_diagram', is: '그림 제출 도구', who: '에이전트', src: '설계 5-2' }) }))
    const b2 = ingest(b1, fileWith({ id: 'b-f', via: 'fallback', node: n('t', 'submit_diagram', 'MCP 도구', { key: 'submit_diagram', is: 'MCP 도구', guess: true }) }))
    expect(b2.cards['global:submit_diagram'].kind).toBe('모드')
    expect(b2.cards['global:submit_diagram'].src).toBe('설계 5-2')
    expect(Object.keys(b2.diagrams)).toEqual(['a-1', 'b-f'])
  })

  test('ingest is idempotent by id', () => {
    const f = caseFile('valid-base')
    const once = ingest(emptyBoard(), f)
    expect(ingest(once, f)).toBe(once)
  })

  test('ids that collide with Object.prototype names are new ids', () => {
    const f = { ...caseFile('valid-base'), id: 'toString' }
    expect(Object.keys(ingest(emptyBoard(), f).diagrams)).toEqual(['toString'])
  })

  test('stores the diagram and a card with kind, label and from', () => {
    const f = fileWith({ id: 'a', node: n('x', 'foo', '스킬', { is: 'i', src: 's' }) })
    const b = ingest(emptyBoard(), f)
    expect(b.diagrams).toEqual({ a: f })
    expect(b.cards).toEqual({ 'global:foo': { is: 'i', src: 's', kind: '스킬', label: 'foo', from: 'a' } })
  })

  test('a replaced card is whole: kind, label, from and fields all come from the new node', () => {
    const b1 = ingest(emptyBoard(), fileWith({ id: 'a', node: n('x', 'old', '스크립트', { key: 'k', is: 'old is', who: 'w', me: 'm', guess: true }) }))
    const b2 = ingest(b1, fileWith({ id: 'b', node: n('x', 'new', '파일', { key: 'k', is: 'new is', src: 's' }) }))
    expect(b2.cards['p:k']).toEqual({ key: 'k', is: 'new is', src: 's', kind: '파일', label: 'new', from: 'b' })
  })

  test('a kept card stays untouched (kind, label, from)', () => {
    const b1 = ingest(emptyBoard(), fileWith({ id: 'a', node: n('x', 'old', '스크립트', { key: 'k', is: 'old is', src: 's' }) }))
    const b2 = ingest(b1, fileWith({ id: 'b', node: n('x', 'new', '파일', { key: 'k', is: 'new is', guess: true }) }))
    expect(b2.cards['p:k']).toEqual({ key: 'k', is: 'old is', src: 's', kind: '스크립트', label: 'old', from: 'a' })
    expect(Object.keys(b2.diagrams)).toEqual(['a', 'b'])
  })

  test('same key in different projects stays separate; global kinds are shared', () => {
    const b1 = ingest(emptyBoard(), fileWith({ id: 'a', project: 'p1', nodes: [n('x', 'f', '파일', { is: '1', src: 's' }), n('y', 'g', '스킬', { is: '1', src: 's' })] }))
    const b2 = ingest(b1, fileWith({ id: 'b', project: 'p2', nodes: [n('x', 'f', '파일', { is: '2', src: 's' }), n('y', 'g', '스킬', { is: '2', src: 's' })] }))
    expect(Object.keys(b2.cards).sort()).toEqual(['global:g', 'p1:f', 'p2:f'])
    expect(b2.cards['p1:f'].is).toBe('1')
    expect(b2.cards['p2:f'].is).toBe('2')
    expect(b2.cards['global:g'].is).toBe('2')
  })

  test('nodes without a card (non-part kinds) leave cards alone', () => {
    const b = ingest(emptyBoard(), fileWith({ id: 'a', node: n('x', '판단', '판단') }))
    expect(b.cards).toEqual({})
    expect(Object.keys(b.diagrams)).toEqual(['a'])
  })

  test('within one file, later nodes with the same key follow the same rule', () => {
    const b = ingest(emptyBoard(), fileWith({ id: 'a', nodes: [n('x', 'f', '파일', { is: '1', src: 's' }), n('y', 'f', '파일', { is: '2', guess: true }), n('z', 'f', '파일', { is: '3', src: 't' })] }))
    expect(b.cards['p:f'].is).toBe('3')
  })

  test('input board is never mutated', () => {
    const b1 = ingest(emptyBoard(), fileWith({ id: 'a', node: n('x', 'f', '파일', { is: '1', guess: true }) }))
    const snapshot = structuredClone(b1)
    const b2 = ingest(b1, fileWith({ id: 'b', nodes: [n('x', 'f', '파일', { is: '2', src: 's' }), n('y', 'g', '파일', { is: '3', src: 's' })] }))
    expect(b1).toEqual(snapshot)
    expect(b2).not.toBe(b1)
    expect(b2.diagrams).not.toBe(b1.diagrams)
    expect(b2.cards).not.toBe(b1.cards)
  })

  test('emptyBoard returns a fresh object each time', () => {
    expect(emptyBoard()).toEqual({ diagrams: {}, cards: {} })
    expect(emptyBoard()).not.toBe(emptyBoard())
  })
})
