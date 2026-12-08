import { cardKey, decideCard, type StoredCard } from './cards'
import type { DiagramFile, PartKind } from './types'

export type Board = { diagrams: Record<string, DiagramFile>; cards: Record<string, StoredCard> }

export const emptyBoard = (): Board => ({ diagrams: {}, cards: {} })

/** 새 Board 를 돌려준다. 이미 있는 id 면 board 를 그대로 돌려준다. */
export function ingest(board: Board, file: DiagramFile): Board {
  if (Object.hasOwn(board.diagrams, file.id)) return board
  const cards = { ...board.cards }
  for (const node of file.nodes) {
    const key = cardKey(file, node)
    if (key === null || decideCard(cards[key], node.part!) === 'keep') continue
    cards[key] = { ...node.part!, kind: node.kind as PartKind, label: node.label, from: file.id }
  }
  return { diagrams: { ...board.diagrams, [file.id]: file }, cards }
}
