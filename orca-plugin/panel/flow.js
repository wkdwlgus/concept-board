// 흐름 순서 · 레인 묶기. 그리기와 Orca 를 모른다. 시험: flow.spec.ts, 변이 시험: Stryker.

/**
 * 화살표를 따라 위상 정렬한 상자 순서(상자 번호 = 자리 + 1). 갈림길에서만 쓰이는 상자도 들어간다.
 * 들어오는 화살표가 다 지난 상자 중 그림에 먼저 적힌 상자를 먼저 놓는다.
 * 고리가 있어 그런 상자가 없으면, 남은 상자 중 아직 안 지난 화살표가 가장 적게 들어오는 상자(같으면 먼저 적힌 상자)로 고리를 끊는다.
 * 자기에게 돌아오는 화살표는 세지 않는다. 시험이 고리 · 겹친 화살표 · 없는 상자를 가리키는 화살표를 함께 본다.
 */
export function flowOrder(d) {
  const n = d.nodes.length
  const at = new Map(d.nodes.map((nd, i) => [nd.id, i]))
  // 화살표가 없는 그림(edges 칸 없음)은 빈 목록. 이 ?? [] 를 아무 값의 목록으로 바꾸는 변이는 동등하다: 그 값의 from · to 가 없어 아래 거르기에서 빠진다
  // b !== undefined 를 늘 참으로 바꾸는 변이도 동등하다: 없는 상자로 가는 화살표는 left[undefined] 만 건드리고, 그 칸은 읽지 않는다(이 줄의 나머지 조건은 시험이 잡는다)
  // Stryker disable next-line ArrayDeclaration,ConditionalExpression
  const edges = (d.edges ?? []).map((e) => [at.get(e.from), at.get(e.to)]).filter(([a, b]) => a !== undefined && b !== undefined && a !== b)
  const left = new Array(n).fill(0) // 아직 안 지난 들어오는 화살표 수
  for (const [, b] of edges) left[b]++
  // new Array() 로 바꾸는 변이는 동등하다: 빈 칸도 !undefined 로 아직 안 지난 상자다
  // Stryker disable next-line ArrayDeclaration
  const done = new Array(n).fill(false)
  const order = []
  while (order.length < n) {
    let pick = -1
    for (let i = 0; i < n; i++) if (!done[i] && (pick < 0 || left[i] < left[pick])) pick = i
    done[pick] = true
    order.push(pick)
    for (const [a, b] of edges) if (a === pick) left[b]--
  }
  return order
}

/** 상자마다 번호(1부터). */
export const numbers = (order) => order.map((_, i) => order.indexOf(i) + 1)

/**
 * 상자가 실제로 사는 곳(레인). 부품은 where 첫 칸이 알려진 곳을 말하면 그곳, 아니면 종류로 정한다.
 * 부품이 아닌 상자는 화살표로 이어진 상자들의 레인 중 가장 많은 것을 따른다(같으면 그림에 먼저 적힌 화살표 쪽).
 * 이어진 부품이 없으면 이웃이 레인을 얻을 때까지 되풀이하고, 부품과 끝내 이어지지 않으면 레인 없이(null) 둔다.
 * 레인이 둘 이상일 때만 레인 이름들을 돌려주고, 아니면 null 이다(한 줄짜리 레인은 그릴 까닭이 없다).
 */
export const LANE_OF_KIND = {
  에이전트: 'Claude Code 세션', 스킬: 'Claude Code 세션', 훅: 'Claude Code 세션',
  모드: '모드', 'MCP 도구': 'MCP 서버', 파일: '파일 시스템',
  스크립트: '프로그램', 도구: '프로그램', 시험: '프로그램',
}
/** where 첫 칸으로 고르는 곳. 경로가 먼저다: `~/.orca-…` 는 Orca 가 아니라 파일이다. */
export const LANE_OF_WHERE = [
  [/^(~|%|[A-Za-z]:[\\/]|\/|\\|\.)/, '파일 시스템'],
  [/orca/i, 'Orca'],
  [/mcp/i, 'MCP 서버'],
  [/claude|settings\.json/i, 'Claude Code 세션'],
]
export function lanes(d, kindOf, whereOf) {
  let lane = d.nodes.map((nd, i) => {
    const kind = kindOf(i) ?? nd.kind
    if (!(kind in LANE_OF_KIND)) return null
    // where 가 없으면 RegExp.test 가 "undefined" 라는 글을 보고, 어느 곳과도 맞지 않는다(시험)
    const w0 = whereOf(i)?.[0]
    return LANE_OF_WHERE.find(([re]) => re.test(w0))?.[1] ?? LANE_OF_KIND[kind]
  })
  const at = new Map(d.nodes.map((nd, i) => [nd.id, i]))
  // 상자마다 이웃: 그림에 적힌 화살표 순서대로. 자기 고리는 넣어도 같다(자기 레인은 아직 없을 때만 센다)
  const near = lane.map(() => [])
  // Stryker disable next-line ArrayDeclaration: 동등 변이. 그 값의 from · to 가 없어 아래에서 걸러진다
  for (const e of d.edges ?? []) {
    const [a, b] = [at.get(e.from), at.get(e.to)]
    if (a === undefined || b === undefined) continue
    near[a].push(b)
    near[b].push(a)
  }
  /** 이웃 레인 중 가장 많은 것(같으면 먼저 센 것). 레인 있는 이웃이 없으면 null */
  const most = (i) => {
    const count = new Map()
    for (const j of near[i]) if (lane[j] !== null) count.set(lane[j], (count.get(lane[j]) ?? 0) + 1)
    // Map 은 넣은 순서를 지킨다: 같은 수면 먼저 적힌 화살표의 레인
    let best = null
    for (const [l, c] of count) if (best === null || c > count.get(best)) best = l
    return best
  }
  // 한 걸음씩: 이번 걸음은 앞 걸음까지 정해진 레인만 본다. 더 바뀌지 않으면 멈춘다
  for (;;) {
    const next = lane.map((l, i) => l ?? most(i))
    if (next.every((l, i) => l === lane[i])) break
    lane = next
  }
  return new Set(lane.filter((l) => l !== null)).size > 1 ? lane : null
}
