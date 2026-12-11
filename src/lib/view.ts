import type { Board } from './board'
import { cardKey, type StoredCard } from './cards'
import { mainPool, type FocusView } from './focus'
import { PART_KINDS, type DiagramFile, type PartKind } from './types'

export type DiagramRef = { id: string; title: string; session: string; createdAt: string; reask: boolean; via: 'agent' | 'fallback' }
/** 카드가 나온 그림 수, 최근 그림 몇 개(링크), 같은 곳의 다른 부품 이름. */
export type Use = { n: number; refs: { id: string; title: string }[]; sib: string[] }
/** 실어 보내는 그림 · 카드. 패널은 받은 것을 모아 둔다. */
export type Payload = {
  diagrams: Record<string, DiagramFile>
  cards: Record<string, StoredCard>
  nodeKeys: Record<string, (string | null)[]>
  usage: Record<string, Use>
}
/** 묶음 머리: 전체 수와 실린 첫 쪽. next 는 다음에 받을 자리(다 실렸으면 null). */
export type Group = { n: number; items: DiagramRef[]; next: number | null }
export type PanelView = Payload & {
  total: number
  now: string[]
  /** 포커스된 작업공간 id(모르면 null). 패널은 이것이 바뀌면 고른 썸네일을 놓는다. */
  focus: string | null
  hard: Group
  /** label 은 Orca 사이드바 이름(못 찾으면 세션 이름), fresh 는 메인이 아닌 곳에 새 그림이 왔다는 표시. */
  sessions: (Group & { name: string; label: string; fresh: boolean; stale: boolean })[]
  parts: { kind: PartKind; n: number }[]
  rejected: { name: string; errors: string[] }[]
}
export type TermEntry = { term: string; means: string; source: DiagramRef }
export type Page = Payload & { items: DiagramRef[]; keys: string[]; next: number | null; terms?: TermEntry[] }

const STALE_MS = 7 * 24 * 60 * 60 * 1000
// board.get · board.page 답은 1 MiB 가 한도다. 한 쪽은 이만큼 차면 끊는다(한 그림은 커도 약 60 KB 라 넘쳐도 한참 아래).
export const PAGE_BYTES = 256 * 1024
const PAGE_MAX = 24
const REFS = 5
const SIBS = 10

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const oldestFirst = (a: DiagramFile, b: DiagramFile) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || cmp(a.id, b.id)
const newestFirst = (a: DiagramFile, b: DiagramFile) => oldestFirst(b, a)
const ref = (f: DiagramFile): DiagramRef => ({ id: f.id, title: f.title, session: f.session, createdAt: f.createdAt, reask: f.reask, via: f.via })
const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v))
const parentOf = (c: StoredCard) => c.where?.slice(0, -1).join('/')

const push = <K, V>(m: Map<K, V[]>, k: K, v: V) => (m.get(k) ?? m.set(k, []).get(k)!).push(v)

/** 최신 그림 먼저, 카드 key 마다 나온 그림(최신 먼저, 그림당 한 번), 소속 폴더마다 부품 이름. */
function indexOf(board: Board) {
  const desc = Object.values(board.diagrams).sort(newestFirst)
  const uses = new Map<string, DiagramFile[]>()
  for (const f of desc) for (const key of new Set(f.nodes.map((n) => cardKey(f, n)))) if (key !== null) push(uses, key, f)
  const places = new Map<string, string[]>()
  for (const c of Object.values(board.cards)) {
    const parent = parentOf(c)
    if (parent) push(places, parent, c.label)
  }
  return { desc, uses, places }
}

/** 그림 · 카드를 실으며 늘어난 바이트를 돌려주는 담개. */
function bag(board: Board, ix: ReturnType<typeof indexOf>) {
  const p: Payload = { diagrams: {}, cards: {}, nodeKeys: {}, usage: {} }
  const addCard = (key: string): number => {
    const card = board.cards[key]
    if (!card || Object.hasOwn(p.cards, key)) return 0
    const files = ix.uses.get(key) ?? []
    const parent = parentOf(card)
    const sib = parent ? [...new Set(ix.places.get(parent))].filter((l) => l !== card.label).slice(0, SIBS) : []
    const use: Use = { n: files.length, refs: files.slice(0, REFS).map((f) => ({ id: f.id, title: f.title })), sib }
    p.cards[key] = card
    p.usage[key] = use
    return bytes(card) + bytes(use) + 2 * bytes(key)
  }
  const addDiagram = (f: DiagramFile): number => {
    if (Object.hasOwn(p.diagrams, f.id)) return 0
    const keys = f.nodes.map((n) => cardKey(f, n))
    p.diagrams[f.id] = f
    p.nodeKeys[f.id] = keys
    let n = bytes(f) + bytes(keys) + 2 * bytes(f.id)
    for (const k of new Set(keys)) if (k !== null) n += addCard(k)
    return n
  }
  return { p, addCard, addDiagram }
}

/** offset 부터 PAGE_BYTES 나 PAGE_MAX 가 찰 때까지(적어도 하나). */
function fill<T>(list: T[], offset: number, add: (x: T) => number): { taken: T[]; next: number | null } {
  const taken: T[] = []
  let used = 0
  for (let i = offset; i < list.length; i++) {
    if (taken.length === PAGE_MAX || (taken.length > 0 && used >= PAGE_BYTES)) return { taken, next: i }
    used += add(list[i])
    taken.push(list[i])
  }
  return { taken, next: null }
}

const partKeys = (board: Board, kind: string) =>
  Object.keys(board.cards)
    .filter((k) => board.cards[k].kind === kind)
    .sort((a, b) => board.cards[a].label.localeCompare(board.cards[b].label, 'ko'))

const NO_FOCUS: FocusView = { main: null, focus: null, label: () => null, fresh: () => false }

/**
 * Board 를 패널 첫 화면 자료로: 지금 그림, 다시 물어본 그림 · 가장 최근 세션의 첫 쪽, 나머지는 수만. 시계 · I/O 없이 nowMs 만 받는다.
 * 지금 그림은 메인 작업공간(focus.ts)의 가장 최근 턴, 메인이 없으면 어디서 왔든 가장 최근 턴.
 */
export function buildView(board: Board, rejected: PanelView['rejected'], nowMs: number, fv: FocusView = NO_FOCUS): PanelView {
  const ix = indexOf(board)
  const { p, addDiagram } = bag(board, ix)

  const pool = mainPool(ix.desc, fv.main)
  const latest = pool[0]
  const now = latest ? pool.filter((f) => f.turnId === latest.turnId).reverse() : []
  now.forEach(addDiagram)

  const head = (list: DiagramFile[], load: boolean): Group => {
    if (!load) return { n: list.length, items: [], next: list.length ? 0 : null }
    const { taken, next } = fill(list, 0, addDiagram)
    return { n: list.length, items: taken.map(ref), next }
  }
  const hard = head(ix.desc.filter((f) => f.reask), true)

  const bySession = new Map<string, DiagramFile[]>()
  for (const f of ix.desc) push(bySession, f.session, f)
  const order = [...bySession]
    .map(([name, files]) => ({ name, files, stale: nowMs - Date.parse(files[0].createdAt) > STALE_MS }))
    .sort((a, b) => newestFirst(a.files[0], b.files[0]) || cmp(a.name, b.name))
  const open = order.find((s) => !s.stale)
  // shortcut: 세션 머리는 모두 싣는다(세션 하나에 약 80 바이트, 1 MiB 까지 1만 개 넘게), 세션이 그만큼 늘면 세션 목록도 쪽으로 받는다.
  const sessions = order.map((s) => {
    const path = s.files[0].workspacePath
    return { name: s.name, label: fv.label(path) ?? s.name, fresh: fv.fresh(path), stale: s.stale, ...head(s.files, s === open) }
  })

  const parts = PART_KINDS.map((kind) => ({ kind, n: partKeys(board, kind).length })).filter((x) => x.n > 0)

  return { ...p, total: ix.desc.length, now: now.map((f) => f.id), focus: fv.focus, hard, sessions, parts, rejected }
}

/** 묶음의 offset 부터 한 쪽. group: terms · hard · s:<세션> · p:<부품 종류> · d:<그림 id>. 모르는 묶음은 빈 쪽. */
export function buildPage(board: Board, group: string, offset: number): Page {
  const ix = indexOf(board)
  const { p, addCard, addDiagram } = bag(board, ix)
  if (group === 'terms') {
    const latest = new Map<string, TermEntry>()
    for (const f of ix.desc) for (const entry of f.terms ?? []) {
      const term = entry.term.trim()
      if (!latest.has(term)) latest.set(term, { term, means: entry.means.trim(), source: ref(f) })
    }
    const list = [...latest.values()].sort((a, b) => a.term.localeCompare(b.term, 'ko'))
    const { taken, next } = fill(list, offset, bytes)
    return { ...p, items: [], keys: [], terms: taken, next }
  }
  if (group.startsWith('p:')) {
    const { taken, next } = fill(partKeys(board, group.slice(2)), offset, addCard)
    return { ...p, items: [], keys: taken, next }
  }
  const list =
    group === 'hard' ? ix.desc.filter((f) => f.reask)
    : group.startsWith('s:') ? ix.desc.filter((f) => f.session === group.slice(2))
    : group.startsWith('d:') && Object.hasOwn(board.diagrams, group.slice(2)) ? [board.diagrams[group.slice(2)]]
    : []
  const { taken, next } = fill(list, offset, addDiagram)
  return { ...p, items: taken.map(ref), keys: [], next }
}
