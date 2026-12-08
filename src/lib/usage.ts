// 개념 보드가 쓴 토큰의 하루 합계. 모드가 사건마다 usage\<날짜>\<세션>-<차례>.json 을 쓴다(docs/format-v1.md 「사용량 기록」).
import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const defaultUsageDir = (): string => join(homedir(), '.orca-concept-board', 'usage')

const pad = (n: number) => String(n).padStart(2, '0')
/** 이 PC 시간대의 날짜(모드의 localDay 와 같다). */
export const localDay = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

type Tokens = { in: number; out: number; cacheRead: number; cacheWrite: number }
export type UsageToday = {
  day: string
  /** 절약 모드. 모드가 아직 알린 적이 없으면 null. */
  saver: boolean | null
  /** 개념 보드가 더 쓴 토큰: 판별(어림) + 대신 그리기(실측) + 그림 데이터(어림). 도구 설명 · 턴 전체는 빼고 따로 둔다. */
  total: number
  /** 판별: 입력 어림(모델 쪽 지시문 빠짐) */
  classify: { n: number; in: number }
  /** 판별을 건너뛴 프롬프트와, 판별했다면 들었을 입력 어림 */
  skip: { n: number; in: number; saver: number }
  /** 대신 그리기: 실측 */
  fallback: { n: number } & Tokens
  /** 본 모델이 낸 그림 데이터: 출력 어림 */
  diagram: { n: number; out: number }
  /** 그림을 내라고 한 턴 전체: 실측 */
  turn: { n: number } & Tokens
  /** 도구 설명: 요청마다 실린다. 세션 수와 한 번의 크기(어림) */
  tool: { sessions: number; in: number }
}

const num = (v: unknown): number => (Number.isFinite(v) ? Math.max(0, v as number) : 0)

export function summarize(day: string, records: readonly unknown[], saver: boolean | null): UsageToday {
  const zero = () => ({ in: 0, out: 0, cacheRead: 0, cacheWrite: 0 })
  const u: UsageToday = {
    day,
    saver,
    total: 0,
    classify: { n: 0, in: 0 },
    skip: { n: 0, in: 0, saver: 0 },
    fallback: { n: 0, ...zero() },
    diagram: { n: 0, out: 0 },
    turn: { n: 0, ...zero() },
    tool: { sessions: 0, in: 0 },
  }
  const add = (t: Tokens, r: Record<string, unknown>) => {
    t.in += num(r.in)
    t.out += num(r.out)
    t.cacheRead += num(r.cacheRead)
    t.cacheWrite += num(r.cacheWrite)
  }
  for (const x of records) {
    const r = x as Record<string, unknown> | null
    if (r?.v !== 1) continue
    if (r.kind === 'classify') {
      u.classify.n += 1
      u.classify.in += num(r.in)
    } else if (r.kind === 'skip') {
      u.skip.n += 1
      u.skip.in += num(r.in)
      if (r.reason === 'saver') u.skip.saver += 1
    } else if (r.kind === 'fallback') {
      u.fallback.n += 1
      add(u.fallback, r)
    } else if (r.kind === 'diagram') {
      u.diagram.n += 1
      u.diagram.out += num(r.out)
    } else if (r.kind === 'turn') {
      u.turn.n += 1
      add(u.turn, r)
    } else if (r.kind === 'tool') {
      u.tool.sessions += 1
      u.tool.in = Math.max(u.tool.in, num(r.in))
    }
  }
  const f = u.fallback
  u.total = u.classify.in + f.in + f.out + f.cacheRead + f.cacheWrite + u.diagram.out
  return u
}

/** 오늘 폴더의 기록과 절약 모드 표시를 읽는다. 없거나 못 읽는 파일은 건너뛴다(모드가 쓰는 중일 수 있다). */
export async function readUsage(dir: string, now: Date): Promise<UsageToday> {
  const day = localDay(now)
  const names = await readdir(join(dir, day)).catch(() => [] as string[])
  // 빈 배열 대신 무엇을 넣어도 v1 기록이 아니면 summarize 가 버린다(동등 변이)
  // Stryker disable next-line ArrayDeclaration
  const records: unknown[] = []
  for (const name of names.filter((n) => n.endsWith('.json'))) {
    try {
      // 인코딩을 빼도 JSON.parse 가 Buffer 를 utf8 글로 읽는다(동등 변이)
      // Stryker disable next-line StringLiteral
      records.push(JSON.parse(await readFile(join(dir, day, name), 'utf8')))
    } catch {
      // 반쯤 쓴 파일: 다음에 다시 읽힌다
    }
  }
  let saver: boolean | null = null
  try {
    const s = JSON.parse(await readFile(join(dir, 'saver.json'), 'utf8')) as { saver?: unknown }
    if (typeof s.saver === 'boolean') saver = s.saver
  } catch {
    // 아직 모드가 알린 적 없음
  }
  return summarize(day, records, saver)
}
