// 보드를 디스크에 둔다. orca.storage 는 값 하나 256 KiB · 전체 5 MiB 가 한도라(실측, Orca 1.4.286) 그림 약 95장에서 막힌다.
// <dir>\diagrams\<sha1(id)>.json 그림당 한 파일 + <dir>\cards.json. 쓰기는 늘 임시 파일 → 이름 바꾸기.
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import type { Board } from './board'
import type { StoredCard } from './cards'
import { checkDiagramFile } from './check-file'
import type { DiagramFile } from './types'

export const defaultBoardDir = (): string => join(homedir(), '.orca-concept-board', 'board')

/** 같은 이름이 있으면 덮어쓴다. rename 이 막히면 지우고 다시 한다. */
export async function replace(from: string, to: string): Promise<void> {
  try {
    await rename(from, to)
  } catch {
    await rm(to, { force: true })
    await rename(from, to)
  }
}

/** 반쯤 쓴 파일이 남지 않게: 같은 폴더의 .<이름>.tmp 에 다 쓴 뒤 이름을 바꾼다. */
export async function writeAtomic(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const tmp = join(dirname(path), `.${basename(path)}.tmp`)
  await writeFile(tmp, text, 'utf8')
  await replace(tmp, path)
}

// id 는 에이전트 · 모드가 정한 글이라 파일 이름에 그대로 쓰지 않는다(경로 글자, Windows 의 대소문자 무시).
const fileOf = (dir: string, id: string) => join(dir, 'diagrams', createHash('sha1').update(id).digest('hex') + '.json')

const plain = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const missing = (e: unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT'

/** 형식에 맞지 않는 그림 파일은 건너뛰고 bad 에 이름을 적는다. cards.json 을 못 읽으면 실패한다(빈 카드로 덮어쓰지 않게). */
export async function loadBoard(dir: string, bad: string[] = []): Promise<Board> {
  const diagrams: Record<string, DiagramFile> = {}
  let names: string[] = []
  try {
    names = await readdir(join(dir, 'diagrams'))
  } catch (e) {
    if (!missing(e)) throw e
  }
  for (const name of names.filter((n) => n.endsWith('.json') && !n.startsWith('.'))) {
    try {
      const f: unknown = JSON.parse(await readFile(join(dir, 'diagrams', name), 'utf8'))
      if (checkDiagramFile(f).length === 0) diagrams[(f as DiagramFile).id] = f as DiagramFile
      else bad.push(name)
    } catch {
      bad.push(name)
    }
  }
  let cards: unknown = {}
  try {
    cards = JSON.parse(await readFile(join(dir, 'cards.json'), 'utf8'))
  } catch (e) {
    if (!missing(e)) throw e
  }
  if (!plain(cards)) throw new Error('cards.json 의 모양이 다르다')
  return { diagrams, cards: cards as Record<string, StoredCard> }
}

/** prev 에 없던 그림과 바뀐 카드를 쓴다. 카드가 먼저: 그 사이에 멈추면 그림 파일이 없어 다음 턴에 inbox 에서 다시 들어오고, 같은 카드 규칙을 다시 지나 결과가 같다. */
export async function saveBoard(dir: string, prev: Board, next: Board): Promise<void> {
  if (next.cards !== prev.cards) await writeAtomic(join(dir, 'cards.json'), JSON.stringify(next.cards))
  for (const id of Object.keys(next.diagrams)) {
    if (!Object.hasOwn(prev.diagrams, id)) await writeAtomic(fileOf(dir, id), JSON.stringify(next.diagrams[id]))
  }
}

/**
 * 다른 쪽(Orca 워커 · 웹 보드 서버)이 디스크에 쓴 것을 board 에 더한다. 잠금 안에서 부른다.
 * 그림 파일은 한 번 쓰면 바뀌지 않아 board 에 없는 이름만 읽는다. 카드는 디스크 것이 맞다(쓰기는 잠금 안에서만 한다).
 * 바뀐 것이 없으면 board 를 그대로 돌려준다.
 */
export async function refreshBoard(dir: string, board: Board): Promise<Board> {
  // Stryker disable next-line ArrayDeclaration: 빈 목록 대신 아무 글이 들어가도 .json 이 아니라 걸러진다(동등 변이)
  let names: string[] = []
  try {
    names = await readdir(join(dir, 'diagrams'))
  } catch (e) {
    if (!missing(e)) throw e
  }
  const known = new Set(Object.keys(board.diagrams).map((id) => basename(fileOf(dir, id))))
  const added: Record<string, DiagramFile> = {}
  for (const name of names.filter((n) => n.endsWith('.json') && !n.startsWith('.') && !known.has(n))) {
    try {
      // Stryker disable next-line StringLiteral: 인코딩을 비우면 Buffer 가 오고 JSON.parse 가 글로 바꿔 읽는다(동등 변이)
      const f: unknown = JSON.parse(await readFile(join(dir, 'diagrams', name), 'utf8'))
      if (checkDiagramFile(f).length === 0) added[(f as DiagramFile).id] = f as DiagramFile
    } catch {
      // 처음 읽을 때(loadBoard) 이미 알렸다. 고쳐지면 다음에 읽힌다.
    }
  }
  let text: string | null = null
  try {
    text = await readFile(join(dir, 'cards.json'), 'utf8')
  } catch (e) {
    if (!missing(e)) throw e
  }
  const cards: unknown = text === null || text === JSON.stringify(board.cards) ? board.cards : JSON.parse(text)
  if (!plain(cards)) throw new Error('cards.json 의 모양이 다르다')
  if (Object.keys(added).length === 0 && cards === board.cards) return board
  return { diagrams: { ...board.diagrams, ...added }, cards: cards as Record<string, StoredCard> }
}

/** orca.storage 에 있던 보드를 디스크로 옮긴다. 몇 번 돌아도 같다: 디스크에 있는 그림 · 카드는 그대로 두고 없는 것만 더한다. */
export async function moveIn(dir: string, stored: Board): Promise<Board> {
  const disk = await loadBoard(dir)
  const next: Board = { diagrams: { ...stored.diagrams, ...disk.diagrams }, cards: { ...stored.cards, ...disk.cards } }
  await saveBoard(dir, { diagrams: disk.diagrams, cards: {} }, next)
  return next
}
