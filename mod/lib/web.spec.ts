import { expect, test } from 'vitest'
import { ensureWeb, serverPath, webText, type Run } from './web.ts'

const ran: (readonly string[])[] = []
const answer = (r: { exitCode: number; stdout?: string; stderr?: string }): Run => async (argv, init) => {
  ran.push([...argv, String(init.timeoutMs)])
  return { stdout: '', stderr: '', ...r }
}

test('the server ships inside the plugin folder', () => {
  expect(serverPath('C:\\p\\concept-board\\0.2.0')).toBe('C:\\p\\concept-board\\0.2.0\\web\\server.mjs')
  expect(serverPath('C:\\p\\mod\\')).toBe('C:\\p\\mod\\web\\server.mjs')
  expect(serverPath('C:/p/mod//')).toBe('C:/p/mod\\web\\server.mjs')
})

test('runs node with ensure and gives back the address it prints', async () => {
  ran.length = 0
  expect(await ensureWeb(answer({ exitCode: 0, stdout: 'http://127.0.0.1:47615/\n' }), 'C:\\p')).toEqual({ url: 'http://127.0.0.1:47615/' })
  expect(ran).toEqual([['node', 'C:\\p\\web\\server.mjs', 'ensure', '15000']])
})

test.each([
  ['a failure with a reason', { exitCode: 1, stderr: '포트 47615 를 다른 프로그램이 쓰고 있다\n' }, '포트 47615 를 다른 프로그램이 쓰고 있다'],
  ['a failure without a reason', { exitCode: 3 }, '웹 보드 서버를 띄우지 못했다(끝 코드 3)'],
  ['exit 0 but not an address', { exitCode: 0, stdout: 'hello\n' }, '웹 보드 서버를 띄우지 못했다(끝 코드 0)'],
  ['exit 0 with an address somewhere else', { exitCode: 0, stdout: 'see http://127.0.0.1:47615/ now' }, '웹 보드 서버를 띄우지 못했다(끝 코드 0)'],
  ['an address after other text', { exitCode: 0, stdout: 'see http://127.0.0.1:47615/' }, '웹 보드 서버를 띄우지 못했다(끝 코드 0)'],
  ['an address with a failing exit code', { exitCode: 1, stdout: 'http://127.0.0.1:47615/' }, '웹 보드 서버를 띄우지 못했다(끝 코드 1)'],
  ['an address that is not this machine', { exitCode: 0, stdout: 'http://evil.example:47615/' }, '웹 보드 서버를 띄우지 못했다(끝 코드 0)'],
  ['an address without a port', { exitCode: 0, stdout: 'http://127.0.0.1/' }, '웹 보드 서버를 띄우지 못했다(끝 코드 0)'],
  ['an address with a path', { exitCode: 0, stdout: 'http://127.0.0.1:1/x' }, '웹 보드 서버를 띄우지 못했다(끝 코드 0)'],
])('%s is an error', async (_, r, error) => {
  expect(await ensureWeb(answer(r), 'C:\\p')).toEqual({ error })
})

test('no node on PATH', async () => {
  const missing: Run = async () => {
    throw new Error('ENOENT')
  }
  expect(await ensureWeb(missing, 'C:\\p')).toEqual({ error: '웹 보드에는 Node.js 20 이상이 필요하다(node 를 찾지 못했다)' })
})

test('the line shown to the person', () => {
  expect(webText('http://127.0.0.1:47615/')).toBe('개념 보드: http://127.0.0.1:47615/')
})
