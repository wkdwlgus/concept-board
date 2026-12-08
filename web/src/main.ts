// node server.mjs ensure : 떠 있으면 주소만, 없으면 뒤에서 띄우고 주소를 찍는다(모드가 부른다).
// node server.mjs serve  : 이 프로세스가 서버가 된다.
// node server.mjs stop   : 떠 있는 서버를 끈다.
import { spawn } from 'node:child_process'
import { appendFile, mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defaultInbox } from '../../orca-plugin/src/lib/scan'
import { defaultBoardDir } from '../../orca-plugin/src/lib/store'
import { ensure, type Hello } from './ensure'
import { APP, DEFAULT_PORT, serve } from './server'

declare const __VERSION__: string

const home = join(homedir(), '.orca-concept-board')
const port = Number(process.env.CONCEPT_BOARD_PORT) || DEFAULT_PORT
const self = fileURLToPath(import.meta.url)
const log = (line: string) => void mkdir(home, { recursive: true }).then(() => appendFile(join(home, 'web.log'), `${new Date().toISOString()} ${line}\n`)).catch(() => {})

async function hello(): Promise<Hello> {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/hello`, { signal: AbortSignal.timeout(1000) })
    const b = (await r.json()) as { app?: string; version?: string }
    return b.app === APP && typeof b.version === 'string' ? { version: b.version } : 'other'
  } catch (e) {
    // 받는 곳이 없으면(연결 거부 · 시간 초과) null, 무언가 답했는데 우리 것이 아니면 other
    return (e as Error).name === 'SyntaxError' ? 'other' : null
  }
}

const quit = () =>
  fetch(`http://127.0.0.1:${port}/api/quit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(
    () => {},
    () => {},
  )

async function main(cmd: string | undefined): Promise<number> {
  if (cmd === 'serve') {
    try {
      const s = await serve({
        port,
        inbox: defaultInbox(),
        boardDir: defaultBoardDir(),
        focusFile: join(home, 'focus.json'),
        usageDir: join(home, 'usage'),
        panelDir: fileURLToPath(new URL('./panel/', import.meta.url)),
        version: __VERSION__,
        log,
      })
      log(`시작 ${s.url} (판 ${__VERSION__})`)
      await s.closed
      log('끝')
      return 0
    } catch (e) {
      // 거의 동시에 둘이 띄우면 늦은 쪽은 포트를 못 잡는다: 먼저 뜬 것을 쓰면 된다
      if ((e as NodeJS.ErrnoException).code === 'EADDRINUSE') return 0
      log(`시작 실패: ${String(e)}`)
      return 1
    }
  }
  if (cmd === 'ensure') {
    const r = await ensure(port, __VERSION__, {
      hello,
      quit,
      start: () => spawn(process.execPath, [self, 'serve'], { detached: true, stdio: 'ignore', windowsHide: true }).unref(),
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    })
    if ('error' in r) {
      process.stderr.write(r.error + '\n')
      return 1
    }
    process.stdout.write(r.url + '\n')
    return 0
  }
  if (cmd === 'stop') {
    await quit()
    return 0
  }
  process.stderr.write('쓰는 법: node server.mjs ensure | serve | stop\n')
  return 2
}

process.exitCode = await main(process.argv[2])
