// mod/web 은 만든 파일이다. web/ · orca-plugin/ 을 고치고 다시 만들지 않으면 설치한 사람은 옛 서버 · 옛 화면을 받는다.
import { execFileSync } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const web = fileURLToPath(new URL('..', import.meta.url))
const list = async (dir: string) =>
  (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)).replaceAll('\\', '/'))
    .sort()

test('mod/web is the fresh build of web/ and orca-plugin/panel (run: cd web && npm run build)', async () => {
  const out = await mkdtemp(join(tmpdir(), 'cb-build-'))
  try {
    execFileSync(process.execPath, [join(web, 'build.mjs'), out], { stdio: 'pipe' })
    const committed = join(web, '..', 'mod', 'web')
    const names = await list(out)
    expect(await list(committed)).toEqual(names)
    expect(names).toContain('server.mjs')
    expect(names).toContain('panel/shim.js')
    expect(names.filter((n) => n.endsWith('.spec.ts'))).toEqual([])
    for (const n of names) expect([n, (await readFile(join(committed, n))).equals(await readFile(join(out, n)))]).toEqual([n, true])
  } finally {
    await rm(out, { recursive: true, force: true })
  }
})
