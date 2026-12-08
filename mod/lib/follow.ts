// 웹 보드의 "지금 보는 세션 따라가기". 브라우저는 사람이 어느 창을 보는지 모르니 모드가 알린다:
// 이 세션 창이 포커스를 얻은 순간, 또는 사람이 이 세션에 질문한 순간 focus.json 에 이 세션을 적는다(마지막에 쓴 것이 이긴다).
// 포커스를 모르는 곳(데스크톱 앱 Code 탭은 늘 unknown)은 질문만으로 따라간다. 시계 · I/O 없음, 쓰기는 register.ts.
import { isAgentMail } from './reask.ts'

export type FollowWhy = 'focus' | 'prompt'

/** 엔진 focus 값이 바뀌었을 때: 포커스를 얻었을 때만 적는다(blurred · unknown 은 무시). */
export const onFocus = (value: unknown): FollowWhy | null => (value === 'focused' ? 'focus' : null)

// 사람이 이 세션에서 직접 보낸 것으로 보는 출처: 터미널의 Enter, 데스크톱 · Orca 채팅처럼 앱이 넘긴 것(sdk), 출처를 모르는 것.
// 작업 알림 · 예약 · 다른 세션 · 휴대폰 원격 등은 사람이 이 창을 보고 있다는 뜻이 아니다.
const HUMAN = new Set(['composer', 'sdk', 'unclassified'])

/** 질문이 들어왔을 때: 사람이 보낸 것만 적는다. 메타 · 동료 메시지(Orca 메일)는 빼고, 슬래시 명령은 사람이 친 것이라 넣는다. */
export function onPrompt(e: { isMeta?: boolean; text: string; origin?: { kind: string } }): FollowWhy | null {
  if (e.isMeta || isAgentMail(e.text)) return null
  return HUMAN.has(e.origin?.kind ?? 'unclassified') ? 'prompt' : null
}

// shortcut: 경로를 `\` 로만 잇는다(Windows 전용, inbox.ts 와 같다), 다른 OS 를 지원할 때 경로 결합을 바꾼다.
export const focusFile = (userProfile: string): string => `${userProfile}\\.orca-concept-board\\focus.json`

export type FollowFs = { write(path: string, text: string): Promise<unknown>; rename(from: string, to: string): Promise<unknown> }

/** 세션마다 다른 임시 파일에 쓴 뒤 바꿔 넣는다: 두 세션이 동시에 써도 읽는 쪽은 둘 중 하나를 온전히 본다. */
export async function writeFollow(
  fs: FollowFs,
  path: string,
  tag: string,
  rec: { session: string; workspacePath: string; at: string; why: FollowWhy },
): Promise<void> {
  const tmp = `${path}.${tag}.tmp`
  await fs.write(tmp, JSON.stringify(rec))
  await fs.rename(tmp, path)
}
