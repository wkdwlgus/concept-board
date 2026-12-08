import { describe, expect, test } from 'vitest'
import { emptyBoard, ingest, type Board } from './board'
import { Focus, labelOf, mainAfter, mainPool, norm, rowAt, type WorkspaceRow } from './focus'
import type { DiagramFile } from './types'

// 실제 workspace.list 모양(탐침 결과): 작업트리는 C:/…, 폴더는 C:\…, 봇은 project 가 null, 집 폴더를 여럿이 함께 쓴다
const ROWS: WorkspaceRow[] = [
  { id: 'w:rose', name: 'Feat cart page', project: 'shop', path: 'C:/Users/dev/orca/workspaces/shop/rosefish' },
  { id: 'w:angel', name: 'Mcp server', project: 'lab', path: 'C:/Users/dev/orca/workspaces/lab/angelfish/' },
  { id: 'w:bot', name: 'researcher', project: null, path: 'C:\\Users\\dev\\.orca\\bots\\researcher' },
  { id: 'w:home1', name: 'home', project: 'misc', path: 'C:\\Users\\dev' },
  { id: 'w:home2', name: 'home again', project: 'misc', path: 'C:\\Users\\dev\\' },
]
const ROSE = 'C:\\Users\\dev\\orca\\workspaces\\shop\\rosefish'
const ANGEL = 'C:\\Users\\dev\\orca\\workspaces\\lab\\angelfish'
const OTHER = 'C:\\Users\\dev\\orca\\workspaces\\x\\gone'

let seq = 0
const d = (workspacePath: string, at = seq): DiagramFile => ({
  v: 1, id: `d${seq++}`, session: 's', sessionKind: 'workspace', workspacePath, project: 'p',
  createdAt: new Date(Date.UTC(2026, 11, 1) + at * 1000).toISOString(), turnId: `t${at}`, reask: false, via: 'agent', title: 't',
  nodes: [{ id: 'a', label: '상자', kind: '단계' }], edges: [],
})
const boardOf = (...files: DiagramFile[]): Board => files.reduce(ingest, emptyBoard())

describe('norm', () => {
  test('slashes, trailing slashes and case', () => {
    expect(norm('C:\\Users\\A\\b\\')).toBe('c:/users/a/b')
    expect(norm('C:/X//')).toBe('c:/x')
    expect(norm('/a')).toBe('/a')
  })
})

describe('rowAt · labelOf', () => {
  test('one row matches whatever slash or case the diagram uses', () => {
    expect(rowAt(ROWS, ROSE)?.id).toBe('w:rose')
    expect(rowAt(ROWS, ANGEL.toUpperCase() + '\\')?.id).toBe('w:angel')
  })
  test('no row or several rows on one path: none', () => {
    expect(rowAt(ROWS, OTHER)).toBeNull()
    expect(rowAt(ROWS, 'C:/Users/dev')).toBeNull()
    expect(rowAt([], ROSE)).toBeNull()
  })
  test('label is "project · name"; bots, shared and deleted workspaces keep the session name', () => {
    expect(labelOf(ROWS, ROSE)).toBe('shop · Feat cart page')
    expect(labelOf(ROWS, ANGEL)).toBe('lab · Mcp server')
    expect(labelOf(ROWS, 'C:\\Users\\dev\\.orca\\bots\\researcher')).toBeNull()
    expect(labelOf(ROWS, 'C:\\Users\\dev')).toBeNull()
    expect(labelOf(ROWS, OTHER)).toBeNull()
    expect(labelOf([{ id: 'x', name: 'n', project: '', path: OTHER }], OTHER)).toBeNull()
    // 폴더 작업공간은 프로젝트와 이름이 같다(Orca 1.4.286 에서 확인)
    expect(labelOf([{ id: 'x', name: 'notes', project: 'notes', path: OTHER }], OTHER)).toBe('notes')
  })
})

describe('mainAfter', () => {
  const has = (p: string) => p === 'a'
  test('unknown focus: the newest diagram from anywhere', () => {
    expect(mainAfter('a', null, has)).toBeNull()
  })
  test('focus with diagrams becomes main', () => {
    expect(mainAfter(null, 'a', has)).toBe('a')
    expect(mainAfter('b', 'a', has)).toBe('a')
  })
  test('focus without diagrams keeps main', () => {
    expect(mainAfter('b', 'c', has)).toBe('b')
    expect(mainAfter(null, 'c', has)).toBeNull()
  })
})

describe('mainPool', () => {
  const [r1, a1, r2] = [d(ROSE), d(ANGEL), d(ROSE)]
  const desc = [r2, a1, r1]
  test('only the main workspace, in the given order', () => {
    expect(mainPool(desc, norm(ROSE))).toEqual([r2, r1])
    expect(mainPool(desc, norm(ANGEL))).toEqual([a1])
  })
  test('no main, or main without diagrams: everything', () => {
    expect(mainPool(desc, null)).toEqual(desc)
    expect(mainPool(desc, norm(OTHER))).toEqual(desc)
  })
})

describe('Focus', () => {
  const focused = (id: string | null, rows = ROWS) => {
    const f = new Focus()
    f.setRows(rows)
    f.setFocus(id)
    return f
  }
  const board = boardOf(d(ROSE), d(ANGEL))

  test('before the list or focus arrives: no main, session names stay', () => {
    const v = new Focus().view(board)
    expect(v).toMatchObject({ main: null, focus: null })
    expect(v.label(ROSE)).toBeNull()
    expect(v.fresh(ROSE)).toBe(false)
  })

  test('main follows focus to a workspace with diagrams; id and labels come along', () => {
    const f = focused('w:rose')
    expect(f.view(board)).toMatchObject({ main: norm(ROSE), focus: 'w:rose' })
    f.setFocus('w:angel')
    const v = f.view(board)
    expect(v.main).toBe(norm(ANGEL))
    expect(v.label(ROSE)).toBe('shop · Feat cart page')
  })

  test('focus on a workspace without diagrams keeps main', () => {
    const f = focused('w:rose')
    f.view(board)
    f.setFocus('w:bot')
    expect(f.view(board).main).toBe(norm(ROSE))
  })

  test('focus id missing from the list is unknown focus: newest from anywhere', () => {
    const f = focused('w:rose')
    f.view(board)
    f.setFocus('w:not-listed')
    expect(f.view(board)).toMatchObject({ main: null, focus: 'w:not-listed' })
    f.setFocus(null)
    expect(f.view(board).main).toBeNull()
  })

  test('a new diagram elsewhere is marked fresh; main does not move', () => {
    const f = focused('w:rose')
    f.view(board)
    const a2 = d(ANGEL)
    f.added([a2], ingest(board, a2))
    const v = f.view(ingest(board, a2))
    expect(v.main).toBe(norm(ROSE))
    expect(v.fresh(ANGEL.toLowerCase() + '\\')).toBe(true)
    expect(v.fresh(ROSE)).toBe(false)
  })

  test('a new diagram in main is not marked, even after main moves away', () => {
    const f = focused('w:rose')
    const r2 = d(ROSE)
    f.added([r2], ingest(board, r2))
    f.setFocus('w:angel')
    const v = f.view(ingest(board, r2))
    expect(v.main).toBe(norm(ANGEL))
    expect(v.fresh(ROSE)).toBe(false)
  })

  test('with unknown focus nothing is marked: main already shows the newest', () => {
    const f = focused(null)
    const a2 = d(ANGEL)
    f.added([a2], ingest(board, a2))
    expect(f.view(ingest(board, a2)).fresh(ANGEL)).toBe(false)
  })

  test('the first diagram in the focused workspace makes it main; others in that batch are marked', () => {
    const f = focused('w:rose', ROWS)
    const only = boardOf(d(ANGEL))
    f.view(only)
    f.setFocus('w:angel')
    expect(f.view(only).main).toBe(norm(ANGEL))
    f.setFocus('w:rose') // 그림이 아직 없어 메인은 angelfish 그대로
    expect(f.view(only).main).toBe(norm(ANGEL))
    const [r1, a2] = [d(ROSE), d(ANGEL)]
    const next = boardOf(...Object.values(only.diagrams), r1, a2)
    f.added([r1, a2], next)
    const v = f.view(next)
    expect(v.main).toBe(norm(ROSE))
    expect(v.fresh(ROSE)).toBe(false)
    expect(v.fresh(ANGEL)).toBe(true)
  })

  test('moving main to a marked workspace clears its mark, others stay', () => {
    const f = focused('w:rose')
    const [a2, o1] = [d(ANGEL), d(OTHER)]
    const next = boardOf(...Object.values(board.diagrams), a2, o1)
    f.added([a2, o1], next)
    f.setFocus('w:angel')
    const v = f.view(next)
    expect(v.fresh(ANGEL)).toBe(false)
    expect(v.fresh(OTHER)).toBe(true)
  })
})
