// 그림 파일 형식 v1·v2 검사 (docs/format-v2.md 4절).
import { PART_KINDS } from './types'

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const json = (v: unknown) => JSON.stringify(v)
const len = (s: string) => [...s].length // 코드 포인트로 센다
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
const KINDS: readonly unknown[] = [...PART_KINDS, '단계', '판단', '결과']

/** 글 칸. 빈 글은 없는 것으로 본다. max 가 있으면 max자까지. 오류 없이 쓸 만한 글이면 true(글이면서 길이로 실패하면 false). */
function text(e: string[], path: string, v: unknown, max = Infinity): boolean {
  if (v === undefined) e.push(`${path}: 없다`)
  else if (typeof v !== 'string') e.push(`${path}: 글이어야 한다`)
  else if (len(v) === 0) e.push(`${path}: 없다`)
  else if (len(v) > max) e.push(`${path}: ${max}자 이하여야 한다 (지금 ${len(v)}자)`)
  else return true
  return false
}

const choice = (e: string[], path: string, v: unknown, allowed: readonly unknown[]) => {
  if (v === undefined || v === '') e.push(`${path}: 없다`)
  else if (!allowed.includes(v)) e.push(`${path}: 정해진 값이 아니다 (${json(v)})`)
}

const unknownKeys = (e: string[], prefix: string, o: Obj, known: string[]) => {
  for (const k of Object.keys(o)) if (!known.includes(k)) e.push(`${prefix ? `${prefix}.${k}` : k}: 모르는 칸이다`)
}

function checkPart(e: string[], p: string, c: unknown, isMod: boolean, fallback: boolean) {
  if (!isObj(c)) return void e.push(`${p}: 객체여야 한다`)
  if (c.key !== undefined) text(e, `${p}.key`, c.key, 60)
  text(e, `${p}.is`, c.is, 200)
  if (c.who !== undefined) text(e, `${p}.who`, c.who, 200)
  else if (isMod) e.push(`${p}.who: 없다 (모드 부품은 필수)`)
  if (c.io !== undefined) {
    if (!Array.isArray(c.io)) e.push(`${p}.io: 배열이어야 한다`)
    else if (c.io.length !== 2) e.push(`${p}.io: [인풋, 아웃풋] 두 칸이어야 한다`)
    else c.io.forEach((x, j) => typeof x === 'string' || e.push(`${p}.io[${j}]: 글이어야 한다`))
  }
  if (c.me !== undefined) text(e, `${p}.me`, c.me, 200)
  if (c.when !== undefined) text(e, `${p}.when`, c.when, 200)
  if (c.where !== undefined) {
    if (!Array.isArray(c.where)) e.push(`${p}.where: 배열이어야 한다`)
    else if (c.where.length < 1 || c.where.length > 6) e.push(`${p}.where: 1~6칸이어야 한다 (지금 ${c.where.length}칸)`)
    else c.where.forEach((x, j) => text(e, `${p}.where[${j}]`, x, 60))
  }
  const hasSrc = c.src !== undefined
  const hasGuess = c.guess !== undefined
  if (hasSrc === hasGuess) e.push(`${p}: src 와 guess 중 정확히 하나만 있어야 한다`)
  if (hasSrc) {
    text(e, `${p}.src`, c.src, 200)
    if (fallback) e.push(`${p}.src: 대신 그린 그림에는 쓸 수 없다`)
  }
  if (hasGuess && c.guess !== true) e.push(`${p}.guess: 정해진 값이 아니다 (${json(c.guess)})`)
  unknownKeys(e, p, c, ['key', 'is', 'who', 'io', 'me', 'when', 'where', 'src', 'guess'])
}

function checkNode(e: string[], i: number, n: unknown, seen: Set<string>, fallback: boolean) {
  const p = `nodes[${i}]`
  if (!isObj(n)) return void e.push(`${p}: 객체여야 한다`)
  if (text(e, `${p}.id`, n.id, 12)) {
    if (seen.has(n.id as string)) e.push(`${p}.id: 겹친다 (${json(n.id)})`)
    seen.add(n.id as string)
  }
  text(e, `${p}.label`, n.label, 20)
  if (n.kind === undefined || n.kind === '') e.push(`${p}.kind: 없다`)
  else if (!KINDS.includes(n.kind)) e.push(`${p}.kind: 정해진 종류가 아니다 (${json(n.kind)})`)
  else if ((PART_KINDS as readonly unknown[]).includes(n.kind)) {
    if (n.part === undefined) e.push(`${p}.part: 없다 (부품 종류는 필수)`)
    else checkPart(e, `${p}.part`, n.part, n.kind === '모드', fallback)
    if (n.does !== undefined) e.push(`${p}.does: 부품이 아닌 상자에만 쓴다`)
  } else {
    if (n.part !== undefined) e.push(`${p}.part: 부품 종류에만 쓴다`)
    if (n.does !== undefined) text(e, `${p}.does`, n.does, 200)
  }
  unknownKeys(e, p, n, ['id', 'label', 'kind', 'part', 'does'])
}

function checkEdge(e: string[], i: number, x: unknown, ids: Set<string> | null) {
  const p = `edges[${i}]`
  if (!isObj(x)) return void e.push(`${p}: 객체여야 한다`)
  for (const k of ['from', 'to']) {
    if (text(e, `${p}.${k}`, x[k]) && ids && !ids.has(x[k] as string)) e.push(`${p}.${k}: 없는 노드다 (${json(x[k])})`)
  }
  if (x.label !== undefined) text(e, `${p}.label`, x.label, 12)
  unknownKeys(e, p, x, ['from', 'to', 'label'])
}

function checkTerms(e: string[], raw: unknown) {
  if (!Array.isArray(raw)) return void e.push('terms: 배열이어야 한다')
  if (raw.length > 40) return void e.push(`terms: 40개 이하여야 한다 (지금 ${raw.length}개)`)
  const seen = new Set<string>()
  raw.forEach((entry, i) => {
    const p = `terms[${i}]`
    if (!isObj(entry)) return void e.push(`${p}: 객체여야 한다`)
    const term = typeof entry.term === 'string' ? entry.term.trim() : entry.term
    const means = typeof entry.means === 'string' ? entry.means.trim() : entry.means
    const termOk = text(e, `${p}.term`, term, 60)
    const meansOk = text(e, `${p}.means`, means, 200)
    if (termOk && meansOk) {
      if (seen.has(term as string)) e.push(`${p}.term: 겹친다 (${json(term)})`)
      seen.add(term as string)
    }
    unknownKeys(e, p, entry, ['term', 'means'])
  })
}

/** 틀린 곳을 `<경로>: <문제>` 한 줄씩 돌려준다. 통과면 빈 배열. */
export function checkDiagramFile(raw: unknown): string[] {
  if (!isObj(raw)) return ['입력: 객체여야 한다']
  const f = raw
  const e: string[] = []

  if (f.v === undefined) e.push('v: 없다')
  else if (f.v !== 1 && f.v !== 2) e.push(`v: 정해진 값이 아니다 (${json(f.v)})`)
  text(e, 'id', f.id)
  text(e, 'session', f.session)
  choice(e, 'sessionKind', f.sessionKind, ['workspace', 'bot'])
  text(e, 'workspacePath', f.workspacePath)
  text(e, 'project', f.project)
  if (text(e, 'createdAt', f.createdAt) && !(ISO.test(f.createdAt as string) && !isNaN(Date.parse(f.createdAt as string)))) e.push('createdAt: ISO 날짜여야 한다')
  text(e, 'turnId', f.turnId)
  if (f.reask === undefined) e.push('reask: 없다')
  else if (typeof f.reask !== 'boolean') e.push('reask: 참/거짓이어야 한다')
  choice(e, 'via', f.via, ['agent', 'fallback'])
  text(e, 'title', f.title, 40)

  // 상자에 틀린 곳이 하나라도 있으면 id 를 믿을 수 없어 화살표가 가리키는 곳은 보지 않는다(cases.json duplicate-id).
  let ids: Set<string> | null = null
  if (f.nodes === undefined) e.push('nodes: 없다')
  else if (!Array.isArray(f.nodes)) e.push('nodes: 배열이어야 한다')
  else if (f.nodes.length < 1 || f.nodes.length > 10) e.push(`nodes: 1~10개여야 한다 (지금 ${f.nodes.length}개)`)
  else {
    const seen = new Set<string>()
    const before = e.length
    f.nodes.forEach((n, i) => checkNode(e, i, n, seen, f.via === 'fallback'))
    if (e.length === before) ids = seen
  }

  // edges 칸이 아예 없으면 화살표 0개로 본다(null 은 칸이 있는 것이라 배열이어야 한다).
  if (f.edges !== undefined) {
    if (!Array.isArray(f.edges)) e.push('edges: 배열이어야 한다')
    else if (f.edges.length > 20) e.push(`edges: 20개 이하여야 한다 (지금 ${f.edges.length}개)`)
    else f.edges.forEach((x, i) => checkEdge(e, i, x, ids))
  }

  if (f.v === 2 && f.terms !== undefined) checkTerms(e, f.terms)
  const known = ['v', 'id', 'session', 'sessionKind', 'workspacePath', 'project', 'createdAt', 'turnId', 'reask', 'via', 'title', 'nodes', 'edges']
  if (f.v === 2) known.push('terms')
  unknownKeys(e, '', f, known)
  return e
}
