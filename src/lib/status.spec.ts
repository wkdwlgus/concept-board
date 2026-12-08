import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { FALLBACK_KEY, findOrcaCli, pluginKeyFrom } from './status'

describe('findOrcaCli', () => {
  // 실측(2026-12-03): 워커의 process.execPath 는 C:\Users\dev\AppData\Local\Programs\orca\Orca.exe, CLI 는 resources\bin\orca.exe
  const win = String.raw`C:\Users\u\AppData\Local\Programs\orca\Orca.exe`
  test('next to the running Orca, per platform', () => {
    const seen: string[] = []
    const yes = (p: string) => (seen.push(p), true)
    expect(findOrcaCli(win, 'win32', yes)).toBe(join(String.raw`C:\Users\u\AppData\Local\Programs\orca`, 'resources', 'bin', 'orca.exe'))
    expect(findOrcaCli('/Applications/Orca.app/Contents/MacOS/Orca', 'darwin', yes)).toBe(join('/Applications/Orca.app/Contents/MacOS', '..', 'Resources', 'bin', 'orca'))
    expect(findOrcaCli('/opt/orca/orca', 'linux', yes)).toBe(join('/opt/orca', 'resources', 'bin', 'orca'))
    expect(seen).toHaveLength(3)
  })
  test('null when it is not there (then pressing does nothing but the tooltip)', () => {
    expect(findOrcaCli(win, 'win32', () => false)).toBeNull()
  })
})

describe('pluginKeyFrom', () => {
  test('installed from Git or a folder: the folder name under orca/plugins', () => {
    expect(pluginKeyFrom('file:///C:/Users/u/AppData/Roaming/orca/plugins/acme.concept-board/f0e4a6/src/worker.ts')).toBe('acme.concept-board')
    expect(pluginKeyFrom('file:///home/u/.config/Orca/plugins/local.concept-board/current/src/worker.ts')).toBe('local.concept-board')
    expect(pluginKeyFrom('file:///home/u/.config/orca/plugins/me.board-x/1/src/worker.ts')).toBe('me.board-x')
  })
  test('anything else (dev folder, no dot, nothing after the key, no URL): the folder-install key', () => {
    expect(pluginKeyFrom('file:///C:/work/concept-board/orca-plugin/src/worker.ts')).toBe(FALLBACK_KEY)
    expect(pluginKeyFrom('file:///C:/x/orca/plugins/nodot/1/src/worker.ts')).toBe(FALLBACK_KEY)
    expect(pluginKeyFrom('file:///C:/x/orca/plugins/a.b')).toBe(FALLBACK_KEY)
    expect(pluginKeyFrom('file:///C:/x/orcaplugins/a.b/1/w.ts')).toBe(FALLBACK_KEY)
    expect(pluginKeyFrom(undefined)).toBe(FALLBACK_KEY)
    expect(FALLBACK_KEY).toBe('local.concept-board')
  })
})
