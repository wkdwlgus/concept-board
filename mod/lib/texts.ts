// 모델이 읽는 글. 문구가 에이전트 행동을 정한다(설계 5-2, format-v2.md).

const KINDS = '부품 kind: MCP 도구 · 스킬 · 훅 · 모드 · 스크립트 · 파일 · 도구 · 시험 · 에이전트. 부품 아님: 단계 · 판단 · 결과.'
const LIVES =
  'kind 는 이름 모양이 아니라 사는 곳으로 고른다. 모드가 등록한 도구(mcp__ 이름이어도)와 모드 안의 훅은 `모드`. `MCP 도구` 는 실제 MCP 서버가 주는 도구만, `훅` 은 Claude Code 설정의 훅만.'

const TERM_RULE = '스스로 만든 한국어 용어 대신 표준어를 쓴다. 기술 용어가 필요하면 널리 쓰는 이름을 쓰고 terms 에 이름(term)과 처음 보는 사람이 이해할 한두 문장(means)을 적는다.'

// 모든 요청에 실리는 글이라 언제 부르는지와 검사기가 못 잡는 뜻 규칙만 둔다. 길이 · 개수 · 필수 칸은 inputSchema 와 DENY_RULES 에.
export const TOOL_DESCRIPTION = `개념·흐름을 설명할 때 그 내용을 상자와 화살표 그림으로 낸다(좌표·설명 글 없음). 그림을 내라는 턴 지시가 있으면 반드시 부른다.
- ${LIVES}
- 코드식 이름은 terms 에 뜻을 적는다.
- 부품 상자의 part.is 는 한 줄 정체. 직접 확인한 것만 src(근거), 아니면 guess: true.
- key 는 구체적으로("워커"가 아니라 "orchestration 워커"). 같은 key 는 모든 그림에서 같은 카드다.
틀리면 고칠 곳과 규칙이 돌아온다. 같은 턴에 고쳐 다시 부른다.`

export const TURN_INSTRUCTION = `이 질문에 답하면서 mcp__concept-board__submit_diagram 으로 그림을 내라. ${TERM_RULE}`

export const DENY_HEAD = '그림 형식이 틀렸다. 아래를 고쳐 같은 턴에 다시 불러라:'

// 틀렸을 때만 실리는 자세한 규칙(예전 도구 설명에 늘 실리던 것).
export const DENY_RULES = `규칙:
- title 40자 이하. 상자 1~10개, 화살표 20개 이하. 넘으면 그림을 나눠 여러 번 부른다.
- 상자: id(12자 이하, 겹치지 않음), label(20자 이하, 한글 12자 안팎), kind.
- ${KINDS}
- 부품 상자는 part 필수, part.is(한 줄 정체) 필수. src 와 guess: true 중 정확히 하나. \`모드\` 부품은 who(누가 부르나) 필수. 선택: key, io [인풋, 아웃풋], me, when, where(소속 경로 배열, 6칸 이하).
- key 가 없으면 label 이 key.
- mcp__<서버>__<도구> 는 이름에서 where 를 [<서버>, <도구>] 로 채우고 src 를 "도구 이름"으로 적어도 된다. kind 는 사는 곳 규칙대로.
- 부품 아닌 상자는 part 없이 does(한 줄, 선택)만.
- terms: 선택. 상자 글의 코드식 이름마다 글에 쓴 그대로 term 에 적는다. term 60자, means 200자, 40개 이하.
- 화살표: from·to 는 상자 id, label 12자 이하(선택).`

// 계획 0 에서 30/30 을 맞힌 이름표 그대로(probe/mod/hooks/register.ts 의 LONG).
export const CLASSIFY_LABELS: { readonly [label: string]: 'draw' | 'none' } = {
  '처음 묻는 질문: 어떤 개념·용어·도구가 무엇인지, 차이나 이유를 묻는다': 'draw',
  '되묻기: 앞서 받은 설명이 이해되지 않거나 와닿지 않아 다시·쉽게 설명해 달라고 한다': 'draw',
  '그 밖: 작업 지시, 다시 실행·확인 요청, 승인, 잡담': 'none',
}

export function fallbackPrompt(answer: string): string {
  return `아래 답의 개념·흐름을 그림 하나로 옮겨라. JSON 객체 하나만 내고 다른 글은 쓰지 마라.
칸은 title · nodes · edges · terms 다. 좌표·설명 글은 넣지 않는다.
- title: 40자 이하.
- nodes: 상자 1~10개. 상자 = { id(12자 이하, 겹치지 않음), label(20자 이하), kind, part 또는 does }.
- ${KINDS}
- ${LIVES}
- ${TERM_RULE}
- 부품 상자는 part 필수: { is: 한 줄 정체(200자 이하) }. kind 가 모드면 who(누가 부르나, 200자 이하)도 필수. 선택: key(60자 이하), where(글 배열 1~6칸).
- 이 그림의 부품은 모두 추측으로 표시된다. part 에 src 와 guess 를 쓰지 마라.
- 부품 아닌 상자는 part 를 쓰지 않는다. does(한 줄, 200자 이하)는 선택.
- terms: 선택. 코드식 이름마다 { term, means } (term 60자, means 200자, 40개 이하).
- edges: 화살표 0~20개 배열. { from, to, label(12자 이하, 선택) }. from·to 는 있는 상자 id.

답:
${answer}`
}
