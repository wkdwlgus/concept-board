// 로컬 웹 보드 서버. Orca 패널 화면(panel/)을 그대로 내주고, 패널이 Orca 에 묻던 길(plugin.request · plugin.on)만 HTTP + SSE 로 바꾼다.
// 보드 처리는 Orca 워커의 startBoard 를 그대로 돌린다: 워커 API 중 그것이 쓰는 부분만 흉내 낸다.
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { norm } from '../../orca-plugin/src/lib/focus'
import { startBoard } from '../../orca-plugin/src/lib/scan'
import { loadBoard } from '../../orca-plugin/src/lib/store'
import { readUsage } from '../../orca-plugin/src/lib/usage'
import { Follow, sessionsOf } from './follow'
import { fileIn, hostOk, inject, REQUESTS, typeOf, TYPES } from './guard'

export const APP = 'concept-board'
export const DEFAULT_PORT = 47615

export type Options = {
  port: number
  inbox: string
  boardDir: string
  focusFile: string
  /** 모드가 쓰는 토큰 기록 폴더(패널의 usage.get) */
  usageDir: string
  panelDir: string
  version: string
  log: (line: string) => void
  /** 브라우저 탭이 하나도 없이 이만큼 지나면 끈다. 다음 그림이 오면 모드가 다시 띄운다. */
  idleMs?: number
  everyMs?: number
}

type Listener = (event: string, data: unknown) => void

/** startBoard 가 쓰는 워커 API 만: 저장소(옛 판 보드 옮기기)는 없음, 작업공간 목록은 따라가는 곳 하나. */
function webOrca(log: (line: string) => void) {
  const handlers = new Map<string, (input: unknown) => unknown>()
  const listeners = new Set<Listener>()
  let onWorkspace: ((e: { context: { workspaceId: string | null } }) => unknown) | null = null
  let rows: { id: string; name: string; project: null; path: string }[] = []
  const orca = {
    log,
    storage: { get: async () => null, delete: async () => {} },
    host: {
      call: async (method: string) => {
        if (method === 'workspace.list') return { workspaces: rows }
        throw new Error(`웹 보드에는 없는 호출: ${method}`)
      },
    },
    events: {
      on: (_name: string, cb: typeof onWorkspace) => {
        onWorkspace = cb
        return { dispose: () => (onWorkspace = null) }
      },
    },
    panels: {
      handle: (name: string, fn: (input: unknown) => unknown) => {
        handlers.set(name, fn)
        return { dispose: () => handlers.delete(name) }
      },
      post: (event: string, data: unknown) => listeners.forEach((l) => l(event, data)),
    },
  }
  return {
    orca: orca as unknown as OrcaWorkerApi,
    request: async (name: string, input: unknown) => {
      const h = handlers.get(name)
      if (!h) throw Object.assign(new Error(`없는 요청: ${name}`), { code: 'invalid_params' })
      return h(input)
    },
    listen: (l: Listener) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    /** 메인으로 볼 작업공간을 Orca 의 포커스 알림처럼 넣는다. */
    focus: async (path: string | null) => {
      rows = path === null ? [] : [{ id: norm(path), name: '', project: null, path }]
      await onWorkspace?.({ context: { workspaceId: path === null ? null : norm(path) } })
    },
  }
}

const readBody = (req: IncomingMessage, max = 64 * 1024) =>
  new Promise<string>((ok, fail) => {
    let size = 0
    const parts: Buffer[] = []
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > max) {
        fail(new Error('too large'))
        req.destroy()
      } else parts.push(c)
    })
    req.on('end', () => ok(Buffer.concat(parts).toString('utf8')))
    req.on('error', fail)
  })

const json = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

export type Running = { url: string; port: number; close: () => Promise<void>; closed: Promise<void> }

/** 127.0.0.1 에만 묶는다. 포트를 이미 누가 쓰면 EADDRINUSE 로 실패한다(그것이 "하나만 뜨기"다). */
export async function serve(o: Options): Promise<Running> {
  const web = webOrca(o.log)
  const stopBoard = startBoard(web.orca, o.inbox, o.boardDir, o.everyMs ?? 2000)
  // Orca 워커의 startUsage 와 같은 일: 패널이 토큰 하루 합계를 묻는다
  web.orca.panels.handle('usage.get', () => readUsage(o.usageDir, new Date()))
  const follow = new Follow()
  const clients = new Set<ServerResponse>()
  let bound = o.port
  const send = (res: ServerResponse, event: string, data: unknown) => res.write(`event: ${event}
data: ${JSON.stringify(data)}

`)
  const stopListen = web.listen((event, data) => clients.forEach((c) => send(c, event, data)))

  /** 따라가기 상태를 바꾸고, 메인이 바뀌었으면 보드에 알리고, 브라우저에 새 상태를 보낸다. */
  const update = async (change: () => boolean) => {
    const before = follow.target
    if (!change()) return
    if (follow.target !== before) await web.focus(follow.target)
    clients.forEach((c) => send(c, 'follow', follow.state()))
  }
  const readFocus = async () => {
    const raw = await readFile(o.focusFile, 'utf8').catch(() => '')
    await update(() => follow.read(raw))
  }
  await readFocus()
  const poll = setInterval(() => void readFocus().catch((e) => o.log(`focus.json 읽기 실패: ${String(e)}`)), 1000)

  const page = async () => inject(await readFile(join(o.panelDir, 'index.html'), 'utf8'))

  const server = createServer(async (req, res) => {
    try {
      if (!hostOk(req.headers.host, bound)) return json(res, 403, { error: 'host' })
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      const route = `${req.method} ${url.pathname}`
      if (route === 'GET /api/hello') return json(res, 200, { app: APP, version: o.version })
      if (route === 'GET /api/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive' })
        res.write(': ok\n\n')
        clients.add(res)
        send(res, 'follow', follow.state())
        idle.refresh()
        req.on('close', () => {
          clients.delete(res)
          idle.refresh()
        })
        return
      }
      if (route === 'GET /api/sessions') return json(res, 200, { ...follow.state(), sessions: sessionsOf(Object.values((await loadBoard(o.boardDir)).diagrams)) })
      if (req.method === 'POST') {
        // 다른 사이트의 form 전송(단순 요청)은 JSON 이 아니라 여기서 막힌다
        if (!String(req.headers['content-type']).startsWith('application/json')) return json(res, 415, { error: 'json only' })
        const body = JSON.parse((await readBody(req)) || '{}') as Record<string, unknown>
        if (url.pathname === '/api/request') {
          if (!REQUESTS.includes(body.name as string)) return json(res, 400, { error: `없는 요청: ${String(body.name)}` })
          try {
            return json(res, 200, await web.request(body.name as string, body.input))
          } catch (e) {
            const code = (e as { code?: string }).code
            return json(res, code === 'invalid_params' ? 400 : 500, { error: String((e as Error).message ?? e) })
          }
        }
        if (url.pathname === '/api/pin') {
          if (body.path !== null && typeof body.path !== 'string') return json(res, 400, { error: 'path 는 글 또는 null' })
          await update(() => (follow.setPin(body.path as string | null), true))
          return json(res, 200, follow.state())
        }
        if (url.pathname === '/api/quit') {
          json(res, 200, { ok: true })
          void close()
          return
        }
      }
      if (req.method !== 'GET') return json(res, 405, { error: 'method' })
      if (url.pathname === '/' || url.pathname === '/index.html') {
        res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' })
        return res.end(await page())
      }
      const file = fileIn(o.panelDir, url.pathname)
      const type = file && typeOf(file)
      if (!file || !type) return json(res, 404, { error: 'not found' })
      const data = await readFile(file).catch(() => null)
      if (data === null) return json(res, 404, { error: 'not found' })
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' })
      res.end(data)
    } catch (e) {
      o.log(`요청 처리 실패 ${req.method} ${req.url}: ${String(e)}`)
      if (!res.headersSent) json(res, 400, { error: 'bad request' })
      else res.end()
    }
  })

  // 브라우저 탭이 하나도 없이 idleMs 가 지나면 끈다. 탭이 있으면 늘 미룬다.
  const idle = setTimeout(() => (clients.size === 0 ? void close() : idle.refresh()), o.idleMs ?? 30 * 60_000)
  const keepAlive = setInterval(() => clients.forEach((c) => c.write(': ping\n\n')), 25_000)

  let done!: () => void
  const closed = new Promise<void>((r) => (done = r))
  let closing: Promise<void> | undefined
  const close = () =>
    (closing ??= (async () => {
      clearInterval(poll)
      clearInterval(keepAlive)
      clearTimeout(idle)
      stopListen()
      stopBoard()
      clients.forEach((c) => c.end())
      await new Promise<void>((r) => server.close(() => r()))
      done()
    })())

  await new Promise<void>((ok, fail) => {
    server.once('error', fail)
    server.listen(o.port, '127.0.0.1', () => {
      server.off('error', fail)
      ok()
    })
  }).catch((e) => {
    clearInterval(poll)
    clearInterval(keepAlive)
    clearTimeout(idle)
    stopListen()
    stopBoard()
    throw e
  })
  bound = (server.address() as { port: number }).port
  return { url: `http://127.0.0.1:${bound}/`, port: bound, close, closed }
}
