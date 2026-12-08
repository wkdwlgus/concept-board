// 변이 시험용: 원본을 제자리에서 바꾸므로, 만든 파일과 원본을 비교하는 build.spec 은 모든 변이를 잘못 잡는다. 뺀다.
import { defineConfig, mergeConfig } from 'vitest/config'
import base from './vitest.config'

export default mergeConfig(base, defineConfig({ test: { exclude: ['src/build.spec.ts'] } }))
