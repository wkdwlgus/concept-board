// 웹 보드를 모드 폴더(mod/web)에 만든다. 마켓플레이스는 mod 폴더만 설치하므로 서버와 패널 화면을 그 안에 둔다.
// node build.mjs [나갈 폴더]   기본: ../mod/web
import { createHash } from 'node:crypto'
import { cp, mkdir, readdir, readFile, rm } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const here = dirname(fileURLToPath(import.meta.url))
const out = process.argv[2] ?? join(here, '..', 'mod', 'web')
const panel = join(here, '..', 'orca-plugin', 'panel')
const isSource = (name) => !name.endsWith('.spec.ts')

async function files(dir) {
  const all = []
  for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile() && isSource(e.name)) all.push(join(e.parentPath, e.name))
  }
  return all.sort()
}

// 판: 들어가는 원본 파일 내용의 해시. 판이 다르면 모드의 ensure 가 떠 있는 옛 서버를 끄고 새로 띄운다.
const inputs = [
  ...(await files(join(here, 'src'))),
  ...(await files(join(here, 'static'))),
  ...(await files(join(here, '..', 'orca-plugin', 'src', 'lib'))),
  ...(await files(panel)),
]
const hash = createHash('sha256')
for (const f of inputs) hash.update(relative(here, f).replaceAll('\\', '/')).update(await readFile(f))
const version = hash.digest('hex').slice(0, 12)

await rm(out, { recursive: true, force: true })
await mkdir(join(out, 'panel'), { recursive: true })
await build({
  entryPoints: [join(here, 'src', 'main.ts')],
  outfile: join(out, 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  define: { __VERSION__: JSON.stringify(version) },
  banner: { js: '// 만든 파일(web/build.mjs). 고치지 말고 web/ 와 orca-plugin/ 을 고친 뒤 cd web && npm run build.' },
  logLevel: 'warning',
})
// 패널의 .ts 는 시험 파일과 시험 도우미뿐이다(화면은 .js). 서버도 .ts 는 내주지 않는다.
await cp(panel, join(out, 'panel'), { recursive: true, filter: (src) => !src.endsWith('.ts') })
await cp(join(here, 'static'), join(out, 'panel'), { recursive: true })
console.log(`웹 보드 ${version} → ${out}`)
