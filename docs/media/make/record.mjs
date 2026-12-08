// README 그림 · GIF 를 만든다: 꾸민 예시(diagrams.json)를 임시 홈의 웹 보드 서버에 넣고, 헤드리스 Chrome 으로 찍는다.
// 터미널 장면은 보드 페이지 왼쪽에 꾸민 터미널을 끼워 연출한다(실제 세션 화면이 아니다).
// node docs/media/make/record.mjs <작업 폴더>   → <작업 폴더>/<장면>/ 에 프레임(png)과 frames.json, 정지 그림은 바로 png
// 그다음 python docs/media/make/gif.py <작업 폴더> docs/media
// 필요한 것: mod/web 빌드물, Chrome(CHROME 환경 변수로 경로를 바꾼다). Windows 에서만 돌려 봤다.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '..', '..', '..')
const work = resolve(process.argv[2] ?? join(repo, '.media-work'))
const only = process.argv[3] ?? ''
const PORT = 47698
const CDP = 9334
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const data = JSON.parse(readFileSync(join(here, 'diagrams.json'), 'utf8'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- 보드 서버 (임시 홈) ----
const home = join(work, 'home')
const cb = join(home, '.orca-concept-board')
let server
function startServer() {
  rmSync(home, { recursive: true, force: true })
  mkdirSync(join(cb, 'inbox'), { recursive: true })
  usage(false)
  server = spawn(process.execPath, [join(repo, 'mod', 'web', 'server.mjs'), 'serve'], {
    env: { ...process.env, USERPROFILE: home, HOME: home, CONCEPT_BOARD_PORT: String(PORT) },
    stdio: 'ignore',
  })
}
const pathOf = (s) => data.sessions[s] ?? `C:\\work\\${s}`
function put(key, agoMin = null) {
  const d = data.diagrams.find((x) => x.key === key)
  const at = new Date(Date.now() - (agoMin ?? d.ago) * 60_000).toISOString()
  const file = {
    v: 1, id: `${key}-1`, session: d.session, sessionKind: 'workspace', workspacePath: pathOf(d.session), project: d.session,
    createdAt: at, turnId: key, reask: d.reask, via: d.via, title: d.title, nodes: d.nodes, edges: d.edges,
  }
  writeFileSync(join(cb, 'inbox', `${at.replace(/[:.]/g, '-')}_${file.id}.json`), JSON.stringify(file, null, 2))
}
// 꾸민 토큰 기록(docs/format-v1.md 7절): 보드 표시줄의 「토큰 ≈N」 과 「절약 모드」 가 이것을 읽는다
function usage(saver) {
  const now = new Date()
  const p2 = (n) => String(n).padStart(2, '0')
  const dir = join(cb, 'usage', `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const at = now.toISOString()
  const rows = [
    ...Array.from({ length: 14 }, (_, i) => ({ kind: 'classify', est: true, chars: 30 + i, in: 42 + (i % 5) * 3, label: i % 3 ? 'none' : 'concept' })),
    ...Array.from({ length: 9 }, (_, i) => ({ kind: 'skip', est: true, reason: ['short', 'command', 'saver'][i % 3], chars: 8 + i, in: 30 + i })),
    ...Array.from({ length: 5 }, (_, i) => ({ kind: 'diagram', est: true, via: 'agent', chars: 1500 + i * 120, out: 560 + i * 45 })),
    { kind: 'fallback', est: false, promptChars: 2400, in: 1850, out: 520, cacheRead: 0, cacheWrite: 0, ok: true },
    ...Array.from({ length: 6 }, (_, i) => ({ kind: 'turn', est: false, in: 3200 + i * 150, out: 900 + i * 80, cacheRead: 18000, cacheWrite: 1200, drew: true })),
    ...['s1', 's2', 's3'].map(() => ({ kind: 'tool', est: true, chars: 2100, in: 700 })),
  ]
  rows.forEach((r, i) => writeFileSync(join(dir, `demo-${i + 1}.json`), JSON.stringify({ v: 1, at, sid: 'demo', saver, ...r })))
  writeFileSync(join(cb, 'usage', 'saver.json'), JSON.stringify({ saver, at }))
}
function follow(session) {
  const rec = { session, workspacePath: pathOf(session), at: new Date().toISOString(), why: 'focus' }
  writeFileSync(join(cb, 'focus.json'), JSON.stringify(rec))
}
const api = (path, body) =>
  fetch(`http://127.0.0.1:${PORT}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

// ---- Chrome DevTools ----
let chrome, ws, seq = 0
const waiting = new Map()
const errors = []
async function startChrome() {
  const prof = join(work, 'chrome')
  rmSync(prof, { recursive: true, force: true })
  chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${prof}`, '--no-first-run', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' })
  for (let i = 0; i < 50; i++) {
    try {
      const page = (await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json()).find((t) => t.type === 'page')
      ws = new WebSocket(page.webSocketDebuggerUrl)
      await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
      break
    } catch { await sleep(200) }
  }
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data)
    if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id) }
    else if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description)
    else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '))
  }
  await send('Runtime.enable')
  await send('Page.enable')
}
const send = (method, params = {}) => new Promise((r) => { const n = ++seq; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })) })
const js = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value

async function open({ width, height, dark = false, style = 'clean' }) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'no-preference' }] })
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` })
  await sleep(2500)
  await click(`#style button[data-s="${style}"]`)
  await sleep(400)
}
const click = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error('없음: ' + ${JSON.stringify(sel)}); e.click(); return true })()`)
const rect = (sel) => js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })()`)
async function shot(file, clip) {
  // clip 은 문서 좌표다(스크롤과 상관없다)
  const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 }, captureBeyondViewport: true } : {}) })
  writeFileSync(file, Buffer.from(r.result.data, 'base64'))
}

// 프레임 기록: 멈출 때까지 찍고, 찍은 시각으로 프레임 길이를 정한다.
async function record(name, script) {
  const dir = join(work, name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const frames = []
  let going = true
  const loop = (async () => {
    while (going) {
      const t = Date.now()
      const r = await send('Page.captureScreenshot', { format: 'png' })
      const f = `f${String(frames.length).padStart(4, '0')}.png`
      writeFileSync(join(dir, f), Buffer.from(r.result.data, 'base64'))
      frames.push({ f, t })
      const wait = 90 - (Date.now() - t)
      if (wait > 0) await sleep(wait)
    }
  })()
  await script()
  going = false
  await loop
  writeFileSync(join(dir, 'frames.json'), JSON.stringify(frames))
  console.log(`${name}: 프레임 ${frames.length}개, ${((frames.at(-1).t - frames[0].t) / 1000).toFixed(1)}초`)
}

// ---- 꾸민 터미널 (보드 왼쪽에 끼운다) ----
const TERM_CSS = `
.fake{position:fixed;left:0;top:0;bottom:0;width:var(--tw);background:#0f1115;color:#d6d9df;font:14px/1.55 "Cascadia Mono",Consolas,monospace;display:flex;flex-direction:column;gap:10px;padding:10px;box-sizing:border-box;z-index:99}
.fake .win{flex:1;display:flex;flex-direction:column;border:1px solid #2a2f3a;border-radius:8px;overflow:hidden;transition:border-color .25s,box-shadow .25s,opacity .25s}
.fake .win.on{border-color:#7aa2f7;box-shadow:0 0 0 2px #7aa2f733}.fake.two .win:not(.on){opacity:.55}
.fake .top{display:flex;align-items:center;gap:6px;padding:7px 10px;background:#171a21;color:#8b93a3;font-size:12px}
.fake .top i{width:10px;height:10px;border-radius:50%;background:#3a3f4b;display:inline-block}
.fake .body{padding:10px 14px;white-space:pre-wrap;word-break:keep-all;overflow:hidden;flex:1}
.fake .p{color:#e8eaee}.fake .p::before{content:"> ";color:#7aa2f7}
.fake .tool{color:#9ece6a}.fake .dim{color:#7d8595}.fake .cur::after{content:"▌";color:#7aa2f7;animation:b 1s steps(1) infinite}
@keyframes b{50%{opacity:0}}
body{margin-left:var(--tw)!important}
`
async function terminals(names, width) {
  await js(`(() => {
    const s = document.createElement('style'); s.textContent = ${JSON.stringify(TERM_CSS)}; document.head.append(s)
    document.documentElement.style.setProperty('--tw', '${width}px')
    const f = document.createElement('div'); f.className = 'fake' + (${names.length} > 1 ? ' two' : '')
    f.innerHTML = ${JSON.stringify(names)}.map((n, i) => '<div class="win' + (i ? '' : ' on') + '" data-n="' + n + '"><div class="top"><i></i><i></i><i></i>&nbsp; ' + n + ' — claude</div><div class="body"></div></div>').join('')
    document.body.append(f)
    window.dispatchEvent(new Event('resize'))
    return true
  })()`)
}
const term = (n) => `document.querySelector('.fake .win[data-n="${n}"] .body')`
const line = (n, cls, text) => js(`(() => { const d = document.createElement('div'); d.className = ${JSON.stringify(cls)}; d.textContent = ${JSON.stringify(text)}; ${term(n)}.append(d); return true })()`)
async function type(n, text, ms = 55) {
  await js(`(() => { const d = document.createElement('div'); d.className = 'p cur'; ${term(n)}.append(d); return true })()`)
  for (let i = 1; i <= [...text].length; i++) {
    await js(`(() => { const b = ${term(n)}; b.lastChild.textContent = ${JSON.stringify([...text].slice(0, i).join(''))}; return true })()`)
    await sleep(ms)
  }
  await js(`${term(n)}.lastChild.classList.remove('cur')`)
}
async function stream(n, cls, text, ms = 28) {
  await line(n, cls, '')
  const words = text.split(' ')
  for (let i = 1; i <= words.length; i++) {
    await js(`${term(n)}.lastChild.textContent = ${JSON.stringify(words.slice(0, i).join(' '))}`)
    await sleep(ms * 3)
  }
}
const focusWin = (n) => js(`document.querySelectorAll('.fake .win').forEach((w) => w.classList.toggle('on', w.dataset.n === ${JSON.stringify(n)}))`)

// ---- 장면 ----
const scenes = {
  // 대표: 개념을 물으면 몇 초 안에 보드에 그림이 뜬다
  async hero() {
    for (const k of ['mcp', 'deploy', 'subagent']) put(k)
    follow('shop-api')
    await open({ width: 1280, height: 900, style: 'sketch' })
    await terminals(['shop-api'], 430)
    await sleep(1500)
    await record('hero', async () => {
      await sleep(800)
      await type('shop-api', 'PreToolUse 훅이 위험한 명령을 어떻게 막는 거야?')
      await sleep(700)
      await line('shop-api', 'dim', '✻ 생각하는 중…')
      await sleep(1600)
      await line('shop-api', 'tool', '● submit_diagram(훅이 위험한 명령을 막는 흐름)')
      put('hook', 0)
      await sleep(400)
      await line('shop-api', 'dim', '  ⎿ 개념 보드에 올렸다')
      await sleep(300)
      await stream('shop-api', '', 'Claude 가 Bash 도구를 부르기 직전에 PreToolUse 훅이 먼저 돈다. 훅은 도구 입력을 JSON 으로 guard.sh 에 넘긴다.')
      await stream('shop-api', '', 'guard.sh 가 위험한 명령이라고 보면 끝 코드 2 로 막고, 이유가 Claude 에게 돌아간다. 아니면 명령이 그대로 돈다.')
      await sleep(1200)
      await click('#items .row')
      await sleep(2600)
    })
  },
  // 흐름 재생
  async flow() {
    put('hook', 1)
    await open({ width: 1000, height: 900, style: 'clean' })
    await sleep(800)
    await record('flow', async () => {
      await sleep(600)
      await click('#go')
      await sleep(1600 * 7 + 900)
    })
  },
  // 늘 보이는 부품 목록, 줄 펼치기
  async list() {
    put('hook', 1)
    await open({ width: 1000, height: 900, style: 'clean' })
    await record('list', async () => {
      await sleep(700)
      for (const n of [3, 4, 8]) {
        await click(`#items .item:nth-child(${n}) .row`)
        await sleep(1900)
      }
      await click(`#items .item:nth-child(8) .row`)
      await sleep(1000)
    })
  },
  // 지금 보는 세션 따라가기: 창을 바꾸면 보드가 그 세션 그림으로 바뀐다
  async follow() {
    for (const k of ['hook', 'mcp', 'deploy', 'subagent', 'skill']) put(k)
    follow('shop-api')
    await open({ width: 1280, height: 720, style: 'clean' })
    await terminals(['shop-api', 'blog-web', 'infra-notes'], 360)
    for (const [n, q, ans] of [
      ['shop-api', 'PreToolUse 훅이 위험한 명령을 어떻게 막는 거야?', 'Bash 를 부르기 직전에 훅이 먼저 돈다…'],
      ['blog-web', '서브에이전트 결과가 어떻게 돌아오는지 다시 쉽게', '서브에이전트의 마지막 답만 돌아온다…'],
      ['infra-notes', '/deploy 를 치면 어느 스킬이 불려?', '프로젝트 스킬부터 찾는다…'],
    ]) {
      await line(n, 'p', q)
      await line(n, 'tool', '● submit_diagram')
      await line(n, '', ans)
    }
    await sleep(1500)
    await record('follow', async () => {
      await sleep(1500)
      for (const s of ['blog-web', 'infra-notes', 'shop-api']) {
        await focusWin(s)
        follow(s)
        await sleep(2800)
      }
    })
  },
  // 정지 그림: 스타일 셋, 밝은 · 어두운 보드, 다시 물어본 그림 · 추측, 구조 그림
  async stills() {
    for (const k of ['hook', 'mcp', 'deploy', 'subagent', 'skill']) put(k)
    for (const dark of [false, true]) {
      const t = dark ? 'dark' : 'light'
      for (const style of ['clean', 'sketch', 'chalk']) {
        await api('/api/pin', { path: pathOf('shop-api') })
        await open({ width: 1000, height: 940, dark, style })
        // 그림 둘레 14px, 그림 칸 밖은 자른다
        const r = await rect('#main svg'), m = await rect('#main')
        const x = Math.max(r.x - 14, m.x), y = Math.max(r.y - 14, m.y)
        const right = Math.min(r.x + r.width + 14, m.x + m.width), bottom = Math.min(r.y + r.height + 14, m.y + m.height)
        await shot(join(work, `style-${style}-${t}.png`), { x, y, width: right - x, height: bottom - y })
      }
      await open({ width: 1100, height: 1000, dark, style: 'clean' })
      await shot(join(work, `board-${t}.png`))
      await api('/api/pin', { path: pathOf('infra-notes') })
      await open({ width: 1100, height: 900, dark, style: 'clean' })
      await shot(join(work, `guess-${t}.png`))
      // 다시 물어본 그림: 지금 그림의 표시와 모아 보기 맨 위 묶음
      await api('/api/pin', { path: pathOf('blog-web') })
      await open({ width: 1100, height: 1000, dark, style: 'clean' })
      const area = await js(`(() => {
        const head = document.getElementById('collect').parentElement
        const a = head.getBoundingClientRect(), g = document.getElementById('groups').getBoundingClientRect()
        return { x: a.x, y: a.y + scrollY, width: a.width, height: g.bottom - a.y }
      })()`)
      await sleep(300)
      await shot(join(work, `reask-${t}.png`), area)
    }
    // 보드 위 표시줄: 토큰 하루 합계와 절약 모드(켠 모습)
    usage(true)
    for (const dark of [false, true]) {
      await api('/api/pin', { path: pathOf('shop-api') })
      await open({ width: 1100, height: 700, dark, style: 'clean' })
      await sleep(500)
      const bar = await js(`(() => { const b = document.getElementById('usage').closest('.bar').getBoundingClientRect(); return { x: 0, y: b.y + scrollY - 6, width: innerWidth, height: b.height + 12 } })()`)
      await shot(join(work, `usage-${dark ? 'dark' : 'light'}.png`), bar)
    }
    put('arch', 0)
    await sleep(3000)
    for (const dark of [false, true]) {
      await api('/api/pin', { path: pathOf('concept-board') })
      await open({ width: 1000, height: 1200, dark, style: 'clean' })
      await shot(join(work, `arch-${dark ? 'dark' : 'light'}.png`), await rect('#main'))
    }
    await api('/api/pin', { path: null })
  },
}

mkdirSync(work, { recursive: true })
try {
  await startChrome()
  for (const [name, run] of Object.entries(scenes)) {
    if (only && only !== name) continue
    startServer()
    await sleep(1200)
    await run()
    await api('/api/quit', {})
    await sleep(600)
  }
} finally {
  ws?.close()
  chrome?.kill()
  server?.kill()
}
if (errors.length) console.log('브라우저 오류:', errors)
