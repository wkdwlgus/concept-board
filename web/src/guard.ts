// 웹 보드 서버가 무엇을 내주고 무엇을 받는지 정하는 규칙. I/O 없음(server.ts 가 쓴다).
import { extname, join, normalize, sep } from 'node:path'

export const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
}

/** 패널 HTML 에 shim(전역 orca 흉내)과 웹 보드 줄을 끼운다. head 끝에 넣어 panel.js(모듈, 늦게 돈다)보다 먼저 돈다. 빈 아이콘은 favicon 404 를 막는다. */
export const inject = (html: string): string =>
  html.replace('</head>', '<link rel="icon" href="data:,"><link rel="stylesheet" href="./web.css"><script src="./shim.js"></script></head>')

/** 다른 사이트가 DNS 를 바꿔 이 서버를 읽지 못하게 Host 를 본다. */
export const hostOk = (host: string | undefined, port: number): boolean => host === `127.0.0.1:${port}` || host === `localhost:${port}`

/** panelDir 안의 파일만. 밖을 가리키면 null. */
export function fileIn(panelDir: string, urlPath: string): string | null {
  let rel: string
  try {
    rel = decodeURIComponent(urlPath)
  } catch {
    return null
  }
  const full = normalize(join(panelDir, rel))
  const inside = normalize(panelDir + sep)
  return full.startsWith(inside) && full.length > inside.length ? full : null
}

/** 브라우저가 부를 수 있는 보드 요청은 패널이 쓰는 둘뿐이다. */
export const REQUESTS: readonly string[] = ['board.get', 'board.page', 'usage.get']

/** 내줄 파일의 종류. 모르는 종류(.ts 시험 파일 포함)는 null(404). */
export const typeOf = (file: string): string | null => TYPES[extname(file)] ?? null
