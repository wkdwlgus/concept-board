import { expect, test } from 'vitest'
import cases from '../../format/fixtures/cases.json' with { type: 'json' }
import { DIAGRAM_INPUT_SCHEMA } from './diagram.ts'
import { modelSchema, toFallbackInput } from './fallback.ts'
import { CLASSIFY_LABELS, fallbackPrompt } from './texts.ts'

const inputOf = (f: any) => ({ title: f.title, nodes: f.nodes, edges: f.edges })
const first = () => structuredClone(inputOf(cases.cases[0].file)) as any

test('marks every part as guess and drops src', () => {
  const raw = JSON.stringify(inputOf(cases.cases[0].file))
  const out = toFallbackInput(raw)!
  expect(out.nodes.some(n => n.part)).toBe(true)
  for (const n of out.nodes) if (n.part) { expect(n.part.guess).toBe(true); expect('src' in n.part).toBe(false) }
})
test('keeps everything else as given', () => {
  const x = first()
  const out = toFallbackInput(JSON.stringify(x))!
  for (const n of x.nodes) if (n.part) { delete n.part.src; n.part.guess = true }
  expect(out).toEqual(x)
})
test('code-fenced JSON is accepted', () => {
  expect(toFallbackInput('```json\n' + JSON.stringify(inputOf(cases.cases[0].file)) + '\n```')).not.toBeNull()
})
test('text around the object is ignored', () => {
  expect(toFallbackInput('여기 그림:\n' + JSON.stringify(inputOf(cases.cases[0].file)) + '\n끝')).not.toBeNull()
})
test('broken JSON → null', () => expect(toFallbackInput('{"title":')).toBeNull())
test('no braces → null', () => expect(toFallbackInput('그림 없음')).toBeNull())
test('invalid diagram → null', () => expect(toFallbackInput(JSON.stringify({ title: 't', nodes: [], edges: [] }))).toBeNull())
test('objects failing the check (missing title, nodes not an array, part not an object) → null without throwing', () => {
  expect(toFallbackInput('{} {')).toBeNull()
  expect(toFallbackInput('[{"a":1}]')).toBeNull()
  expect(toFallbackInput('{"title":"t","nodes":"x","edges":[]}')).toBeNull()
  expect(toFallbackInput('{"title":"t","nodes":[null,1],"edges":[]}')).toBeNull()
  const x = first()
  x.nodes.find((n: any) => n.part).part = 'x'
  expect(toFallbackInput(JSON.stringify(x))).toBeNull()
  x.nodes.find((n: any) => n.part === 'x').part = null
  expect(toFallbackInput(JSON.stringify(x))).toBeNull()
})
test('part on a non-part box is dropped, not the whole picture', () => {
  const x = first()
  const box = x.nodes.find((n: any) => !n.part)
  box.kind = '단계'
  box.part = { is: '엉뚱한 부품', src: 'x.ts' }
  const out = toFallbackInput(JSON.stringify(x))!
  expect(out).not.toBeNull()
  expect('part' in out.nodes[x.nodes.indexOf(box)]).toBe(false)
  expect(out.nodes.filter(n => n.part).every(n => n.part!.guess === true)).toBe(true)
})
test('part on a box with a wrong kind still fails on the kind', () => {
  const x = first()
  x.nodes[0].kind = '없는 종류'
  x.nodes[0].part = { is: '부품' }
  expect(toFallbackInput(JSON.stringify(x))).toBeNull()
})
test('missing edges becomes []', () => {
  const x = first()
  delete x.edges
  expect(toFallbackInput(JSON.stringify(x))!.edges).toEqual([])
})
test('labels map', () => expect(Object.values(CLASSIFY_LABELS)).toEqual(['draw', 'draw', 'none']))
test('prompt carries the answer', () => expect(fallbackPrompt('답 본문 X')).toContain('답 본문 X'))

test('model schema drops what structured outputs reject and turns const into enum', () => {
  const s = {
    type: 'object',
    additionalProperties: false,
    required: ['a'],
    properties: {
      a: { type: 'string', minLength: 1, maxLength: 9, pattern: '^x', default: null },
      b: { type: 'array', minItems: 1, maxItems: 2, items: { type: 'number', minimum: 0, maximum: 5 } },
      c: { anyOf: [{ type: 'boolean', const: true }, { type: 'string', enum: ['p', 'q'] }] },
    },
  }
  expect(modelSchema(s)).toEqual({
    type: 'object',
    additionalProperties: false,
    required: ['a'],
    properties: {
      a: { type: 'string', default: null },
      b: { type: 'array', items: { type: 'number' } },
      c: { anyOf: [{ type: 'boolean', enum: [true] }, { type: 'string', enum: ['p', 'q'] }] },
    },
  })
})
test('model schema of the diagram keeps every object closed and leaves the tool schema alone', () => {
  const before = JSON.stringify(DIAGRAM_INPUT_SCHEMA)
  const out = JSON.stringify(modelSchema(DIAGRAM_INPUT_SCHEMA))
  expect(out).not.toMatch(/minLength|maxLength|minItems|maxItems|"const"/)
  expect(out.match(/"additionalProperties":false/g)).toHaveLength(before.match(/"additionalProperties":false/g)!.length)
  expect(JSON.stringify(DIAGRAM_INPUT_SCHEMA)).toBe(before)
})
