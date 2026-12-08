import { expect, test } from 'vitest'
import { decide, ensure, type EnsureDeps, type Hello } from './ensure'

test('what to do with what answers on the port', () => {
  expect(decide(null, 'v2')).toBe('start')
  expect(decide('other', 'v2')).toBe('busy')
  expect(decide({ version: 'v2' }, 'v2')).toBe('use')
  expect(decide({ version: 'v1' }, 'v2')).toBe('replace')
})

/** hello 가 차례로 답할 것들. 다 쓰면 마지막 것을 되풀이한다. */
function deps(answers: Hello[]) {
  const did: string[] = []
  let i = 0
  const d: EnsureDeps = {
    hello: async () => {
      const a = answers[Math.min(i++, answers.length - 1)]
      did.push(`hello:${a === null ? 'none' : a === 'other' ? 'other' : a.version}`)
      return a
    },
    start: () => void did.push('start'),
    quit: async () => void did.push('quit'),
    sleep: async (ms) => void did.push(`sleep:${ms}`),
  }
  return { d, did }
}

test('already running (same version): its address, nothing started', async () => {
  const { d, did } = deps([{ version: 'v2' }])
  expect(await ensure(47615, 'v2', d)).toEqual({ url: 'http://127.0.0.1:47615/' })
  expect(did).toEqual(['hello:v2'])
})

test('nothing running: start it and wait until it answers', async () => {
  const { d, did } = deps([null, null, { version: 'v2' }])
  expect(await ensure(5000, 'v2', d)).toEqual({ url: 'http://127.0.0.1:5000/' })
  expect(did).toEqual(['hello:none', 'start', 'sleep:200', 'hello:none', 'sleep:200', 'hello:v2'])
})

test('an older version running: stop it, start ours', async () => {
  const { d, did } = deps([{ version: 'v1' }, { version: 'v2' }])
  expect(await ensure(5000, 'v2', d)).toEqual({ url: 'http://127.0.0.1:5000/' })
  expect(did).toEqual(['hello:v1', 'quit', 'start', 'sleep:200', 'hello:v2'])
})

test('while the old one is still going down, its answers do not count', async () => {
  const { d, did } = deps([{ version: 'v1' }, { version: 'v1' }, 'other', { version: 'v2' }])
  expect(await ensure(5000, 'v2', d)).toEqual({ url: 'http://127.0.0.1:5000/' })
  expect(did.filter((x) => x.startsWith('hello'))).toHaveLength(4)
})

test('another program on the port: an error naming the port, nothing started', async () => {
  const { d, did } = deps(['other'])
  const r = await ensure(47615, 'v2', d)
  expect(r).toEqual({ error: '포트 47615 를 다른 프로그램이 쓰고 있다. CONCEPT_BOARD_PORT 로 다른 포트를 고른다' })
  expect(did).toEqual(['hello:other'])
})

test('started but never answers: an error after the tries', async () => {
  const { d, did } = deps([null])
  expect(await ensure(5000, 'v2', d, 3)).toEqual({ error: '웹 보드 서버가 뜨지 않았다(기록: ~/.orca-concept-board/web.log)' })
  expect(did).toEqual(['hello:none', 'start', 'sleep:200', 'hello:none', 'sleep:200', 'hello:none', 'sleep:200', 'hello:none'])
})

test('waits up to 25 tries (about 5 seconds) by default', async () => {
  const { d, did } = deps([null])
  await ensure(5000, 'v2', d)
  expect(did.filter((x) => x === 'sleep:200')).toHaveLength(25)
})
