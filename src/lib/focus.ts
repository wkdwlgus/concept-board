// 사용자가 Orca 에서 보고 있는(포커스된) 작업공간: "지금" 그림을 고르고, 세션 묶음에 Orca 사이드바 이름을 붙인다.
// 시계 · I/O 없이 상태만 다룬다. 호스트 호출과 이벤트 연결은 worker.ts.
import type { Board } from './board'
import type { DiagramFile } from './types'

/** workspace.list 한 줄에서 쓰는 것만. */
export type WorkspaceRow = { id: string; name: string; project?: string | null; path: string }

/** 경로 비교용: 그림은 `C:\…`, 목록은 `C:/…` 이기도 하고, 윈도의 경로는 대소문자를 가리지 않는다. */
export const norm = (p: string): string => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()

/** 그림의 workspacePath 에 맞는 작업공간. 같은 경로의 폴더 작업공간이 여럿이면 하나를 고를 수 없어 null. */
export function rowAt(rows: readonly WorkspaceRow[], path: string): WorkspaceRow | null {
  const found = rows.filter((r) => norm(r.path) === norm(path))
  return found.length === 1 ? found[0] : null
}

/**
 * Orca 사이드바에 보이는 "프로젝트 · 이름". 폴더 작업공간처럼 둘이 같으면 한 번만.
 * 못 찾거나 프로젝트가 없으면(봇 폴더) null: 세션 이름을 그대로 쓴다.
 */
export function labelOf(rows: readonly WorkspaceRow[], path: string): string | null {
  const r = rowAt(rows, path)
  if (!r?.project) return null
  return r.project === r.name ? r.name : `${r.project} · ${r.name}`
}

/**
 * 메인으로 보일 작업공간 경로(정규화). null 이면 어디서 왔든 가장 최근 그림.
 * 포커스를 모르면 null, 포커스된 곳에 그림이 있으면 그곳, 없으면 하던 것 그대로.
 */
export function mainAfter(prev: string | null, focusPath: string | null, has: (path: string) => boolean): string | null {
  if (focusPath === null) return null
  return has(focusPath) ? focusPath : prev
}

/** 메인 경로에서 온 그림만. 메인이 없거나(null 은 어느 경로와도 같지 않다) 그곳 그림이 없으면 전부. 받은 순서를 지킨다. */
export function mainPool(desc: DiagramFile[], main: string | null): DiagramFile[] {
  const pool = desc.filter((f) => norm(f.workspacePath) === main)
  return pool.length > 0 ? pool : desc
}

export type FocusView = { main: string | null; focus: string | null; label: (path: string) => string | null; fresh: (path: string) => boolean }

/** 포커스 · 작업공간 목록 · 메인 · "새 그림" 표시. 메인은 보드가 바뀌거나 포커스가 바뀔 때 sync 로 다시 정한다. */
export class Focus {
  private rows: readonly WorkspaceRow[] = []
  private focusId: string | null = null
  private main: string | null = null
  private readonly fresh = new Set<string>()

  setRows(rows: readonly WorkspaceRow[]): void {
    this.rows = rows
  }
  setFocus(id: string | null): void {
    this.focusId = id
  }
  /** 포커스된 작업공간의 경로. 모르는 id 면(목록이 아직 없거나 봇 채팅 등) null. */
  private focusPath(): string | null {
    const r = this.rows.find((x) => x.id === this.focusId)
    return r ? norm(r.path) : null
  }
  sync(board: Board): void {
    const has = (p: string) => Object.values(board.diagrams).some((f) => norm(f.workspacePath) === p)
    this.main = mainAfter(this.main, this.focusPath(), has)
    // 메인으로 보게 된 곳의 "새 그림" 표시는 지운다
    // Stryker disable next-line ConditionalExpression: 조건을 늘 참으로 바꾸면 delete(null) 이 되는데, null 은 집합에 없어 결과가 같다(동등 변이)
    if (this.main !== null) this.fresh.delete(this.main)
  }
  /** 새로 들어온 그림: 메인이 아닌 곳에서 왔으면 그 묶음에 "새 그림" 표시. */
  added(files: readonly DiagramFile[], board: Board): void {
    this.sync(board)
    for (const f of files) if (this.main !== null && norm(f.workspacePath) !== this.main) this.fresh.add(norm(f.workspacePath))
  }
  view(board: Board): FocusView {
    this.sync(board)
    return { main: this.main, focus: this.focusId, label: (p) => labelOf(this.rows, p), fresh: (p) => this.fresh.has(norm(p)) }
  }
}
