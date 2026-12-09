// 토큰 기록. 사건 하나가 파일 하나(usage\<날짜>\<세션>-<차례>.json). 형식: docs/format-v1.md 의 「사용량 기록」.

/** 측정 단위 하나. est 가 true 면 글자 수로 어림한 값이다. */
export type UsageLine =
  | { kind: 'classify'; chars: number; in: number; est: true; label: string | null }
  | { kind: 'skip'; reason: 'command' | 'shell' | 'short' | 'saver'; chars: number; in: number; est: true }
  | { kind: 'fallback'; promptChars: number; in: number; out: number; cacheRead: number; cacheWrite: number; est: false; ok: boolean }
  | { kind: 'diagram'; via: 'agent'; chars: number; out: number; est: true }
  | { kind: 'turn'; in: number; out: number; cacheRead: number; cacheWrite: number; est: false; drew: boolean }
  | { kind: 'tool'; chars: number; in: number; est: true }

export type UsageRecord = UsageLine & { v: 1; at: string; sid: string; saver: boolean }

export type UsageFs = { write(path: string, text: string): Promise<unknown> }

// shortcut: 경로를 `\` 로만 잇는다(Windows 전용), inbox.ts 와 같다.
export const usageDir = (userProfile: string): string => `${userProfile}\\.orca-concept-board\\usage`

const pad = (n: number) => String(n).padStart(2, '0')
/** 이 PC 시간대의 날짜. 보드가 「오늘」을 같은 식으로 고른다. */
export const localDay = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// 1/7 토큰 단위로 세어 자를 위치를 고를 때도 올림 오차가 없게 한다.
export const UNITS_PER_TOKEN = 7
export const ASCII_UNITS = 2

export function tokenUnits(text: string): number {
  let units = 0
  for (const ch of text) units += ch.codePointAt(0)! < 128 ? ASCII_UNITS : UNITS_PER_TOKEN
  return units
}

/**
 * 글자 수로 어림한 토큰 수. ASCII 3.5 글자에 1, 그 밖(한글 등)은 1 글자에 1.
 * 실측과의 비는 대신 그리기 줄(promptChars · in)로 맞춰 볼 수 있다.
 */
export function estTokens(text: string): number {
  return Math.ceil(tokenUnits(text) / UNITS_PER_TOKEN)
}

/**
 * 기록기. 사건마다 파일 하나(<날짜>\<세션>-<차례>.json)라 덧붙이기 · 세션 사이 경합이 없다.
 * 실패는 부르는 쪽이 받는다(재는 장치가 그림이나 프롬프트를 막지 않게 기다리지 않고 기록만 한다).
 */
export function usageLog(dir: string, sid: string, now: () => Date) {
  let n = 0
  return (fs: UsageFs, line: UsageLine, saver: boolean): Promise<unknown> => {
    const at = now()
    const rec: UsageRecord = { v: 1, at: at.toISOString(), sid, saver, ...line }
    n += 1
    return fs.write(`${dir}\\${localDay(at)}\\${sid}-${n}.json`, JSON.stringify(rec))
  }
}
