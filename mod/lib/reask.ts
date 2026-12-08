export const REASK_PATTERNS: readonly RegExp[] = [
  /와\s*닿/,
  /이해\s*가?\s*안/,
  /무슨\s*(말|뜻)/,
  /모르겠/,
  /헷갈/,
  /(다시|더)\s*쉽게/,
  /쉽게\s*다시/,
]

export const isReask = (text: string): boolean => REASK_PATTERNS.some(p => p.test(text))

export const isAgentMail = (text: string): boolean => text.trimStart().startsWith('──── From:')
