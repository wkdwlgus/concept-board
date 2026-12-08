import { PART_KINDS, type DiagramFile, type DiagramNode, type PartCard, type PartKind } from './types'

// docs/format-v1.md 5절.
export type StoredCard = PartCard & { kind: PartKind; label: string; from: string }

const GLOBAL_KINDS: readonly string[] = ['MCP 도구', '스킬', '훅', '모드', '에이전트']

/** 부품이 아니면 null, 아니면 `<범위>:<part.key ?? label>`. */
export function cardKey(file: Pick<DiagramFile, 'project'>, node: DiagramNode): string | null {
  if (!node.part || !(PART_KINDS as readonly string[]).includes(node.kind)) return null
  const global = GLOBAL_KINDS.includes(node.kind) || node.part.where?.[0]?.startsWith('~')
  return `${global ? 'global' : file.project}:${node.part.key ?? node.label}`
}

/** 새 카드 guess, 기존 src → 버린다. 그 밖은 새 것으로 바꾼다. */
export function decideCard(old: StoredCard | undefined, incoming: PartCard): 'replace' | 'keep' {
  return old?.src && incoming.guess ? 'keep' : 'replace'
}
