import { mkdir, mkdtemp, readdir, rm, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { busyWatch, STALE_MS, tryLock } from './lock'

// 두 프로세스가 엇갈리는 순간을 만들려고 tryLock 의 mkdir · stat 사이에 끼어든다(나머지는 진짜 fs)
const hook = vi.hoisted(() => ({ mkdirFails: [] as string[], afterStat: null as null | (() => Promise<unknown>) }))
vi.mock('node:fs/promises', async (orig) => {
  const real = await orig<typeof import('node:fs/promises')>()
  return {
    ...real,
    mkdir: (...a: Parameters<typeof real.mkdir>) => {
      const code = hook.mkdirFails.shift()
      return code ? Promise.reject(Object.assign(new Error(code), { code })) : real.mkdir(...a)
    },
    stat: async (...a: Parameters<typeof real.stat>) => {
      const s = await real.stat(...a)
      const after = hook.afterStat
      hook.afterStat = null
      await after?.()
      return s
    },
  }
})

let dir = ''
const lock = () => join(dir, '.lock')
const old = new Date('2026-12-08T00:00:00Z')
const stale = old.getTime() + STALE_MS
const leaveOld = async () => {
  await mkdir(lock())
  await utimes(lock(), old, old)
}
beforeEach(async () => {
  dir = join(await mkdtemp(join(tmpdir(), 'cb-lock-')), 'board')
  await mkdir(dir)
  hook.mkdirFails = []
  hook.afterStat = null
})
afterEach(() => rm(join(dir, '..'), { recursive: true, force: true }))

test('only one holder at a time; unlock lets the next one in', async () => {
  const a = await tryLock(dir)
  expect(a).not.toBeNull()
  expect(await tryLock(dir)).toBeNull()
  await a!()
  expect(await readdir(dir)).toEqual([])
  const b = await tryLock(dir)
  expect(b).not.toBeNull()
  await b!()
})

test('unlocking a lock the other side already took over as stale does not fail', async () => {
  const a = await tryLock(dir)
  await rm(lock(), { recursive: true })
  await expect(a!()).resolves.toBeUndefined()
})

test('two at once: exactly one wins', async () => {
  const got = await Promise.all([tryLock(dir), tryLock(dir), tryLock(dir)])
  expect(got.filter((x) => x !== null)).toHaveLength(1)
})

test('a lock left by a stopped process is taken over once it is a minute old', async () => {
  await leaveOld()
  expect(await tryLock(dir, stale - 1)).toBeNull()
  const got = await tryLock(dir, stale)
  expect(got).not.toBeNull()
  expect(await readdir(dir)).toEqual(['.lock'])
  await got!()
  expect(await readdir(dir)).toEqual([])
})

test('stale is a minute', () => {
  expect(STALE_MS).toBe(60_000)
})

test('the other side removed the stale lock first: still taken, no error', async () => {
  await leaveOld()
  hook.afterStat = () => rm(lock(), { recursive: true })
  const got = await tryLock(dir, stale)
  expect(got).not.toBeNull()
  await got!()
})

test('the other side took the lock again right after the stale one was removed: held', async () => {
  await leaveOld()
  hook.mkdirFails = ['EEXIST', 'EEXIST']
  expect(await tryLock(dir, stale)).toBeNull()
})

test('the lock was there and is gone when we look: this turn is skipped', async () => {
  hook.mkdirFails = ['EEXIST']
  expect(await tryLock(dir)).toBeNull()
  expect(await readdir(dir)).toEqual([])
})

test('EPERM (Windows: the other side is deleting the lock) means held, even if it would look stale', async () => {
  await leaveOld()
  hook.mkdirFails = ['EPERM']
  expect(await tryLock(dir, stale)).toBeNull()
  expect(await readdir(dir)).toEqual(['.lock'])
})

test('a missing board folder is an error, not "someone else holds it"', async () => {
  await expect(tryLock(join(dir, 'none'))).rejects.toMatchObject({ code: 'ENOENT' })
})

test('busy for a minute is told once; taking the lock starts the count again', () => {
  const w = busyWatch()
  expect([w.busy(1000), w.busy(1000 + STALE_MS - 1), w.busy(1000 + STALE_MS), w.busy(1000 + 2 * STALE_MS)]).toEqual([false, false, true, false])
  w.free()
  expect([w.busy(5 * STALE_MS), w.busy(6 * STALE_MS - 1), w.busy(6 * STALE_MS)]).toEqual([false, false, true])
})
