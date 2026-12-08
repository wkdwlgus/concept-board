// 시험이 함께 쓰는 그림. 시험 파일(*.spec.ts)끼리 import 하면 그쪽 시험까지 두 번 돈다.
import { flowOrder, lanes, numbers } from './flow.js'

const edge = (from: string, to: string, label?: string) => ({ from, to, label })

// 승인 시안(2026-12-08 board-v5-smooth)의 그림: 질문 → 판별 훅 → 에이전트 → 제출 도구 / 대신 그리기 → 공용 폴더 → 워커 → 보드
export const MOCKUP = {
  nodes: [
    { id: 'q', label: '사용자 질문', kind: '단계', does: '세션에 입력한 질문' },
    { id: 'h', label: '판별 훅', kind: '모드', part: { is: '질문이 개념 질문이나 되묻기인지 가리는 훅', who: '질문을 보낼 때마다 저절로 돈다', src: 'x' } },
    { id: 'a', label: '세션 에이전트', kind: '에이전트', part: { is: '지금 대화 중인 Claude. 무엇을 그릴지 판단', src: 'x' } },
    { id: 't', label: '그림 제출 도구', kind: '모드', part: { is: '에이전트가 그림을 넘기는 창구', who: '세션 에이전트가 부른다', src: 'x' } },
    { id: 'f', label: '대신 그리기 훅', kind: '모드', part: { is: '에이전트가 그림을 안 냈을 때 대신 그리는 안전망', who: '답이 끝날 때 저절로 돈다', src: 'x' } },
    { id: 'x', label: '공용 폴더', kind: '파일', part: { is: '세션들이 낸 그림이 모이는 우편함', where: ['%USERPROFILE%', '.orca-concept-board'], src: 'x' } },
    { id: 'p', label: 'Orca 플러그인 워커', kind: '도구', part: { is: '공용 폴더의 그림을 검사·저장하는 Orca 쪽 프로그램', where: ['Orca', '플러그인'], src: 'x' } },
    { id: 'b', label: '개념 보드', kind: '단계', does: '지금 보는 이 화면' },
  ],
  edges: [edge('q', 'a'), edge('q', 'h', '질문 먼저'), edge('h', 'a', '그림 지시'), edge('a', 't', '부름'), edge('a', 'f', '안 부름'), edge('t', 'x', '형식 통과'), edge('f', 'x', '추측 표시'), edge('x', 'p'), edge('p', 'b')],
}
/** 패널이 큰 그림에 주는 look 과 같은 모양(카드 대신 그림 안의 part 를 쓴다) */
export function look5(d: any, extra: any = {}) {
  const order = flowOrder(d)
  return {
    cardKind: () => null, guess: (i: number) => !!d.nodes[i].part?.guess, others: () => 0,
    no: numbers(order), sub: (i: number) => d.nodes[i].part?.is ?? d.nodes[i].does,
    lane: lanes(d, () => null, (i: number) => d.nodes[i].part?.where), ...extra,
  }
}
