import { describe, expect, test } from 'vitest'
import { cardKey, decideCard, type StoredCard } from './cards'
import type { DiagramNode, Kind, PartCard } from './types'

const node = (kind: Kind, partExtra: Partial<PartCard> = {}): DiagramNode => ({
  id: 'n',
  label: 'lint.py',
  kind,
  part: { is: 'x', src: 'y', ...partExtra },
})
const part = (extra: Partial<PartCard>): PartCard => ({ is: 'x', ...extra })
const card = (extra: Partial<PartCard>): StoredCard => ({ ...part(extra), kind: '스크립트', label: 'l', from: 'd' })

describe('decideCard', () => {
  test.each([
    ['src replaces guess', { guess: true as const }, { src: 'x' }, 'replace'],
    ['guess never replaces src', { src: 'x' }, { guess: true as const }, 'keep'],
    ['src replaces src (latest wins)', { src: 'a' }, { src: 'b' }, 'replace'],
    ['guess replaces guess (latest wins)', { guess: true as const }, { guess: true as const }, 'replace'],
    ['neither src nor guess: latest wins', {}, {}, 'replace'],
    ['guess incoming, old has neither: replace', {}, { guess: true as const }, 'replace'],
    ['src old with empty src string is no source: replace', { src: '' }, { guess: true as const }, 'replace'],
  ])('%s', (_, old, inc, want) => expect(decideCard(card(old), part(inc))).toBe(want))
  test('first card is stored', () => expect(decideCard(undefined, part({ guess: true }))).toBe('replace'))
})

describe('cardKey', () => {
  test('scope: global kinds and ~ paths are global, others are per project', () => {
    expect(cardKey({ project: 'p' }, node('스크립트', { where: ['~/.claude/hooks', 'lint.py'] }))).toBe('global:lint.py')
    expect(cardKey({ project: 'p' }, node('스크립트', { where: ['repo', 'x.py'] }))).toBe('p:lint.py')
    expect(cardKey({ project: 'p' }, node('스킬'))).toBe('global:lint.py')
    expect(cardKey({ project: 'p' }, { id: 'd', label: '판단', kind: '판단' })).toBeNull()
  })
  test.each(['MCP 도구', '스킬', '훅', '모드', '에이전트'] as const)('global kind %s', (k) =>
    expect(cardKey({ project: 'p' }, node(k))).toBe('global:lint.py'))
  test.each(['스크립트', '파일', '도구', '시험'] as const)('project kind %s', (k) =>
    expect(cardKey({ project: 'p' }, node(k))).toBe('p:lint.py'))
  test('only where[0] decides the ~ scope', () =>
    expect(cardKey({ project: 'p' }, node('파일', { where: ['repo', '~/x'] }))).toBe('p:lint.py'))
  test('where starting with ~ in the middle of the text is not global', () =>
    expect(cardKey({ project: 'p' }, node('파일', { where: ['a~b'] }))).toBe('p:lint.py'))
  test('empty where is per project', () => expect(cardKey({ project: 'p' }, node('파일', { where: [] }))).toBe('p:lint.py'))
  test('part.key wins over label', () => expect(cardKey({ project: 'p' }, node('파일', { key: 'k' }))).toBe('p:k'))
  test('empty part.key is still used (?? not ||)', () => expect(cardKey({ project: 'p' }, node('파일', { key: '' }))).toBe('p:'))
  test('part kind without part has no card', () =>
    expect(cardKey({ project: 'p' }, { id: 'n', label: 'a', kind: '스킬' })).toBeNull())
  test.each(['단계', '판단', '결과'] as const)('non-part kind %s with a part object has no card', (k) =>
    expect(cardKey({ project: 'p' }, { id: 'n', label: 'a', kind: k, part: { is: 'x' } })).toBeNull())
})
