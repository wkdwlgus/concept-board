// 그림 형식 v1 (docs/format-v2.md 3·4절). Node API 와 claude-code import 금지: 모드 엔진이 Node 없이 읽는다.

const NON_PART_KINDS = ['단계', '판단', '결과'] as const
const PART_KIND_LIST = ['MCP 도구', '스킬', '훅', '모드', '스크립트', '파일', '도구', '시험', '에이전트'] as const

export type PartKind = (typeof PART_KIND_LIST)[number]
export type Kind = (typeof NON_PART_KINDS)[number] | PartKind

export const PART_KINDS: readonly PartKind[] = PART_KIND_LIST
export const ALL_KINDS: readonly Kind[] = [...NON_PART_KINDS, ...PART_KIND_LIST]

export type DiagramPart = {
  key?: string
  is: string
  who?: string
  io?: [string, string]
  me?: string
  when?: string
  where?: string[]
  src?: string
  guess?: true
}
export type DiagramNode = { id: string; label: string; kind: Kind; part?: DiagramPart; does?: string }
export type DiagramEdge = { from: string; to: string; label?: string }
export type DiagramTerm = { term: string; means: string }
export type DiagramInput = { title: string; nodes: DiagramNode[]; edges: DiagramEdge[]; terms?: DiagramTerm[] }
export type DiagramMeta = {
  id: string
  session: string
  sessionKind: 'workspace' | 'bot'
  workspacePath: string
  project: string
  createdAt: string
  turnId: string
  reask: boolean
  via: 'agent' | 'fallback'
}
export type DiagramFile = { v: 2 } & DiagramMeta & DiagramInput

const MAX = {
  title: 40,
  nodes: 10,
  edges: 20,
  id: 12,
  label: 20,
  line: 200,
  key: 60,
  where: 6,
  whereItem: 60,
  edgeLabel: 12,
  terms: 40,
}

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)
const len = (s: string) => [...s].length

// 글 칸 하나를 본다. 통과하면 true. 빈 글은 어느 글 칸이든 "없다" (io 원소만 예외).
function text(errs: string[], path: string, v: unknown, max: number, required: boolean): boolean {
  if (v === undefined) {
    if (required) errs.push(`${path}: 없다`)
    return false
  }
  if (typeof v !== 'string') {
    errs.push(`${path}: 글이어야 한다`)
    return false
  }
  if (v === '') {
    errs.push(`${path}: 없다`)
    return false
  }
  if (len(v) > max) {
    errs.push(`${path}: ${max}자 이하여야 한다 (지금 ${len(v)}자)`)
    return false
  }
  return true
}

function unknownKeys(errs: string[], prefix: string, obj: Record<string, unknown>, known: string[]) {
  for (const k of Object.keys(obj))
    if (!known.includes(k)) errs.push(`${prefix}${k}: 모르는 칸이다`)
}

function checkPart(errs: string[], p: string, part: unknown, kind: string) {
  if (!isObject(part)) {
    errs.push(`${p}: 객체여야 한다`)
    return
  }
  text(errs, `${p}.key`, part.key, MAX.key, false)
  text(errs, `${p}.is`, part.is, MAX.line, true)
  if (part.who === undefined && kind === '모드') errs.push(`${p}.who: 없다 (모드 부품은 필수)`)
  else text(errs, `${p}.who`, part.who, MAX.line, false)
  if (part.io !== undefined) {
    if (!Array.isArray(part.io)) errs.push(`${p}.io: 배열이어야 한다`)
    else if (part.io.length !== 2) errs.push(`${p}.io: [인풋, 아웃풋] 두 칸이어야 한다`)
    else
      part.io.forEach((s, j) => {
        if (typeof s !== 'string') errs.push(`${p}.io[${j}]: 글이어야 한다`)
      })
  }
  text(errs, `${p}.me`, part.me, MAX.line, false)
  text(errs, `${p}.when`, part.when, MAX.line, false)
  if (part.where !== undefined) {
    const w = part.where
    if (!Array.isArray(w)) errs.push(`${p}.where: 배열이어야 한다`)
    else if (w.length < 1 || w.length > MAX.where)
      errs.push(`${p}.where: 1~${MAX.where}칸이어야 한다 (지금 ${w.length}칸)`)
    else w.forEach((s, j) => text(errs, `${p}.where[${j}]`, s, MAX.whereItem, true))
  }
  if ((part.src === undefined) === (part.guess === undefined)) {
    errs.push(`${p}: src 와 guess 중 정확히 하나만 있어야 한다`)
  } else if (part.src !== undefined) {
    // Stryker disable next-line BooleanLiteral: 동등 변이, src 가 undefined 인 경우는 위 분기가 막아 required 값이 쓰이지 않는다
    text(errs, `${p}.src`, part.src, MAX.line, true)
  } else if (part.guess !== true) {
    errs.push(`${p}.guess: 정해진 값이 아니다 (${JSON.stringify(part.guess)})`)
  }
  unknownKeys(errs, `${p}.`, part, ['key', 'is', 'who', 'io', 'me', 'when', 'where', 'src', 'guess'])
}

function checkNode(errs: string[], n: unknown, i: number, ids: Set<string>) {
  const p = `nodes[${i}]`
  if (!isObject(n)) {
    errs.push(`${p}: 객체여야 한다`)
    return
  }
  if (text(errs, `${p}.id`, n.id, MAX.id, true)) {
    const id = n.id as string
    if (ids.has(id)) errs.push(`${p}.id: 겹친다 (${JSON.stringify(id)})`)
    ids.add(id)
  }
  text(errs, `${p}.label`, n.label, MAX.label, true)
  const kind = n.kind
  if (kind === undefined || kind === '') errs.push(`${p}.kind: 없다`)
  else if (typeof kind !== 'string') errs.push(`${p}.kind: 글이어야 한다`)
  else if (!(ALL_KINDS as readonly string[]).includes(kind))
    errs.push(`${p}.kind: 정해진 종류가 아니다 (${JSON.stringify(kind)})`)
  else if ((PART_KINDS as readonly string[]).includes(kind)) {
    if (n.part === undefined) errs.push(`${p}.part: 없다 (부품 종류는 필수)`)
    else checkPart(errs, `${p}.part`, n.part, kind)
    if (n.does !== undefined) errs.push(`${p}.does: 부품이 아닌 상자에만 쓴다`)
  } else {
    if (n.part !== undefined) errs.push(`${p}.part: 부품 종류에만 쓴다`)
    text(errs, `${p}.does`, n.does, MAX.line, false)
  }
  unknownKeys(errs, `${p}.`, n, ['id', 'label', 'kind', 'part', 'does'])
}

function checkEdge(errs: string[], e: unknown, i: number, ids: Set<string> | null) {
  const p = `edges[${i}]`
  if (!isObject(e)) {
    errs.push(`${p}: 객체여야 한다`)
    return
  }
  for (const k of ['from', 'to']) {
    const v = e[k]
    if (v === undefined || v === '') errs.push(`${p}.${k}: 없다`)
    else if (typeof v !== 'string') errs.push(`${p}.${k}: 글이어야 한다`)
    else if (ids && !ids.has(v)) errs.push(`${p}.${k}: 없는 노드다 (${JSON.stringify(v)})`)
  }
  text(errs, `${p}.label`, e.label, MAX.edgeLabel, false)
  unknownKeys(errs, `${p}.`, e, ['from', 'to', 'label'])
}

// 제품명은 모양만 보면 코드 이름과 같으므로 자주 나오는 이름을 뺀다.
const PRODUCTS = new Set(['GitLab', 'GitHub', 'JavaScript', 'TypeScript', 'PowerShell', 'OpenAI', 'ChatGPT', 'macOS', 'VSCode'])
const CODE = /[a-z][A-Z]|[A-Z]{3}[a-z]|[a-zA-Z0-9]_+[a-zA-Z0-9]|\.[a-zA-Z_]|\(\)/
const FILE_OR_DOMAIN = /\.(?:com|org|net|io|dev|md|txt|json|ya?ml|toml|js|jsx|ts|tsx|py|sh|ps1|html|css|exe|log)$/i

function checkTerms(errs: string[], raw: unknown): Set<string> {
  const defined = new Set<string>()
  if (raw === undefined) return defined
  if (!Array.isArray(raw)) {
    errs.push('terms: 배열이어야 한다')
    return defined
  }
  if (raw.length > MAX.terms) {
    errs.push(`terms: ${MAX.terms}개 이하여야 한다 (지금 ${raw.length}개)`)
    return defined
  }
  raw.forEach((entry, i) => {
    const p = `terms[${i}]`
    if (!isObject(entry)) {
      errs.push(`${p}: 객체여야 한다`)
      return
    }
    const term = typeof entry.term === 'string' ? entry.term.trim() : entry.term
    const means = typeof entry.means === 'string' ? entry.means.trim() : entry.means
    const termOk = text(errs, `${p}.term`, term, MAX.key, true)
    const meansOk = text(errs, `${p}.means`, means, MAX.line, true)
    if (termOk && meansOk) {
      if (defined.has(term as string)) errs.push(`${p}.term: 겹친다 (${JSON.stringify(term)})`)
      defined.add(term as string)
    }
    unknownKeys(errs, `${p}.`, entry, ['term', 'means'])
  })
  return defined
}

function checkTermCoverage(errs: string[], nodes: DiagramNode[], defined: Set<string>) {
  const missing = new Set<string>()
  for (const { label, does, part } of nodes) {
    for (const line of [label, does, ...Object.values(part ?? {}).flat()]) {
      // 절대/상대 경로와 URL 은 전체를 잡아 건너뛴다. 끝의 마침표는 문장 부호다.
      for (const token of String(line).matchAll(/[A-Za-z_./\\][A-Za-z0-9_./\\-]*(?::[/\\][A-Za-z0-9_./\\-]*)?(?:\(\))?/g)) {
        const name = token[0].replace(/^\.+|\.+$/g, '')
        if (!/[/\\-]/.test(name) && CODE.test(name) && !FILE_OR_DOMAIN.test(name) && !PRODUCTS.has(name) && !defined.has(name)) {
          missing.add(name)
        }
      }
    }
  }
  for (const name of missing) errs.push(`${name}: 뜻이 없다. terms 에 적어라`)
}

// 모르는 칸(모드가 채우는 칸 포함)은 맨 끝에 적는다.
export function checkDiagramInput(input: unknown): string[] {
  if (!isObject(input)) return ['입력: 객체여야 한다']
  const errs: string[] = []
  text(errs, 'title', input.title, MAX.title, true)

  // 상자에 문제가 있으면(개수 포함) 화살표를 상자 id 와 맞춰 보지 않는다. 공용 사례 duplicate-id 가 그렇게 정한다.
  let ids: Set<string> | null = null
  const nodes = input.nodes
  if (nodes === undefined) errs.push('nodes: 없다')
  else if (!Array.isArray(nodes)) errs.push('nodes: 배열이어야 한다')
  else if (nodes.length < 1 || nodes.length > MAX.nodes)
    errs.push(`nodes: 1~${MAX.nodes}개여야 한다 (지금 ${nodes.length}개)`)
  else {
    const seen = new Set<string>()
    const before = errs.length
    nodes.forEach((n, i) => checkNode(errs, n, i, seen))
    if (errs.length === before) ids = seen
  }

  const edges = input.edges === undefined ? [] : input.edges
  if (!Array.isArray(edges)) errs.push('edges: 배열이어야 한다')
  else if (edges.length > MAX.edges)
    errs.push(`edges: ${MAX.edges}개 이하여야 한다 (지금 ${edges.length}개)`)
  else edges.forEach((e, i) => checkEdge(errs, e, i, ids))

  const defined = checkTerms(errs, input.terms)
  if (ids !== null) checkTermCoverage(errs, nodes as DiagramNode[], defined)
  unknownKeys(errs, '', input, ['title', 'nodes', 'edges', 'terms'])
  return errs
}

export function buildDiagramFile(input: DiagramInput, meta: DiagramMeta): DiagramFile {
  return {
    v: 2,
    id: meta.id,
    session: meta.session,
    sessionKind: meta.sessionKind,
    workspacePath: meta.workspacePath,
    project: meta.project,
    createdAt: meta.createdAt,
    turnId: meta.turnId,
    reask: meta.reask,
    via: meta.via,
    title: input.title,
    nodes: input.nodes,
    edges: input.edges ?? [],
    ...input.terms && { terms: input.terms.map(({ term, means }) => ({ term: term.trim(), means: means.trim() })) },
  }
}

export function diagramFileName(file: Pick<DiagramFile, 'createdAt' | 'id'>): string {
  return `${file.createdAt.replace(/[:.]/g, '-')}_${file.id}.json`
}

const str = (maxLength: number) => ({ type: 'string', minLength: 1, maxLength })

export const DIAGRAM_INPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'nodes'],
  properties: {
    title: str(MAX.title),
    terms: {
      type: 'array',
      maxItems: MAX.terms,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['term', 'means'],
        properties: { term: str(MAX.key), means: str(MAX.line) },
      },
    },
    nodes: {
      type: 'array',
      minItems: 1,
      maxItems: MAX.nodes,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'label', 'kind'],
        properties: {
          id: str(MAX.id),
          label: str(MAX.label),
          kind: { type: 'string', enum: [...ALL_KINDS] },
          does: str(MAX.line),
          part: {
            type: 'object',
            additionalProperties: false,
            required: ['is'],
            properties: {
              key: str(MAX.key),
              is: str(MAX.line),
              who: str(MAX.line),
              io: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'string' } },
              me: str(MAX.line),
              when: str(MAX.line),
              where: { type: 'array', minItems: 1, maxItems: MAX.where, items: str(MAX.whereItem) },
              src: str(MAX.line),
              guess: { type: 'boolean', const: true },
            },
          },
        },
      },
    },
    edges: {
      type: 'array',
      maxItems: MAX.edges,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['from', 'to'],
        properties: {
          // 길이 한도를 두지 않는다: 검사기의 "없는 노드다" 문구가 에이전트에 닿게.
          from: { type: 'string', minLength: 1 },
          to: { type: 'string', minLength: 1 },
          label: str(MAX.edgeLabel),
        },
      },
    },
  },
}
