// 개념 보드 worker. inbox 를 읽어 board 로 모으고 패널과 상태 표시줄에 알린다.
import type { OrcaWorkerApi } from 'orca/worker'
import { defaultInbox, startBoard } from './lib/scan'
import { pluginKeyFrom, startStatus } from './lib/status'
import { defaultBoardDir } from './lib/store'
import { defaultUsageDir, readUsage } from './lib/usage'

let stop = (): void => {}

/** 패널이 usage.get 으로 토큰 하루 합계를 묻는다. 돌려주는 함수가 멈춤이다. */
export function startUsage(orca: OrcaWorkerApi, dir: string, now: () => Date = () => new Date()): () => void {
  const h = orca.panels.handle('usage.get', () => readUsage(dir, now()))
  return () => h.dispose()
}

export default function activate(orca: OrcaWorkerApi): void {
  const key = pluginKeyFrom(import.meta.url)
  orca.log(`플러그인 키: ${key}`)
  const status = startStatus(orca, key)
  const stopBoard = startBoard(orca, defaultInbox(), defaultBoardDir(), 2000, status.added)
  const stopUsage = startUsage(orca, defaultUsageDir())
  stop = () => {
    stopBoard()
    stopUsage()
    status.dispose()
  }
}

export function deactivate(): void {
  stop()
}
