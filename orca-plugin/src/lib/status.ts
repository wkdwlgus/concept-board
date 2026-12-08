// 상태 표시줄 "개념 보드 N": 이 항목이 있어야 패널이 닫혀 있어도 워커가 돈다(Orca 호스트 API 1.2).
// 누르면 새 그림 수를 0 으로 하고 패널을 연다. 워커가 패널을 여는 호스트 API 가 없어 Orca 의 CLI 를 부른다.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'

export const ITEM = 'board'
export const COMMAND = 'open'
// 폴더에서 설치하면 local.concept-board, Git 에서 설치하면 <저장소 계정>.concept-board 다.
export const FALLBACK_KEY = 'local.concept-board'

/** 워커 API 가 자기 키를 주지 않아 설치 폴더의 file URL(…/orca/plugins/<키>/<해시>/src/worker.ts)에서 읽는다. 못 읽으면 FALLBACK_KEY. */
export function pluginKeyFrom(moduleUrl: string | undefined): string {
  const m = /\/orca\/plugins\/([^/]+\.[^/]+)\//i.exec(String(moduleUrl))
  return m ? m[1] : FALLBACK_KEY
}
const PANEL = 'concept-board'

/**
 * 워커를 돌리는 Orca 실행 파일 옆의 CLI. PATH 는 보지 않는다(리눅스의 `orca` 는 화면 낭독기다).
 * 못 찾으면 null: 누르면 아무것도 하지 않고 툴팁 안내("오른쪽 사이드바의 개념 보드")만 남는다.
 */
export function findOrcaCli(execPath: string, platform: string, exists: (p: string) => boolean = existsSync): string | null {
  const dir = dirname(execPath)
  const cli =
    platform === 'win32' ? join(dir, 'resources', 'bin', 'orca.exe')
    : platform === 'darwin' ? join(dir, '..', 'Resources', 'bin', 'orca')
    : join(dir, 'resources', 'bin', 'orca')
  return exists(cli) ? cli : null
}

export type Run = (file: string, args: string[]) => Promise<void>
const run: Run = (file, args) =>
  new Promise((ok, fail) => {
    // 워커는 ELECTRON_RUN_AS_NODE=1 로 돈다. CLI 에는 물려주지 않는다
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    execFile(file, args, { timeout: 15_000, windowsHide: true, env }, (e) => (e ? fail(e) : ok()))
  })

/** added(n) 로 새 그림 수를 더한다. 누르면 0 으로. 실패는 로그만 남기고 아무것도 하지 않는다. */
export function startStatus(
  orca: OrcaWorkerApi,
  key = FALLBACK_KEY,
  cli = findOrcaCli(process.execPath, process.platform),
  exec: Run = run,
) {
  let unseen = 0
  const show = () =>
    orca.host
      .call('statusBar.update', { id: ITEM, text: unseen > 0 ? `개념 보드 ${unseen}` : '개념 보드', tone: unseen > 0 ? 'accent' : 'neutral' })
      .catch((e) => orca.log(`상태 표시줄 바꾸기 실패: ${String(e)}`))
  const command = orca.commands.register(COMMAND, async () => {
    unseen = 0
    await show()
    if (cli === null) return orca.log('orca CLI 를 찾지 못해 패널을 열지 않는다')
    try {
      await exec(cli, ['plugin', 'open', key, '--panel', PANEL])
    } catch (e) {
      orca.log(`패널 열기 실패: ${String(e)}`)
    }
  })
  return {
    added(n: number) {
      if (n <= 0) return
      unseen += n
      void show()
    },
    dispose: () => command.dispose(),
  }
}
