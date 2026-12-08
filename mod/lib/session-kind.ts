export type SessionEnv = { entrypoint?: string; terminalHandle?: string; childSession?: string; cwd: string; userProfile: string }
export type SessionPlace =
  | { send: true; kind: 'workspace' | 'bot'; bot?: string }
  | { send: false; why: 'child' | 'worker' | 'print' | 'unknown' }

const norm = (p: string) => p.replace(/\//g, '\\').replace(/\\+$/, '')

function botOf(cwd: string, userProfile: string): string | undefined {
  const prefix = `${norm(userProfile)}\\.orca\\bots\\`
  const path = norm(cwd)
  if (path.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) return undefined
  const name = path.slice(prefix.length)
  return name.includes('\\') ? undefined : name
}

export function sessionPlace({ entrypoint, terminalHandle, childSession, cwd, userProfile }: SessionEnv): SessionPlace {
  // 세션의 Bash 가 띄운 claude 는 부모의 entrypoint(orca 등)를 물려받는다. 맨 위 터미널·채팅·봇 채팅에는 이 값이 없다(계획 0 환경 기록).
  if (childSession) return { send: false, why: 'child' }
  if (terminalHandle?.startsWith('structworker_')) return { send: false, why: 'worker' }
  if (entrypoint === 'sdk-cli') return { send: false, why: 'print' }
  // claude-desktop: 데스크톱 앱 Code 탭(실제 세션에서 확인, 2026-12-08)
  if (entrypoint === 'cli' || entrypoint === 'claude-desktop') return { send: true, kind: 'workspace' }
  if (entrypoint !== 'orca') return { send: false, why: 'unknown' }
  const bot = botOf(cwd, userProfile)
  return bot ? { send: true, kind: 'bot', bot } : { send: true, kind: 'workspace' }
}

/** 그림을 어디서 보나: Orca 안(채팅 · 봇 · Orca 터미널)은 Orca 패널, 그 밖(아무 터미널, 데스크톱 앱)은 로컬 웹 보드. */
export const boardFor = ({ entrypoint, terminalHandle }: Pick<SessionEnv, 'entrypoint' | 'terminalHandle'>): 'orca' | 'web' =>
  entrypoint === 'orca' || terminalHandle ? 'orca' : 'web'

export const sessionLabel = (place: { kind: 'workspace' | 'bot'; bot?: string }, root: string): string =>
  place.kind === 'bot' ? `${place.bot} 봇` : norm(root).split('\\').pop()!
