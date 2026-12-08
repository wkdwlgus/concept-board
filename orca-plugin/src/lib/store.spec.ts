import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import cases from '../../../format/fixtures/cases.json' with { type: 'json' }
import { emptyBoard, ingest } from './board'
import { loadBoard, moveIn, refreshBoard, saveBoard, writeAtomic } from './store'
import type { DiagramFile } from './types'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const file = (id: string): DiagramFile => ({ ...(structuredClone(cases.cases.find((c) => c.name === 'valid-base')!.file) as any), id })
let dir = ''
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'cb-store-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

describe('store', () => {
  test('save then load gives the same board; only new diagrams are written', async () => {
    const b1 = ingest(emptyBoard(), file('a'))
    await saveBoard(dir, emptyBoard(), b1)
    const b2 = ingest(b1, file('b'))
    await writeFile(join(dir, 'diagrams', (await readdir(join(dir, 'diagrams')))[0]), 'tampered')
    await saveBoard(dir, b1, b2)
    // a 는 다시 쓰지 않았다: 망가뜨린 a 는 건너뛰고 이름이 bad 에 남는다
    const bad: string[] = []
    const got = await loadBoard(dir, bad)
    expect(Object.keys(got.diagrams)).toEqual(['b'])
    expect(bad).toHaveLength(1)
    expect(got.cards).toEqual(b2.cards)
  })

  test('ids that are not safe file names (path letters, case only differs) keep separate files', async () => {
    const ids = ['../x', 'C:\\y', 'Ab', 'aB', 'con', 'a*b?']
    const b = ids.map(file).reduce(ingest, emptyBoard())
    await saveBoard(dir, emptyBoard(), b)
    expect(Object.keys((await loadBoard(dir)).diagrams).sort()).toEqual([...ids].sort())
    expect(await readdir(dir)).toEqual(['cards.json', 'diagrams'])
  })

  test('no temp file is left and a missing folder is an empty board', async () => {
    expect(await loadBoard(join(dir, 'none'))).toEqual(emptyBoard())
    await writeAtomic(join(dir, 'deep', 'x.json'), '{}')
    expect(await readdir(join(dir, 'deep'))).toEqual(['x.json'])
    await writeAtomic(join(dir, 'deep', 'x.json'), '{"a":1}')
    expect(await readFile(join(dir, 'deep', 'x.json'), 'utf8')).toBe('{"a":1}')
  })

  test('a broken cards.json fails instead of starting with no cards (it would be overwritten)', async () => {
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'cards.json'), '{"a":')
    await expect(loadBoard(dir)).rejects.toThrow()
    await writeFile(join(dir, 'cards.json'), '[]')
    await expect(loadBoard(dir)).rejects.toThrow()
  })

  test('stopping after cards.json but before the diagram file ends the same once the inbox file comes in again', async () => {
    const part = (src: string | undefined) => ({ ...file('x'), nodes: [{ id: 'p', label: 'k', kind: '스킬' as const, part: src ? { is: src, src } : { is: 'g', guess: true as const } }], edges: [] })
    const a = { ...part('A'), id: 'a' }
    const g = { ...part(undefined), id: 'g' }
    const whole = [a, g].reduce(ingest, emptyBoard())
    // 카드만 쓰고 멈춤 → 디스크엔 카드만, 다음 실행이 inbox 의 두 파일을 다시 넣는다
    await saveBoard(dir, emptyBoard(), { diagrams: {}, cards: whole.cards })
    const again = [a, g].reduce(ingest, await loadBoard(dir))
    await saveBoard(dir, await loadBoard(dir), again)
    expect(await loadBoard(dir)).toEqual(whole)
  })

  test('moveIn twice is the same as once, and disk wins over the old store', async () => {
    const stored = [file('a'), file('b')].reduce(ingest, emptyBoard())
    const card = { is: '디스크', src: 's', kind: '스킬' as const, label: 'k', from: 'z' }
    await saveBoard(dir, emptyBoard(), { diagrams: { a: stored.diagrams.a }, cards: { 'global:k': card } })
    await moveIn(dir, stored)
    const once = await loadBoard(dir)
    await moveIn(dir, stored)
    expect(await loadBoard(dir)).toEqual(once)
    expect(Object.keys(once.diagrams).sort()).toEqual(['a', 'b'])
    expect(once.cards['global:k']).toEqual(card)
  })

  describe('refreshBoard (the other side wrote to the same board)', () => {
    const card = { is: '남이 쓴 카드', kind: '스킬' as const, label: 'k', from: 'b' }

    test('nothing on disk: the same board object', async () => {
      const b = ingest(emptyBoard(), file('a'))
      expect(await refreshBoard(dir, b)).toBe(b)
    })

    test('nothing new: the same board object', async () => {
      const b = ingest(emptyBoard(), file('a'))
      await saveBoard(dir, emptyBoard(), b)
      expect(await refreshBoard(dir, b)).toBe(b)
    })

    test('diagrams and cards written by the other side are added; known, tmp, dot and broken files are not read', async () => {
      const mine = ingest(emptyBoard(), file('a'))
      await saveBoard(dir, emptyBoard(), mine)
      const theirs = { diagrams: { ...mine.diagrams, b: file('b') }, cards: { ...mine.cards, 'global:k': card } }
      await saveBoard(dir, mine, theirs)
      await writeFile(join(dir, 'diagrams', '.x.json'), JSON.stringify(file('dot')))
      await writeFile(join(dir, 'diagrams', 'x.json.tmp'), JSON.stringify(file('tmp')))
      await writeFile(join(dir, 'diagrams', 'broken.json'), '{')
      await writeFile(join(dir, 'diagrams', 'bad.json'), JSON.stringify({ ...file('bad'), v: 2 }))
      const got = await refreshBoard(dir, mine)
      expect(got).toEqual(theirs)
      expect(got.diagrams.a).toBe(mine.diagrams.a) // 아는 그림은 다시 읽지 않는다
    })

    test('a known diagram file changed on disk is not read again', async () => {
      const mine = ingest(emptyBoard(), file('a'))
      await saveBoard(dir, emptyBoard(), mine)
      const name = (await readdir(join(dir, 'diagrams')))[0]
      await writeFile(join(dir, 'diagrams', name), JSON.stringify({ ...file('a'), title: '바뀜' }))
      expect(await refreshBoard(dir, mine)).toBe(mine)
    })

    test('only a diagram added (no new cards): new diagram, the same cards object', async () => {
      const mine = ingest(emptyBoard(), file('a'))
      await saveBoard(dir, emptyBoard(), mine)
      await writeFile(join(dir, 'diagrams', 'other.json'), JSON.stringify(file('b')))
      const got = await refreshBoard(dir, mine)
      expect(Object.keys(got.diagrams).sort()).toEqual(['a', 'b'])
      expect(got.cards).toBe(mine.cards)
    })

    test('only cards changed: new cards, same diagrams', async () => {
      const mine = ingest(emptyBoard(), file('a'))
      await saveBoard(dir, emptyBoard(), mine)
      await writeFile(join(dir, 'cards.json'), JSON.stringify({ 'global:k': card }))
      const got = await refreshBoard(dir, mine)
      expect(got.cards).toEqual({ 'global:k': card })
      expect(got.diagrams).toEqual(mine.diagrams)
    })

    test('cards.json of the wrong shape is an error (not an empty card set to save over)', async () => {
      await mkdir(dir, { recursive: true })
      await writeFile(join(dir, 'cards.json'), '[]')
      await expect(refreshBoard(dir, emptyBoard())).rejects.toThrow('cards.json')
    })

    test('a diagrams entry that cannot be listed is an error', async () => {
      await writeFile(join(dir, 'diagrams'), 'not a folder')
      await expect(refreshBoard(dir, emptyBoard())).rejects.toThrow()
    })

    test('a cards.json that cannot be read is an error', async () => {
      await mkdir(join(dir, 'cards.json'), { recursive: true })
      await expect(refreshBoard(dir, emptyBoard())).rejects.toThrow()
    })
  })
})
