// docs/format-v2.md 3절 그대로.
export const PART_KINDS = ['MCP 도구', '스킬', '훅', '모드', '스크립트', '파일', '도구', '시험', '에이전트'] as const
export type PartKind = (typeof PART_KINDS)[number]
export type Kind = PartKind | '단계' | '판단' | '결과'

export interface PartCard {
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

export interface DiagramNode {
  id: string
  label: string
  kind: Kind
  part?: PartCard
  does?: string
}

export interface DiagramEdge {
  from: string
  to: string
  label?: string
}

export type DiagramTerm = { term: string; means: string }

export interface DiagramFile {
  v: 1 | 2
  id: string
  session: string
  sessionKind: 'workspace' | 'bot'
  workspacePath: string
  project: string
  createdAt: string
  turnId: string
  reask: boolean
  via: 'agent' | 'fallback'
  title: string
  nodes: DiagramNode[]
  edges: DiagramEdge[]
  terms?: DiagramTerm[]
}
