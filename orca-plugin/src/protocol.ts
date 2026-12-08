// 패널 <-> worker 계약.
import type { UsageToday } from './lib/usage'
import type { PanelView } from './lib/view'

export type { PanelView, UsageToday }

declare module 'orca' {
  interface PluginRequests {
    'board.get': { output: PanelView }
    'usage.get': { output: UsageToday }
  }
  interface PluginPanelEvents {
    /** 신호만: 패널이 board.get 으로 다시 받는다. post 는 256 KiB 를 넘으면 버려진다. */
    'board.changed': null
  }
}
