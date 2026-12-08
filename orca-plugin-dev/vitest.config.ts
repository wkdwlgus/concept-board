import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// 시험 파일은 ../orca-plugin 안에 있고, vitest 는 이 폴더의 node_modules 에서 찾는다.
// 캐시는 이 폴더에 둔다: root 기본값(../orca-plugin/node_modules)에 두면 설치에 실린다.
export default defineConfig({
  root: '../orca-plugin',
  cacheDir: fileURLToPath(new URL('./node_modules/.vite', import.meta.url)),
  test: {
    include: ['src/**/*.spec.ts', 'panel/**/*.spec.ts'],
    fsModuleCachePath: fileURLToPath(new URL('./node_modules/.vitest-cache', import.meta.url)),
  },
})
