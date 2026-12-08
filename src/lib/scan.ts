import { mkdir, readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { emptyBoard, ingest, type Board } from './board'
import { checkDiagramFile } from './check-file'
import { Focus } from './focus'
import type { DiagramFile } from './types'
import { busyWatch, tryLock } from './lock'
import { loadBoard, moveIn, refreshBoard, replace, saveBoard } from './store'
import { buildPage, buildView, type PanelView } from './view'

export type Rejected = PanelView['rejected'][number]
export type Scan = {
  files: DiagramFile[]
  rejected: Rejected[]
  /** 통과한 파일은 done\ 으로, 틀린 파일은 rejected\ 로 옮긴다. 저장이 끝난 뒤에 부른다. */
  move(): Promise<void>
}

export const defaultInbox = (): string => join(homedir(), '.orca-concept-board', 'inbox')

/** inbox 를 읽는다. 옮기기는 하지 않는다: 저장보다 먼저 옮기면 저장 전에 멈출 때 그림을 잃는다. */
export async function scanInbox(dir: string): Promise<Scan> {
  const files: DiagramFile[] = []
  const rejected: Rejected[] = []
  const moves: { name: string; to: 'done' | 'rejected' }[] = []

  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { files, rejected, move: async () => {} }
    throw e
  }
  const names = entries
    .filter((e) => e.isFile() && !e.name.startsWith('.') && e.name.endsWith('.json'))
    .map((e) => e.name)
    .sort()

  for (const name of names) {
    let text: string
    try {
      text = await readFile(join(dir, name), 'utf8')
    } catch {
      continue // 모드가 아직 쓰는 중일 수 있다. 다음 턴에 다시 본다.
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(text.replace(/^﻿/, ''))
    } catch {
      rejected.push({ name, errors: ['JSON: 읽을 수 없다'] })
      moves.push({ name, to: 'rejected' })
      continue
    }
    const errors = checkDiagramFile(parsed)
    if (errors.length === 0) {
      files.push(parsed as DiagramFile)
      moves.push({ name, to: 'done' })
    } else {
      rejected.push({ name, errors })
      moves.push({ name, to: 'rejected' })
    }
  }

  const move = async () => {
    let first: unknown
    for (const { name, to } of moves) {
      try {
        await mkdir(join(dir, to), { recursive: true })
        await replace(join(dir, name), join(dir, to, name))
      } catch (e) {
        first ??= e // 한 파일이 막혀도 나머지는 옮긴다. 막힌 파일은 inbox 에 남아 다음 턴에 다시 읽힌다.
      }
    }
    if (first !== undefined) throw first
  }
  return { files, rejected, move }
}

const isBoard = (v: unknown): v is Board => {
  const o = v as Board | null
  const plain = (x: unknown) => typeof x === 'object' && x !== null && !Array.isArray(x)
  return plain(o) && plain(o!.diagrams) && plain(o!.cards)
}

const KEEP_REJECTED = 5
const WARN_BYTES = 800 * 1024

/** 돌려주는 함수가 멈춤이다(`deactivate` 에서 부른다). dir 은 inbox, boardDir 은 보드를 두는 곳(store.ts). onAdded 는 새로 저장한 그림 수. */
export function startBoard(orca: OrcaWorkerApi, dir: string, boardDir: string, everyMs: number, onAdded: (n: number) => void = () => {}): () => void {
  let board: Board = emptyBoard()
  let rejected: Rejected[] = [] // 오래된 것이 앞, 최근 5개
  let stopped = false
  let running = false
  let loading: Promise<void> | undefined
  const focus = new Focus()

  // 못 읽었으면 빈 보드로 시작하지 않는다(곧 덮어써 그림을 잃는다). 읽을 때까지 다시 시도한다.
  // 예전 판이 orca.storage 의 board 키에 둔 보드는 디스크로 옮기고, 디스크에서 다 읽힌 것을 본 뒤에 키를 지운다.
  const load = () =>
    (loading ??= (async () => {
      const stored = await orca.storage.get('board')
      const old = stored !== null && isBoard(stored) ? stored : null
      if (stored !== null && !old) orca.log('orca.storage 의 board 모양이 달라 옮기지 않는다')
      if (old) await moveIn(boardDir, old)
      const bad: string[] = []
      const disk = await loadBoard(boardDir, bad)
      if (bad.length > 0) orca.log(`읽지 못한 그림 파일 ${bad.length}개: ${bad.join(', ')}`)
      if (old) {
        const lost = Object.keys(old.diagrams).filter((id) => !Object.hasOwn(disk.diagrams, id))
        if (lost.length > 0) throw new Error(`orca.storage 에서 옮기지 못한 그림 ${lost.length}개`)
        await orca.storage.delete('board')
      }
      board = disk
    })().catch((e) => {
      loading = undefined
      throw e
    }))

  // 세션 묶음 이름과 포커스된 작업공간의 경로는 workspace.list 에서. 처음 board.get 때 · 포커스가 바뀔 때 · 새 그림이 올 때 읽는다.
  let listWarned = false
  let firstRows: Promise<void> | undefined
  const readRows = async () => {
    try {
      focus.setRows((await orca.host.call('workspace.list', {})).workspaces)
    } catch (e) {
      if (!listWarned) orca.log(`작업공간 목록을 읽지 못했다(세션 이름 그대로, 메인은 가장 최근 그림): ${String(e)}`)
      listWarned = true
    }
  }
  // 새 구독자는 지금 포커스부터 받는다. 터미널만 바뀐 알림(같은 id)은 넘기고, 늦게 끝난 앞 알림이 뒤 알림을 덮지 않게 마지막 id 만 쓴다.
  let wanted: string | null = null
  const watch = orca.events.on('workspace.changed', async ({ context }) => {
    const id = context?.workspaceId ?? null
    if (id === wanted) return
    wanted = id
    await readRows()
    if (id !== wanted || stopped) return
    focus.setFocus(id)
    orca.panels.post('board.changed', null)
  })

  let warned = false
  // 저장소를 못 읽었으면 빈 보드 대신 실패를 돌려준다. 패널이 2초 뒤 다시 묻는다.
  const handler = orca.panels.handle('board.get', async () => {
    await load()
    await (firstRows ??= readRows()) // 포커스를 모르고 새 그림도 없을 때도 이름이 보이게
    // 요약과 처음 펼쳐 둔 묶음만 싣는다(view.ts). 나머지는 board.page 로.
    const view = buildView(board, rejected, Date.now(), focus.view(board))
    const bytes = Buffer.byteLength(JSON.stringify(view))
    if (bytes > WARN_BYTES && !warned) {
      warned = true
      orca.log(`board.get 응답이 ${bytes} 바이트다. 1 MiB 를 넘으면 패널이 보드를 못 받는다`)
    }
    return view
  })

  // 펼친 묶음의 다음 쪽. group: hard · s:<세션> · p:<부품 종류> · d:<그림 id>
  const pager = orca.panels.handle('board.page', async (input) => {
    const { group, offset } = (input ?? {}) as { group?: unknown; offset?: unknown }
    if (typeof group !== 'string' || !Number.isSafeInteger(offset) || (offset as number) < 0) {
      throw Object.assign(new Error('group 은 글, offset 은 0 이상 정수'), { code: 'invalid_params' })
    }
    await load()
    return buildPage(board, group, offset as number)
  })

  const busy = busyWatch()
  const tick = async () => {
    if (running || stopped) return
    running = true
    let unlock: (() => Promise<void>) | null = null
    try {
      await load()
      await mkdir(boardDir, { recursive: true })
      // 웹 보드 서버(또는 다른 Orca 창)가 같은 보드를 처리하는 중이면 이번 차례는 넘긴다
      unlock = await tryLock(boardDir)
      if (unlock === null) {
        if (busy.busy(Date.now())) orca.log(`보드 잠금을 1분 넘게 잡지 못했다: ${join(boardDir, '.lock')}`)
        return
      }
      busy.free()
      // 다른 쪽이 그동안 저장한 그림 · 카드를 먼저 읽는다: 그 위에 더해야 카드를 덮어쓰지 않는다
      const disk = await refreshBoard(boardDir, board)
      if (stopped) return // 잠금 · 다시 읽기를 기다리는 사이 멈췄다: 멈춘 뒤에 inbox 를 옮기지 않는다
      const scan = await scanInbox(dir)
      const next = scan.files.reduce(ingest, disk)
      if (next !== disk) await saveBoard(boardDir, disk, next) // 저장이 먼저
      const changed = next !== board
      if (changed) {
        onAdded(Object.keys(next.diagrams).length - Object.keys(board.diagrams).length)
        await readRows() // 새 작업공간에서 온 그림일 수 있다
        focus.added(Object.values(next.diagrams).filter((f) => !Object.hasOwn(board.diagrams, f.id)), next)
      }
      board = next
      try {
        await scan.move()
      } catch (e) {
        orca.log(`inbox 파일 옮기기 실패: ${String(e)}`)
      }
      // 옮기지 못한 틀린 파일은 다음 턴에도 읽힌다: 이미 목록에 있는 이름은 다시 붙이지도 알리지도 않는다
      const fresh = scan.rejected.filter((r) => !rejected.some((o) => o.name === r.name))
      if (fresh.length > 0) rejected = [...rejected, ...fresh].slice(-KEEP_REJECTED)
      // 알림은 신호만 보낸다(post 는 256 KiB 한도). 패널이 board.get 으로 다시 받는다.
      if (!stopped && (changed || fresh.length > 0)) orca.panels.post('board.changed', null)
    } catch (e) {
      orca.log(`inbox 처리 실패: ${String(e)}`)
    } finally {
      await unlock?.().catch((e) => orca.log(`보드 잠금 풀기 실패(1분 뒤 저절로 풀린다): ${String(e)}`))
      running = false
    }
  }

  const timer = setInterval(() => void tick(), everyMs)
  return () => {
    stopped = true
    clearInterval(timer)
    watch.dispose()
    handler.dispose()
    pager.dispose()
  }
}
