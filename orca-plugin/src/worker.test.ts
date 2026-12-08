import { assert, describe, mockHost, mountWorker, test } from 'orca/testing'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { startBoard } from './lib/scan'
import { loadBoard } from './lib/store'
import { startStatus, type Run } from './lib/status'
import type { UsageToday } from './lib/usage'
import { startUsage } from './worker'
import type { PanelView } from './protocol'

type Named = { createdAt: string; id: string }
// format/fixtures 는 플러그인 밖이라 import 할 수 없다. 형식 v1 을 통과하는 가장 작은 그림.
const base = {
  v: 1, id: 't-0001-1', session: 's', sessionKind: 'workspace', workspacePath: 'C:/w', project: 'p',
  createdAt: '2026-12-02T01:23:45.678Z', turnId: 't-0001', reask: false, via: 'agent', title: '그림',
  nodes: [{ id: 'a', label: '상자', kind: '단계' }], edges: [],
}
const withId = (id: string, at = base.createdAt) => ({ ...base, id, createdAt: at })
const nameOf = (f: Named) => `${f.createdAt.replace(/[:.]/g, '-')}_${f.id}.json`
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function until(cond: () => boolean, what: string) {
  for (let i = 0; i < 300 && !cond(); i++) await sleep(10)
  assert(cond(), `기다리다 시간 초과: ${what}`)
}
const ls = (d: string) => readdir(d).catch(() => [] as string[])
const put = async (inbox: string, f: Named) => {
  await mkdir(inbox, { recursive: true })
  await writeFile(join(inbox, nameOf(f)), JSON.stringify(f))
}
const changed = (w: { posts: readonly { event: string }[] }) => w.posts.filter((p) => p.event === 'board.changed').length

const stops: (() => void)[] = [] // 시험이 실패해도 interval 을 멈춘다
/** 보드는 inbox 옆 board\ 에 둔다(진짜 집 폴더를 건드리지 않게). */
const boardOf = (inbox: string) => join(dirname(inbox), 'board')
/** startBoard 를 띄우고, 돌려받은 stop 을 deactivate 에 잇는다. */
const boot = (inbox: string, host = mockHost(), everyMs = 20) => {
  let stop = () => {}
  stops.push(() => stop())
  return mountWorker({ default: (orca) => void (stop = startBoard(orca, inbox, boardOf(inbox), everyMs)), deactivate: () => stop() }, { host })
}
/** 새 임시 폴더에서 돌리고 지운다. */
async function inTmp(fn: (inbox: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), 'cb-worker-'))
  try {
    await fn(join(root, 'inbox'))
  } finally {
    stops.splice(0).forEach((stop) => stop())
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 20 }) // 멈춘 워커의 마지막 차례가 잠금을 막 지우는 중일 수 있다(Windows EPERM)
  }
}

/** 상태 표시줄과 보드를 함께 띄운다. cli · exec 는 가짜. */
const bootWithStatus = (inbox: string, cli: string | null, exec: Run, host = mockHost()) => {
  let stop = () => {}
  stops.push(() => stop())
  return mountWorker({
    default: (orca) => {
      const status = startStatus(orca, 'acme.concept-board', cli, exec)
      const stopBoard = startBoard(orca, inbox, boardOf(inbox), 20, status.added)
      stop = () => (stopBoard(), status.dispose())
    },
    deactivate: () => stop(),
  }, { host })
}
const texts = (host: ReturnType<typeof mockHost>) => host.callsOf('statusBar.update').map((p) => (p as { text: string }).text)

describe('status bar', () => {
  test('new diagrams count up while the panel is closed; pressing opens the panel through the CLI and resets to 0', () =>
    inTmp(async (inbox) => {
      const ran: string[][] = []
      const host = mockHost({ results: { 'statusBar.update': { ok: true } } })
      const worker = await bootWithStatus(inbox, 'C:/orca/resources/bin/orca.exe', async (f, a) => void ran.push([f, ...a]), host)
      await put(inbox, withId('t-0001-1'))
      await put(inbox, withId('t-0001-2'))
      await until(() => texts(host).includes('개념 보드 2'), 'count 2')
      await worker.command('open')
      assert.deepEqual(ran, [['C:/orca/resources/bin/orca.exe', 'plugin', 'open', 'acme.concept-board', '--panel', 'concept-board']])
      assert.equal(texts(host).at(-1), '개념 보드')
      await put(inbox, withId('t-0002-1', '2026-12-02T02:00:00.000Z'))
      await until(() => texts(host).at(-1) === '개념 보드 1', 'count 1 after reset')
      await worker.deactivate()
    }))

  test('no CLI found or the CLI failing: nothing opens, the count still resets, the failure is logged', () =>
    inTmp(async (inbox) => {
      const host = mockHost({ results: { 'statusBar.update': { ok: true } } })
      const none = await bootWithStatus(inbox, null, async () => assert.fail('부르면 안 된다'), host)
      await none.command('open')
      assert.ok(none.logs.some((l) => l.includes('CLI')))
      await none.deactivate()
      const failing = await bootWithStatus(inbox, 'x', async () => { throw new Error('exit 1') }, host)
      await put(inbox, withId('t-0001-1'))
      await until(() => texts(host).includes('개념 보드 1'), 'count 1')
      await failing.command('open')
      assert.ok(failing.logs.some((l) => l.includes('패널 열기 실패')))
      assert.equal(texts(host).at(-1), '개념 보드')
      await failing.deactivate()
    }))
})

describe('worker', () => {
  test('a file in the inbox reaches the panel and storage, and stops after deactivate', () =>
    inTmp(async (inbox) => {
      const host = mockHost()
      const worker = await boot(inbox, host)
      await put(inbox, withId('t-0001-1'))
      await until(() => changed(worker) > 0, 'board.changed')

      const last = worker.posts.at(-1)!
      assert.equal(last.event, 'board.changed')
      // 알림은 신호만: 그림을 실으면 256 KiB 한도에 걸려 버려진다
      assert.equal(last.payload ?? null, null)
      const view = (await worker.request('board.get')) as PanelView
      assert.deepEqual(view.now, ['t-0001-1'])
      // 보드는 디스크에, orca.storage 에는 두지 않는다(값 256 KiB · 전체 5 MiB 한도)
      assert.ok('t-0001-1' in (await loadBoard(boardOf(inbox))).diagrams)
      assert.equal(host.data().storage.board, undefined)
      assert.deepEqual(await ls(join(inbox, 'done')), [nameOf(withId('t-0001-1'))])

      await worker.deactivate()
      const n = worker.posts.length
      const later = withId('t-0002-1', '2026-12-02T02:00:00.000Z')
      await put(inbox, later)
      await sleep(150)
      assert.equal(worker.posts.length, n)
      assert.deepEqual((await ls(inbox)).sort(), [nameOf(later), 'done'])
    }))

  test('two workers on one board (Orca and the web board): every diagram and card is kept and both see all of them', () =>
    inTmp(async (inbox) => {
      const a = await boot(inbox)
      const b = await boot(inbox)
      const N = 12
      const tool = (i: number) => ({ id: 'm', label: `도구${i}`, kind: 'MCP 도구', part: { is: `${i}번 도구`, src: 's' } })
      for (let i = 1; i <= N; i++) {
        const f = { ...withId(`t-${i}-1`, new Date(Date.UTC(2026, 11, 2, 0, i)).toISOString()), nodes: [tool(i)] }
        await put(inbox, f)
        if (i % 3 === 0) await sleep(25) // 두 워커의 차례가 섞이게
      }
      const total = async (w: typeof a) => ((await w.request('board.get')) as PanelView).total
      for (let i = 0; i < 300 && ((await total(a)) < N || (await total(b)) < N); i++) await sleep(10)
      assert.deepEqual([await total(a), await total(b)], [N, N])
      const disk = await loadBoard(boardOf(inbox))
      assert.equal(Object.keys(disk.diagrams).length, N)
      assert.deepEqual(Object.keys(disk.cards).sort(), Array.from({ length: N }, (_, i) => `global:도구${i + 1}`).sort())
      assert.equal((await ls(inbox)).filter((n) => n.endsWith('.json')).length, 0)
      await a.deactivate()
      await b.deactivate()
      for (let i = 0; i < 100 && (await ls(boardOf(inbox))).includes('.lock'); i++) await sleep(10)
      assert.deepEqual(await ls(boardOf(inbox)), ['cards.json', 'diagrams']) // 잠금은 풀린다
    }))

  test('a board held by the other side is left for its turn', () =>
    inTmp(async (inbox) => {
      await mkdir(join(boardOf(inbox), '.lock'), { recursive: true })
      const worker = await boot(inbox)
      await put(inbox, withId('t-0001-1'))
      await sleep(150)
      assert.deepEqual(await ls(inbox), [nameOf(withId('t-0001-1'))])
      assert.equal(changed(worker), 0)
      await rm(join(boardOf(inbox), '.lock'), { recursive: true })
      await until(() => changed(worker) > 0, 'board.changed after the lock is gone')
      await worker.deactivate()
    }))

  test('save before move: when the board cannot be written the file stays in the inbox and is retried', () =>
    inTmp(async (inbox) => {
      // board 자리에 파일이 있으면 폴더를 못 만들어 저장이 실패한다
      await mkdir(dirname(inbox), { recursive: true })
      await writeFile(boardOf(inbox), 'not a folder')
      const worker = await boot(inbox)
      await put(inbox, withId('t-0001-1'))
      await until(() => worker.logs.length > 0, 'a logged failure')
      assert.deepEqual(await ls(inbox), [nameOf(withId('t-0001-1'))])
      assert.equal(changed(worker), 0)
      await rm(boardOf(inbox))
      await until(() => changed(worker) > 0, 'board.changed after retry')
      assert.deepEqual(await ls(join(inbox, 'done')), [nameOf(withId('t-0001-1'))])
      await worker.deactivate()
    }))

  test('a rejected file is posted and the broken file is moved', () =>
    inTmp(async (inbox) => {
      const worker = await boot(inbox)
      await mkdir(inbox, { recursive: true })
      await writeFile(join(inbox, 'a_broken.json'), '{"title":')
      await until(() => changed(worker) > 0, 'board.changed')
      const view = (await worker.request('board.get')) as PanelView
      assert.deepEqual(view.rejected, [{ name: 'a_broken.json', errors: ['JSON: 읽을 수 없다'] }])
      assert.deepEqual(await ls(join(inbox, 'rejected')), ['a_broken.json'])
      await worker.deactivate()
    }))

  test('a board in orca.storage (older version) moves to disk, then its key is deleted', () =>
    inTmp(async (inbox) => {
      const card = { is: '무엇', src: '설계', kind: '스킬', label: 'k', from: 'old-1' }
      const stored = { diagrams: { 'old-1': withId('old-1') }, cards: { 'global:k': card } }
      const host = mockHost({ storage: { board: stored as never } })
      const worker = await boot(inbox, host, 60_000)
      const view = (await worker.request('board.get')) as PanelView
      assert.deepEqual(view.now, ['old-1'])
      assert.deepEqual(await loadBoard(boardOf(inbox)), stored)
      assert.equal(host.data().storage.board, undefined)
      await worker.deactivate()
    }))

  test('moving is the same when it runs again after stopping halfway (key still there, disk half written)', () =>
    inTmp(async (inbox) => {
      const stored = { diagrams: { 'old-1': withId('old-1'), 'old-2': withId('old-2', '2026-12-02T03:00:00.000Z') }, cards: {} }
      // 앞선 실행이 old-1 만 디스크에 쓰고 키를 지우기 전에 멈춘 것과 같다
      const first = mockHost({ storage: { board: { diagrams: { 'old-1': stored.diagrams['old-1'] }, cards: {} } as never } })
      const w1 = await boot(inbox, first, 60_000)
      await w1.request('board.get')
      await w1.deactivate()
      const host = mockHost({ storage: { board: stored as never } })
      const worker = await boot(inbox, host, 60_000)
      const view = (await worker.request('board.get')) as PanelView
      assert.equal(view.total, 2)
      assert.deepEqual(Object.keys((await loadBoard(boardOf(inbox))).diagrams).sort(), ['old-1', 'old-2'])
      assert.equal(host.data().storage.board, undefined)
      await worker.deactivate()
    }))

  test('a stored value of the wrong shape is left alone and logged', () =>
    inTmp(async (inbox) => {
      const host = mockHost({ storage: { board: 'oops' } })
      const worker = await boot(inbox, host)
      const view = (await worker.request('board.get')) as PanelView
      assert.deepEqual(view.diagrams, {})
      assert.ok(worker.logs.length > 0)
      assert.equal(host.data().storage.board, 'oops')
      await worker.deactivate()
    }))

  test('a duplicate id (crash after save) still moves to done and does not post', () =>
    inTmp(async (inbox) => {
      const f = withId('t-0001-1')
      const stored = { diagrams: { 't-0001-1': f }, cards: {} }
      const worker = await boot(inbox, mockHost({ storage: { board: stored as never } }))
      await worker.request('board.get')
      await put(inbox, f)
      await sleep(150)
      assert.deepEqual(await ls(join(inbox, 'done')), [nameOf(f)])
      assert.equal(changed(worker), 0)
      await worker.deactivate()
    }))

  test('a rejected file that cannot be moved is listed and posted once', () =>
    inTmp(async (inbox) => {
      // rejected\ 자리에 같은 이름의 폴더가 있으면 옮기기가 매번 실패한다
      await mkdir(join(inbox, 'rejected', 'a_broken.json'), { recursive: true })
      await writeFile(join(inbox, 'a_broken.json'), '{"title":')
      const worker = await boot(inbox)
      await until(() => changed(worker) > 0, 'board.changed')
      const logged = worker.logs.length
      await until(() => worker.logs.length >= logged + 2, 'two more ticks')
      assert.deepEqual(await ls(inbox), ['a_broken.json', 'rejected'])
      const view = (await worker.request('board.get')) as PanelView
      assert.deepEqual(view.rejected.map((r) => r.name), ['a_broken.json'])
      assert.equal(changed(worker), 1)
      await worker.deactivate()
    }))

  test('board.get fails while storage cannot be read, then gives the stored board', () =>
    inTmp(async (inbox) => {
      let fail = true
      const stored = { diagrams: { 'old-1': withId('old-1') }, cards: {} }
      const host = mockHost({
        results: {
          'storage.get': () => {
            if (fail) throw new Error('저장소 잠김')
            return { value: stored }
          },
        },
      })
      const worker = await boot(inbox, host, 60_000)
      await assert.rejects(worker.request('board.get'))
      fail = false
      const view = (await worker.request('board.get')) as PanelView
      assert.deepEqual(Object.keys(view.diagrams), ['old-1'])
      await worker.deactivate()
    }))

  test('a board.get answer near the 1 MiB limit is logged once', () =>
    inTmp(async (inbox) => {
      // 형식이 길이를 묶지 않는 칸(session)으로 크게 만든다
      const huge = { ...withId('big-1'), session: 'x'.repeat(850_000) }
      const worker = await boot(inbox, mockHost({ storage: { board: { diagrams: { 'big-1': huge }, cards: {} } as never } }), 60_000)
      await worker.request('board.get')
      await worker.request('board.get')
      assert.equal(worker.logs.filter((l) => l.includes('board.get')).length, 1)
      await worker.deactivate()
    }))
})

describe('focus', () => {
  const row = (id: string, name: string, path: string) => ({ id, kind: 'worktree' as const, name, project: 'proj', projectId: 'p1', path, branch: name, hostId: 'local' })
  const ctx = (workspaceId: string) => ({ context: { workspaceId, branch: 'b', displayName: 'n', terminals: [] } })
  // 그림의 workspacePath 는 C:\…, 목록은 C:/… (실제 Orca 와 같다)
  const at = (ws: 'a' | 'b', turn: number) => ({
    ...withId(`t-000${turn}-1`, `2026-12-02T0${turn}:00:00.000Z`), turnId: `t-000${turn}`, session: ws, workspacePath: `C:\\w\\${ws}`,
  })
  const get = (w: { request(name: 'board.get'): Promise<unknown> }) => w.request('board.get') as Promise<PanelView>
  const group = (v: PanelView, name: string) => v.sessions.find((s) => s.name === name)!
  // 구독하자마자 지금 포커스가 한 번 와서 board.changed 가 먼저 나갈 수 있다: 그림 수로 기다린다
  const holding = async (w: { request(name: 'board.get'): Promise<unknown> }, total: number) => {
    let v: PanelView | undefined
    await until(() => (void get(w).then((x) => (v = x)), v?.total === total), `${total} diagrams`)
    return v!
  }

  test('main follows the focused workspace, groups show the Orca name, a new diagram elsewhere marks its group', () =>
    inTmp(async (inbox) => {
      const rows = [row('w:a', 'A 이름', 'C:/w/a'), row('w:b', 'B 이름', 'C:/w/b/')]
      const host = mockHost({ results: { 'workspace.list': { workspaces: rows, truncated: false } } })
      const worker = await boot(inbox, host)
      await put(inbox, at('a', 1))
      await put(inbox, at('b', 2))
      await holding(worker, 2)
      // 포커스를 모르면 어디서 왔든 가장 최근
      assert.deepEqual((await get(worker)).now, ['t-0002-1'])

      let n = changed(worker)
      await worker.emit('workspace.changed', ctx('w:a'))
      await until(() => changed(worker) > n, 'board.changed after focus')
      let v = await get(worker)
      assert.deepEqual([v.now, v.focus], [['t-0001-1'], 'w:a'])
      assert.deepEqual([group(v, 'a').label, group(v, 'b').label], ['proj · A 이름', 'proj · B 이름'])

      await put(inbox, at('b', 3))
      v = await holding(worker, 3)
      assert.deepEqual(v.now, ['t-0001-1'])
      assert.deepEqual([group(v, 'a').fresh, group(v, 'b').fresh], [false, true])

      n = changed(worker)
      await worker.emit('workspace.changed', ctx('w:b'))
      await until(() => changed(worker) > n, 'board.changed after the second focus')
      v = await get(worker)
      assert.deepEqual([v.now, group(v, 'b').fresh], [['t-0003-1'], false])
      await worker.deactivate()
    }))

  test('names show for a board already on disk, with focus unknown from the start', () =>
    inTmp(async (inbox) => {
      const first = await boot(inbox)
      await put(inbox, at('a', 1))
      await holding(first, 1)
      await first.deactivate()
      // 다시 켤 때는 새 그림도 포커스 알림도 없다
      const host = mockHost({ results: { 'workspace.list': { workspaces: [row('w:a', 'A 이름', 'C:/w/a')], truncated: false } } })
      const worker = await boot(inbox, host)
      const v = await get(worker)
      assert.deepEqual([v.focus, group(v, 'a').label], [null, 'proj · A 이름'])
      await worker.deactivate()
    }))

  test('workspace.list failing: names stay, main is the newest, the failure is logged once', () =>
    inTmp(async (inbox) => {
      const host = mockHost({ results: { 'workspace.list': () => { throw new Error('down') } } })
      const worker = await boot(inbox, host)
      await put(inbox, at('a', 1))
      await holding(worker, 1)
      const n = changed(worker)
      await worker.emit('workspace.changed', ctx('w:a'))
      await until(() => changed(worker) > n, 'board.changed after focus')
      const v = await get(worker)
      assert.deepEqual([v.now, group(v, 'a').label], [['t-0001-1'], 'a'])
      assert.equal(worker.logs.filter((l) => l.includes('작업공간 목록')).length, 1)
      await worker.deactivate()
    }))
})

describe('token usage', () => {
  test('usage.get answers today\'s sums and the saver flag from the usage folder', () =>
    inTmp(async (inbox) => {
      const dir = join(dirname(inbox), 'usage')
      const now = new Date(2026, 11, 8, 13)
      await mkdir(join(dir, '2026-12-08'), { recursive: true })
      const rec = (kind: string, more: object) => JSON.stringify({ v: 1, at: now.toISOString(), sid: 's', saver: true, kind, ...more })
      await writeFile(join(dir, '2026-12-08', 's-1.json'), rec('classify', { in: 120 }))
      await writeFile(join(dir, '2026-12-08', 's-2.json'), rec('fallback', { in: 900, out: 100, cacheRead: 0, cacheWrite: 0 }))
      await writeFile(join(dir, 'saver.json'), JSON.stringify({ saver: true }))
      let stop = () => {}
      stops.push(() => stop())
      const worker = await mountWorker({ default: (orca) => void (stop = startUsage(orca, dir, () => now)), deactivate: () => stop() })
      const u = (await worker.request('usage.get')) as UsageToday
      assert(u.day === '2026-12-08' && u.total === 1120 && u.saver === true, JSON.stringify(u))
    }))
})
