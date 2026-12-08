import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import cases from '../../../format/fixtures/cases.json' with { type: 'json' }
import { scanInbox } from './scan'

type Named = { createdAt: string; id: string }
const caseFile = (name: string) => structuredClone(cases.cases.find((c) => c.name === name)!.file) as Named
const fileName = (f: Named) => `${f.createdAt.replace(/[:.]/g, '-')}_${f.id}.json`

let dir: string
beforeEach(async () => {
  dir = join(await mkdtemp(join(tmpdir(), 'cb-scan-')), 'inbox')
})
afterEach(() => rm(join(dir, '..'), { recursive: true, force: true }))

const put = async (name: string, body: unknown) => {
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, name), typeof body === 'string' ? body : JSON.stringify(body))
}
const ls = (sub = '') => readdir(join(dir, sub)).catch(() => [] as string[])

describe('scanInbox', () => {
  test('missing inbox is an empty board', async () => {
    const r = await scanInbox(dir)
    expect(r.files).toEqual([])
    expect(r.rejected).toEqual([])
    await r.move()
    expect(await ls()).toEqual([])
  })

  test('valid file goes to done, invalid to rejected', async () => {
    const ok = caseFile('valid-base')
    const bad = { ...caseFile('bad-via'), id: 't-0002-1' }
    await put(fileName(ok), ok)
    await put(fileName(bad), bad)
    const r = await scanInbox(dir)
    expect(r.files.map((f) => f.id)).toEqual(['t-0001-1'])
    expect(r.rejected).toEqual([{ name: fileName(bad), errors: ['via: 정해진 값이 아니다 ("bot")'] }])
    await r.move()
    expect(await ls('done')).toEqual([fileName(ok)])
    expect(await ls('rejected')).toEqual([fileName(bad)])
    expect((await ls()).sort()).toEqual(['done', 'rejected'])
  })

  test('nothing moves until move() is called (save before move)', async () => {
    const ok = caseFile('valid-base')
    await put(fileName(ok), ok)
    await scanInbox(dir)
    expect(await ls()).toEqual([fileName(ok)])
  })

  test('broken json is rejected and the loop continues', async () => {
    const ok = caseFile('valid-base')
    await put('a_broken.json', '{"title":')
    await put(fileName(ok), ok)
    const r = await scanInbox(dir)
    expect(r.files.map((f) => f.id)).toEqual(['t-0001-1'])
    expect(r.rejected).toEqual([{ name: 'a_broken.json', errors: ['JSON: 읽을 수 없다'] }])
    await r.move()
    expect(await ls('rejected')).toEqual(['a_broken.json'])
  })

  test('tmp and dot files are left alone', async () => {
    await put('.x.json.tmp', '{"title":')
    await put('.y.json', '{}')
    await put('z.JSON', '{}')
    await put('notes.txt', 'hi')
    const r = await scanInbox(dir)
    expect(r.files).toEqual([])
    expect(r.rejected).toEqual([])
    await r.move()
    expect((await ls()).sort()).toEqual(['.x.json.tmp', '.y.json', 'notes.txt', 'z.JSON'])
  })

  test('files are read in name order', async () => {
    const a = { ...caseFile('valid-base'), id: 't-0002-1', createdAt: '2026-12-02T02:00:00.000Z' }
    const b = caseFile('valid-base')
    await put(fileName(a), a)
    await put(fileName(b), b)
    expect((await scanInbox(dir)).files.map((f) => f.id)).toEqual(['t-0001-1', 't-0002-1'])
  })

  test('same name in done is overwritten', async () => {
    const ok = caseFile('valid-base')
    await put(fileName(ok), ok)
    await mkdir(join(dir, 'done'), { recursive: true })
    await writeFile(join(dir, 'done', fileName(ok)), 'old')
    await (await scanInbox(dir)).move()
    expect(await ls('done')).toEqual([fileName(ok)])
    expect(await ls()).toEqual(['done'])
  })

  test('a directory named like a json file is skipped', async () => {
    await mkdir(join(dir, 'x.json'), { recursive: true })
    const r = await scanInbox(dir)
    expect(r.files).toEqual([])
    expect(r.rejected).toEqual([])
  })
})
