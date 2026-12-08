// "서버는 하나만": 모드(또는 사람)가 ensure 를 부르면, 떠 있는 것을 쓰거나 새로 띄운다.
// 진짜 하나만 뜨는 것은 포트가 보장한다(127.0.0.1:<포트> 는 한 프로세스만 묶을 수 있다). 여기서는 무엇을 할지만 정한다.

/** hello 답: 우리 서버면 판, 아무도 안 받으면 null, 다른 프로그램이 받으면 'other'. */
export type Hello = { version: string } | null | 'other'
export type Step = 'use' | 'start' | 'replace' | 'busy'

/** 같은 판이 떠 있으면 쓰고, 옛 판이면 끄고 새로 띄우고(플러그인을 고친 뒤), 아무도 없으면 띄운다. */
export function decide(hello: Hello, version: string): Step {
  if (hello === null) return 'start'
  if (hello === 'other') return 'busy'
  return hello.version === version ? 'use' : 'replace'
}

export type EnsureDeps = {
  hello: () => Promise<Hello>
  start: () => void
  quit: () => Promise<void>
  sleep: (ms: number) => Promise<void>
}

/** 주소 또는 실패 이유. 띄운 뒤에는 hello 가 우리 판을 답할 때까지 최대 tries × 200ms 기다린다. */
export async function ensure(port: number, version: string, d: EnsureDeps, tries = 25): Promise<{ url: string } | { error: string }> {
  const url = `http://127.0.0.1:${port}/`
  const step = decide(await d.hello(), version)
  if (step === 'use') return { url }
  if (step === 'busy') return { error: `포트 ${port} 를 다른 프로그램이 쓰고 있다. CONCEPT_BOARD_PORT 로 다른 포트를 고른다` }
  if (step === 'replace') await d.quit()
  d.start()
  for (let i = 0; i < tries; i++) {
    await d.sleep(200)
    if (decide(await d.hello(), version) === 'use') return { url }
  }
  return { error: `웹 보드 서버가 뜨지 않았다(기록: ~/.orca-concept-board/web.log)` }
}
