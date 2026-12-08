import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { defaultUsageDir, localDay, readUsage, summarize } from './usage'

const rec = (kind: string, more: object) => ({ v: 1, at: '2026-12-08T01:00:00.000Z', sid: 's', saver: false, kind, ...more })

describe('usage summary', () => {
  it('adds each kind, total is classify + fallback + diagram, the tool description is per request and not summed', () => {
    const u = summarize('2026-12-08', [
      rec('classify', { chars: 10, in: 120, est: true, label: 'x' }),
      rec('classify', { chars: 10, in: 130, est: true, label: null }),
      rec('skip', { reason: 'short', chars: 1, in: 110, est: true }),
      rec('skip', { reason: 'saver', chars: 20, in: 125, est: true }),
      rec('skip', { reason: 'command', chars: 2, in: 5, est: true }),
      rec('fallback', { promptChars: 900, in: 1000, out: 200, cacheRead: 3, cacheWrite: 4, est: false, ok: true }),
      rec('diagram', { via: 'agent', chars: 400, out: 150, est: true }),
      rec('diagram', { via: 'agent', chars: 400, out: 160, est: true }),
      rec('turn', { in: 5000, out: 700, cacheRead: 30000, cacheWrite: 50, est: false, drew: true }),
      rec('turn', { in: 1, out: 2, cacheRead: 3, cacheWrite: 4, est: false, drew: false }),
      rec('tool', { chars: 1800, in: 676, est: true }),
      rec('tool', { chars: 1800, in: 670, est: true }),
    ], true)
    expect(u).toEqual({
      day: '2026-12-08',
      saver: true,
      total: 250 + 1207 + 310,
      classify: { n: 2, in: 250 },
      skip: { n: 3, in: 240, saver: 1 },
      fallback: { n: 1, in: 1000, out: 200, cacheRead: 3, cacheWrite: 4 },
      diagram: { n: 2, out: 310 },
      turn: { n: 2, in: 5001, out: 702, cacheRead: 30003, cacheWrite: 54 },
      tool: { sessions: 2, in: 676 },
    })
  })

  it('skips what is not a v1 record and counts bad numbers as 0', () => {
    const u = summarize('d', [null, 3, 'x', { v: 2, kind: 'classify', in: 9 }, rec('other', { in: 9 }),
      rec('classify', { in: -5 }), rec('classify', { in: 'many' }), rec('classify', { in: Infinity }), rec('classify', {})], null)
    expect(u.classify).toEqual({ n: 4, in: 0 })
    expect([u.skip.n, u.fallback.n, u.diagram.n, u.turn.n, u.tool.sessions]).toEqual([0, 0, 0, 0, 0])
    expect(u.total).toBe(0)
    expect(u.saver).toBeNull()
  })

  it('the folder sits beside the inbox, under the home folder', () => {
    expect(defaultUsageDir()).toMatch(/[\\/]\.orca-concept-board[\\/]usage$/)
  })

  it('local day is the PC date, padded', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(localDay(new Date(2026, 11, 28))).toBe('2026-12-28')
  })
})

describe('reading the usage folder', () => {
  let dir = ''
  afterEach(() => rm(dir, { recursive: true, force: true }))

  it('reads only today, only .json, skips half-written files, and reads the saver flag', async () => {
    dir = await mkdtemp(join(tmpdir(), 'cb-usage-'))
    const today = new Date(2026, 11, 8, 13)
    await mkdir(join(dir, '2026-12-08'), { recursive: true })
    await mkdir(join(dir, '2026-12-07'), { recursive: true })
    await writeFile(join(dir, '2026-12-08', 's-1.json'), JSON.stringify(rec('classify', { in: 100 })))
    await writeFile(join(dir, '2026-12-08', 's-2.json'), '{"v":1,"ki')
    await writeFile(join(dir, '2026-12-08', 's-3.tmp'), JSON.stringify(rec('classify', { in: 7 })))
    await writeFile(join(dir, '2026-12-07', 's-1.json'), JSON.stringify(rec('classify', { in: 5 })))
    expect(await readUsage(dir, today)).toMatchObject({ day: '2026-12-08', saver: null, classify: { n: 1, in: 100 } })
    await writeFile(join(dir, 'saver.json'), JSON.stringify({ saver: true, at: 'x' }))
    expect((await readUsage(dir, today)).saver).toBe(true)
    await writeFile(join(dir, 'saver.json'), JSON.stringify({ saver: 'yes' }))
    expect((await readUsage(dir, today)).saver).toBeNull()
  })

  it('an empty or missing folder is all zeros', async () => {
    dir = await mkdtemp(join(tmpdir(), 'cb-usage-'))
    expect(await readUsage(join(dir, 'none'), new Date(2026, 0, 1))).toMatchObject({ day: '2026-01-01', total: 0, saver: null })
  })
})
