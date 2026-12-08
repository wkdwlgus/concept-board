import { expect, test, vi } from 'vitest'
import cases from '../../format/fixtures/cases.json' with { type: 'json' }
import { diagramFileName, type DiagramFile } from './diagram.ts'
import { inboxDir, writeDiagram } from './inbox.ts'

const FILE = cases.cases.find(c => c.name === 'valid-base')!.file as unknown as DiagramFile
const NAME = diagramFileName(FILE)

test('inboxDir with space and hangul in profile', () => {
  expect(inboxDir('C:\\Users\\김 사용자')).toBe('C:\\Users\\김 사용자\\.orca-concept-board\\inbox')
})

test('writes tmp then renames', async () => {
  const calls: string[] = []
  const fs = {
    write: async (p: string, t: string) => calls.push(`w ${p} ${t === JSON.stringify(FILE, null, 2)}`),
    rename: async (a: string, b: string) => calls.push(`r ${a} ${b}`),
  }
  const path = await writeDiagram(fs, 'D:\\in', FILE)
  expect(calls).toEqual([`w D:\\in\\.${NAME}.tmp true`, `r D:\\in\\.${NAME}.tmp D:\\in\\${NAME}`])
  expect(path).toBe(`D:\\in\\${NAME}`)
})

test('write failure rejects and never renames', async () => {
  const fs = { write: async () => { throw new Error('EACCES') }, rename: vi.fn() }
  await expect(writeDiagram(fs, 'D:\\in', FILE)).rejects.toThrow('EACCES')
  expect(fs.rename).not.toHaveBeenCalled()
})
