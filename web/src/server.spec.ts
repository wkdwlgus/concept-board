import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import cases from '../../format/fixtures/cases.json' with { type: 'json' }
import type { PanelView } from '../../orca-plugin/src/lib/view'
import { APP, DEFAULT_PORT, serve, type Running } from './server'

type Res = { status: number; body: string; type: string }
function call(port: number, method: string, path: string, opts: { host?: string; body?: unknown; type?: string } = {}): Promise<Res> {
  return new Promise((ok, fail) => {
    const body = opts.body === undefined ? undefined : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body)
    const headers: Record<string, string> = { host: opts.host ?? `127.0.0.1:${port}` }
    if (body !== undefined) headers['content-type'] = opts.type ?? 'application/json'
    const req = request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
      let text = ''
      res.setEncoding('utf8')
      res.on('data', (c) => (text += c))
      res.on('end', () => ok({ status: res.statusCode!, body: text, type: String(res.headers['content-type']) }))
    })
    req.on('error', fail)
    req.end(body)
  })
}
const getJson = async (port: number, path: string) => JSON.parse((await call(port, 'GET', path)).body)
const post = async (port: number, path: string, body: unknown) => {
  const r = await call(port, 'POST', path, { body })
  return { status: r.status, body: JSON.parse(r.body) }
}

/** SSE 를 열어 받은 이벤트를 모은다. */
function sse(port: number) {
  const got: { event: string; data: unknown }[] = []
  let buf = ''
  let close = () => {}
  const ready = new Promise<void>((ok) => {
    const req = request({ host: '127.0.0.1', port, path: '/api/events', headers: { host: `127.0.0.1:${port}` } }, (res) => {
      res.setEncoding('utf8')
      res.on('data', (c: string) => {
        buf += c
        let i
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i)
          buf = buf.slice(i + 2)
          const ev = /^event: (.*)$/m.exec(block)
          const data = /^data: (.*)$/m.exec(block)
          if (ev && data) got.push({ event: ev[1], data: JSON.parse(data[1]) })
        }
      })
      ok()
    })
    req.on('error', () => {})
    req.end()
    close = () => req.destroy()
  })
  return { got, ready, close: () => close() }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function until(cond: () => boolean | Promise<boolean>, what: string) {
  for (let i = 0; i < 300; i++) {
    if (await cond()) return
    await sleep(10)
  }
  throw new Error(`기다리다 시간 초과: ${what}`)
}

const base = cases.cases.find((c) => c.name === 'valid-base')!.file as Record<string, unknown>
const diagram = (id: string, workspacePath: string, session: string, createdAt: string) => ({ ...structuredClone(base), id, turnId: `turn-${id}`, workspacePath, session, createdAt })
const nameOf = (f: { createdAt: string; id: string }) => `${f.createdAt.replace(/[:.]/g, '-')}_${f.id}.json`

let root = ''
let dirs: { inbox: string; boardDir: string; focusFile: string; usageDir: string; panelDir: string }
let running: Running[] = []
const logs: string[] = []
const start = async (extra: Partial<Parameters<typeof serve>[0]> = {}) => {
  const s = await serve({ port: 0, version: 'v-test', log: (l) => void logs.push(l), everyMs: 20, ...dirs, ...extra })
  running.push(s)
  return s
}
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'cb-web-'))
  dirs = { inbox: join(root, 'inbox'), boardDir: join(root, 'board'), focusFile: join(root, 'focus.json'), usageDir: join(root, 'usage'), panelDir: join(root, 'panel') }
  await mkdir(join(dirs.panelDir, 'vendor'), { recursive: true })
  await writeFile(join(dirs.panelDir, 'index.html'), '<html><head><title>t</title></head><body></body></html>')
  await writeFile(join(dirs.panelDir, 'panel.js'), 'export {}')
  await writeFile(join(dirs.panelDir, 'draw.spec.ts'), 'test')
  await writeFile(join(dirs.panelDir, 'notes.txt'), 'x')
  await writeFile(join(dirs.panelDir, 'vendor', 'font.woff2'), 'w')
  await writeFile(join(root, 'secret.js'), 'secret')
  logs.length = 0
})
afterEach(async () => {
  await Promise.all(running.map((s) => s.close()))
  running = []
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 20 })
})

test('the default port and app name', () => {
  expect([DEFAULT_PORT, APP]).toEqual([47615, 'concept-board'])
})

describe('server', () => {
  test('answers hello on 127.0.0.1 with its version', async () => {
    const s = await start()
    expect(s.url).toBe(`http://127.0.0.1:${s.port}/`)
    expect(await getJson(s.port, '/api/hello')).toEqual({ app: 'concept-board', version: 'v-test' })
  })

  test('a second server on the same port fails (only one runs)', async () => {
    const s = await start()
    await expect(start({ port: s.port })).rejects.toMatchObject({ code: 'EADDRINUSE' })
  })

  test('a request naming another host is refused (DNS rebinding)', async () => {
    const s = await start()
    const r = await call(s.port, 'GET', '/api/hello', { host: 'evil.example' })
    expect(r.status).toBe(403)
    expect((await call(s.port, 'GET', '/api/hello', { host: `localhost:${s.port}` })).status).toBe(200)
  })

  test('the page is the panel with the shim; panel files are served; tests, other types, missing files and the outside are not', async () => {
    const s = await start()
    const page = await call(s.port, 'GET', '/')
    expect([page.status, page.type]).toEqual([200, 'text/html; charset=utf-8'])
    expect(page.body).toContain('<script src="./shim.js"></script></head>')
    expect((await call(s.port, 'GET', '/index.html')).body).toBe(page.body)
    const js = await call(s.port, 'GET', '/panel.js')
    expect([js.status, js.type, js.body]).toEqual([200, 'text/javascript; charset=utf-8', 'export {}'])
    expect((await call(s.port, 'GET', '/vendor/font.woff2')).type).toBe('font/woff2')
    for (const p of ['/draw.spec.ts', '/notes.txt', '/nothing.js', '/../secret.js', '/%2e%2e/secret.js']) {
      expect([p, (await call(s.port, 'GET', p)).status]).toEqual([p, 404])
    }
  })

  test('POST must be JSON (a plain form from another site is refused); other methods are refused', async () => {
    const s = await start()
    expect((await call(s.port, 'POST', '/api/pin', { body: 'path=x', type: 'application/x-www-form-urlencoded' })).status).toBe(415)
    expect((await call(s.port, 'POST', '/api/request', { body: '{', type: 'application/json' })).status).toBe(400)
    expect((await call(s.port, 'PUT', '/')).status).toBe(405)
    expect((await call(s.port, 'POST', '/api/nothing', { body: {} })).status).toBe(405)
  })

  test('board.get and board.page go to the board; other names and bad input are 400', async () => {
    const s = await start()
    const v = await post(s.port, '/api/request', { name: 'board.get' })
    expect([v.status, (v.body as PanelView).total]).toEqual([200, 0])
    expect((await post(s.port, '/api/request', { name: 'board.page', input: { group: 'hard', offset: 0 } })).status).toBe(200)
    expect(await post(s.port, '/api/request', { name: 'board.page', input: { group: 'hard', offset: -1 } })).toEqual({ status: 400, body: { error: 'group 은 글, offset 은 0 이상 정수' } })
    expect(await post(s.port, '/api/request', { name: 'workspace.list' })).toEqual({ status: 400, body: { error: '없는 요청: workspace.list' } })
  })

  test('usage.get sums today from the usage folder, like the Orca worker', async () => {
    const s = await start()
    const empty = (await post(s.port, '/api/request', { name: 'usage.get' })).body as { day: string; total: number; saver: unknown }
    expect([empty.total, empty.saver]).toEqual([0, null])
    const dir = join(dirs.usageDir, empty.day)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 's1-1.json'), JSON.stringify({ v: 1, kind: 'diagram', session: 's1', at: new Date().toISOString(), out: 120 }))
    const v = (await post(s.port, '/api/request', { name: 'usage.get' })).body as { diagram: { n: number; out: number } }
    expect(v.diagram).toEqual({ n: 1, out: 120 })
  })

  test('a board failure is a 500 with the reason', async () => {
    await mkdir(dirs.boardDir, { recursive: true })
    await writeFile(join(dirs.boardDir, 'cards.json'), '[]')
    const s = await start()
    const r = await post(s.port, '/api/request', { name: 'board.get' })
    expect(r).toEqual({ status: 500, body: { error: 'cards.json 의 모양이 다르다' } })
  })

  test('a diagram in the inbox reaches the browser as board.changed, then board.get has it', async () => {
    const s = await start()
    const ev = sse(s.port)
    await ev.ready
    const f = diagram('t-1-1', 'C:\\w\\app', 'app', '2026-12-08T01:00:00.000Z')
    await mkdir(dirs.inbox, { recursive: true })
    await writeFile(join(dirs.inbox, nameOf(f)), JSON.stringify(f))
    await until(() => ev.got.some((e) => e.event === 'board.changed'), 'board.changed')
    const v = (await post(s.port, '/api/request', { name: 'board.get' })).body as PanelView
    expect(v.now).toEqual(['t-1-1'])
    expect(await readdir(join(dirs.inbox, 'done'))).toEqual([nameOf(f)])
    ev.close()
  })

  test('main follows the session that last got the focus; pinning stops following; unpinning follows again', async () => {
    await mkdir(dirs.inbox, { recursive: true })
    const a = diagram('t-a-1', 'C:\\w\\a', 'a', '2026-12-08T01:00:00.000Z')
    const b = diagram('t-b-1', 'C:\\w\\b', 'b', '2026-12-08T02:00:00.000Z')
    for (const f of [a, b]) await writeFile(join(dirs.inbox, nameOf(f)), JSON.stringify(f))
    const s = await start()
    const now = async () => ((await post(s.port, '/api/request', { name: 'board.get' })).body as PanelView).now
    await until(async () => (await now()).length > 0, 'board loaded')
    expect(await now()).toEqual(['t-b-1']) // 아무도 포커스를 알리지 않았으면 가장 최근 그림
    const ev = sse(s.port)
    await ev.ready
    expect(ev.got[0]).toEqual({ event: 'follow', data: { pin: null, follow: null, target: null } })

    const rec = { session: 'a', workspacePath: 'C:\\w\\a', at: '2026-12-08T03:00:00.000Z', why: 'focus' }
    await writeFile(dirs.focusFile, JSON.stringify(rec))
    await until(async () => (await now())[0] === 't-a-1', 'main follows a')
    await until(() => ev.got.some((e) => e.event === 'follow' && (e.data as { target: string }).target === 'C:\\w\\a'), 'follow event')

    const pinned = await post(s.port, '/api/pin', { path: 'C:\\w\\b' })
    expect(pinned).toEqual({ status: 200, body: { pin: 'c:/w/b', follow: rec, target: 'c:/w/b' } })
    await until(async () => (await now())[0] === 't-b-1', 'pinned to b')
    // 고정한 동안 포커스가 바뀌어도 메인은 그대로
    await writeFile(dirs.focusFile, JSON.stringify({ ...rec, at: '2026-12-08T04:00:00.000Z' }))
    await sleep(1300)
    expect(await now()).toEqual(['t-b-1'])

    const unpinned = await post(s.port, '/api/pin', { path: null })
    expect(unpinned.body.pin).toBeNull()
    expect(unpinned.body.target).toBe('C:\\w\\a')
    await until(async () => (await now())[0] === 't-a-1', 'follows a again')
    expect((await post(s.port, '/api/pin', { path: 3 })).status).toBe(400)
    ev.close()
  })

  test('a broken focus.json keeps what it followed', async () => {
    const rec = { session: 'a', workspacePath: 'C:\\w\\a', at: '2026-12-08T03:00:00.000Z', why: 'prompt' }
    await writeFile(dirs.focusFile, JSON.stringify(rec))
    const s = await start()
    expect((await getJson(s.port, '/api/sessions')).target).toBe('C:\\w\\a')
    await writeFile(dirs.focusFile, '{"session":')
    await sleep(1300)
    expect((await getJson(s.port, '/api/sessions')).follow).toEqual(rec)
  })

  test('sessions to pin come from the board on disk', async () => {
    const s = await start()
    await mkdir(dirs.inbox, { recursive: true })
    const f = diagram('t-1-1', 'C:\\w\\app', 'app', '2026-12-08T01:00:00.000Z')
    await writeFile(join(dirs.inbox, nameOf(f)), JSON.stringify(f))
    await until(async () => (await getJson(s.port, '/api/sessions')).sessions.length === 1, 'session listed')
    expect((await getJson(s.port, '/api/sessions')).sessions).toEqual([{ path: 'c:/w/app', name: 'app', last: '2026-12-08T01:00:00.000Z' }])
  })

  test('with no browser tab it stops after idleMs; an open tab keeps it running', async () => {
    const lonely = await start({ idleMs: 100 })
    await lonely.closed
    const kept = await start({ idleMs: 100 })
    const ev = sse(kept.port)
    await ev.ready
    await sleep(300)
    expect((await call(kept.port, 'GET', '/api/hello')).status).toBe(200)
    ev.close()
    await kept.closed
  })

  test('quit stops it (an older version being replaced)', async () => {
    const s = await start()
    expect(await post(s.port, '/api/quit', {})).toEqual({ status: 200, body: { ok: true } })
    await s.closed
    await expect(call(s.port, 'GET', '/api/hello')).rejects.toThrow()
  })
})
