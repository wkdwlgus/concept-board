// 웹 보드: 패널(panel.js)이 Orca 에 묻던 전역 orca 를 이 서버로 잇는다. panel.js 는 고치지 않는다.
// plugin.request → POST /api/request, plugin.on → SSE /api/events, storage → 이 브라우저의 localStorage.
;(() => {
  const handlers = {}
  const fire = (event, data) => (handlers[event] || []).forEach((f) => f(data))
  const post = (path, body) =>
    fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) =>
      r.ok ? r.json() : r.json().then((b) => Promise.reject(new Error(b.error || r.status))),
    )
  const key = (k) => 'concept-board:' + k
  window.orca = {
    plugin: {
      request: (name, input) => post('/api/request', { name, input }),
      on: (event, f) => {
        ;(handlers[event] = handlers[event] || []).push(f)
        return { dispose: () => (handlers[event] = handlers[event].filter((g) => g !== f)) }
      },
    },
    storage: {
      get: async (k) => {
        try {
          return JSON.parse(localStorage.getItem(key(k)))
        } catch {
          return null
        }
      },
      set: async (k, v) => {
        try {
          localStorage.setItem(key(k), JSON.stringify(v))
        } catch {}
      },
    },
  }

  // ---- 따라가기 줄: 무엇을 메인으로 보는지, 세션 고정 ----
  let follow = { pin: null, follow: null, target: null }
  let sessions = []
  const bar = document.createElement('div')
  bar.className = 'webbar'
  const what = document.createElement('span')
  const pick = document.createElement('select')
  pick.setAttribute('aria-label', '메인으로 볼 세션')
  pick.onchange = () => post('/api/pin', { path: pick.value || null }).then(apply, () => {})
  bar.append(what, pick)

  const nameOf = (path) => (sessions.find((s) => s.path === path) || {}).name || path
  const draw = () => {
    what.textContent = follow.pin
      ? '고정: ' + nameOf(follow.pin)
      : follow.follow
        ? '따라가는 중: ' + follow.follow.session
        : '따라가는 중: 아직 고른 세션 없음(가장 최근 그림)'
    pick.replaceChildren(
      new Option('지금 보는 세션 따라가기', ''),
      ...sessions.map((s) => new Option('고정: ' + s.name, s.path)),
    )
    pick.value = follow.pin || ''
  }
  const apply = (s) => {
    follow = s
    draw()
  }
  const refresh = () =>
    fetch('/api/sessions')
      .then((r) => r.json())
      .then((b) => {
        sessions = b.sessions
        apply(b)
      }, () => {})

  // 서버를 다시 띄워 끊겼다가 붙으면 보드를 다시 받는다(EventSource 가 저절로 다시 붙는다)
  let opened = false
  const events = new EventSource('/api/events')
  events.addEventListener('open', () => {
    if (opened) fire('board.changed', null)
    opened = true
    refresh()
  })
  events.addEventListener('board.changed', () => {
    fire('board.changed', null)
    refresh()
  })
  events.addEventListener('follow', (e) => apply(JSON.parse(e.data)))

  document.addEventListener('DOMContentLoaded', () => {
    document.body.prepend(bar)
    draw()
  })
})()
