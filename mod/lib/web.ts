// 로컬 웹 보드 서버(web/server.mjs, Node 로 돈다)를 띄우고 주소를 받는다. 서버가 이미 떠 있으면 그 주소만 받는다(하나만 뜨기는 서버 쪽 ensure).
export type RunResult = { exitCode: number; stdout: string; stderr: string }
export type Run = (argv: readonly string[], init: { timeoutMs: number }) => Promise<RunResult>

const URL_LINE = /^http:\/\/127\.0\.0\.1:\d+\/$/

// shortcut: 경로를 `\` 로만 잇는다(Windows 전용, inbox.ts 와 같다), 다른 OS 를 지원할 때 경로 결합을 바꾼다.
export const serverPath = (pluginRoot: string): string => `${pluginRoot.replace(/[\\/]+$/, '')}\\web\\server.mjs`

/** 주소, 또는 사람에게 보일 실패 이유. node 를 못 찾으면(PATH 에 없음) 설치 안내. */
export async function ensureWeb(run: Run, pluginRoot: string): Promise<{ url: string } | { error: string }> {
  let r: RunResult
  try {
    r = await run(['node', serverPath(pluginRoot), 'ensure'], { timeoutMs: 15_000 })
  } catch {
    return { error: '웹 보드에는 Node.js 20 이상이 필요하다(node 를 찾지 못했다)' }
  }
  const out = r.stdout.trim()
  if (r.exitCode === 0 && URL_LINE.test(out)) return { url: out }
  return { error: r.stderr.trim() || `웹 보드 서버를 띄우지 못했다(끝 코드 ${r.exitCode})` }
}

export const webText = (url: string): string => `개념 보드: ${url}`
