// Orca 워커와 웹 보드 서버가 같은 보드 폴더를 함께 쓴다. inbox 처리(읽기 → 저장 → 옮기기)는 한 번에 한 쪽만 하도록 폴더 하나를 잠금으로 쓴다.
// mkdir 은 이미 있으면 실패하므로 두 프로세스 중 하나만 이긴다.
import { mkdir, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'

/** 이보다 오래된 잠금은 멈춘 프로세스가 남긴 것으로 본다. 한 번의 처리는 보통 1초도 안 걸린다. */
export const STALE_MS = 60_000

/**
 * 잠금을 잡으면 푸는 함수를, 다른 쪽이 잡고 있으면 null 을 돌려준다. dir 은 이미 있어야 한다.
 * 늘 null 이면(권한 문제 등) 부르는 쪽이 busyWatch 로 알린다.
 */
export async function tryLock(dir: string, now = Date.now()): Promise<(() => Promise<void>) | null> {
  const path = join(dir, '.lock')
  // 남이 오래된 잠금으로 보고 먼저 지웠어도 푸는 데 실패하지 않게 force
  const release = () => rm(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 10 })
  const take = async (): Promise<'taken' | 'exists' | null> => {
    try {
      await mkdir(path)
      return 'taken'
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      // Windows 는 다른 쪽이 막 지운(지우는 중인) 폴더를 다시 만들면 EPERM 을 낸다: 잡혀 있는 것과 같다
      if (code === 'EPERM') return null
      if (code === 'EEXIST') return 'exists'
      throw e
    }
  }
  const first = await take()
  if (first !== 'exists') return first === 'taken' ? release : null
  // 그 사이 풀렸으면(stat 실패) 이번 차례는 넘긴다
  const age = await stat(path).then((s) => now - s.mtimeMs, () => 0)
  if (age < STALE_MS) return null
  // 다른 쪽도 같은 오래된 잠금을 지우는 중일 수 있다: 없어도 실패하지 않게 force
  await rm(path, { recursive: true, force: true })
  return (await take()) === 'taken' ? release : null
}

/** 잠금을 못 잡은 차례가 STALE_MS 넘게 이어지면(권한 문제 등) busy 가 한 번만 true 를 돌려준다. 잡으면 free 로 다시 센다. */
export function busyWatch() {
  let since: number | undefined
  let warned = false
  return {
    busy(now: number): boolean {
      since ??= now
      if (warned || now - since < STALE_MS) return false
      warned = true
      return true
    },
    free(): void {
      since = undefined
      warned = false
    },
  }
}
