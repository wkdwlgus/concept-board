// 웹 보드가 메인으로 볼 작업공간을 정한다. 시계 · I/O 없음.
// 모드는 세션 창이 포커스를 얻을 때와 사람이 질문할 때 focus.json 에 그 세션을 적는다(마지막에 쓴 것이 이긴다).
import { norm } from '../../orca-plugin/src/lib/focus'
import type { DiagramFile } from '../../orca-plugin/src/lib/types'

export type FocusRecord = { session: string; workspacePath: string; at: string; why: 'focus' | 'prompt' }

const text = (v: unknown) => typeof v === 'string' && v.length > 0

/** focus.json 의 글. 모양이 다르거나 반쯤 쓴 글이면 null(따라가기는 하던 곳 그대로). */
export function readRecord(raw: string): FocusRecord | null {
  let o: unknown = null
  try {
    o = JSON.parse(raw)
  } catch {
    // 모드가 쓰는 중이었다: 다음에 다시 읽는다
  }
  const r = (o ?? {}) as Partial<FocusRecord>
  if (!text(r.session) || !text(r.workspacePath) || !text(r.at)) return null
  if (r.why !== 'focus' && r.why !== 'prompt') return null
  return { session: r.session!, workspacePath: r.workspacePath!, at: r.at!, why: r.why }
}

/** 고정한 곳이 있으면 그곳, 없으면 마지막으로 포커스를 얻은(또는 질문한) 세션의 작업공간, 그것도 없으면 null(가장 최근 그림). */
export const targetOf = (pin: string | null, rec: FocusRecord | null): string | null => pin ?? rec?.workspacePath ?? null

export type SessionRow = { path: string; name: string; last: string }

/** 고정할 수 있는 곳: 그림이 있는 작업공간마다 하나, 가장 최근 그림의 세션 이름으로, 최근 것이 앞. */
export function sessionsOf(diagrams: readonly DiagramFile[]): SessionRow[] {
  const rows = new Map<string, SessionRow>()
  for (const f of diagrams) {
    const path = norm(f.workspacePath)
    const old = rows.get(path)
    if (!old || f.createdAt > old.last) rows.set(path, { path, name: f.session, last: f.createdAt })
  }
  return [...rows.values()].sort((a, b) => Date.parse(b.last) - Date.parse(a.last))
}

/** 웹 보드 서버 하나의 따라가기 상태: 고정한 곳, 마지막 기록, 지금 메인. */
export class Follow {
  pin: string | null = null
  rec: FocusRecord | null = null
  target: string | null = null
  private raw: string | null = null

  /** focus.json 의 글. 새 기록이면 true(고정 중이면 메인은 그대로). 같은 글 · 읽을 수 없는 글은 false. */
  read(raw: string): boolean {
    if (raw === this.raw) return false
    this.raw = raw
    const r = readRecord(raw)
    if (r === null) return false
    this.rec = r
    this.target = targetOf(this.pin, r)
    return true
  }

  /** 보드에서 세션을 고정하거나(경로) 풀면(null) 메인을 다시 정한다. */
  setPin(path: string | null): void {
    this.pin = path === null ? null : norm(path)
    this.target = targetOf(this.pin, this.rec)
  }

  state() {
    return { pin: this.pin, follow: this.rec, target: this.target }
  }
}
