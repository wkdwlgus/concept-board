import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { fileIn, hostOk, inject, REQUESTS, typeOf } from './guard'

describe('pieces', () => {
  test('the shim goes in at the end of head, before the panel module runs', () => {
    expect(inject('<html><head><title>t</title></head><body><script type="module" src="./panel.js"></script></body></html>')).toBe(
      '<html><head><title>t</title><link rel="icon" href="data:,"><link rel="stylesheet" href="./web.css"><script src="./shim.js"></script></head><body><script type="module" src="./panel.js"></script></body></html>',
    )
  })

  test('only this machine’s own names for the server are accepted as Host', () => {
    expect(hostOk('127.0.0.1:47615', 47615)).toBe(true)
    expect(hostOk('localhost:47615', 47615)).toBe(true)
    expect(hostOk('evil.example:47615', 47615)).toBe(false)
    expect(hostOk('127.0.0.1:47616', 47615)).toBe(false)
    expect(hostOk('127.0.0.1', 47615)).toBe(false)
    expect(hostOk(undefined, 47615)).toBe(false)
  })

  test('files outside the panel folder are never served', () => {
    const p = join('C:', 'x', 'panel')
    expect(fileIn(p, '/panel.js')).toBe(join(p, 'panel.js'))
    expect(fileIn(p, '/vendor/a.woff2')).toBe(join(p, 'vendor', 'a.woff2'))
    expect(fileIn(p, '/../secret.js')).toBeNull()
    expect(fileIn(p, '/..%2fsecret.js')).toBeNull()
    expect(fileIn(p, '/%E0%A4%A')).toBeNull()
    expect(fileIn(p, '/')).toBeNull()
  })

  test('content types: what the panel needs, nothing else; tests are never served', () => {
    expect(typeOf('C:/p/index.html')).toBe('text/html; charset=utf-8')
    expect(typeOf('C:/p/panel.js')).toBe('text/javascript; charset=utf-8')
    expect(typeOf('C:/p/web.css')).toBe('text/css; charset=utf-8')
    expect(typeOf('C:/p/vendor/gaegu.woff2')).toBe('font/woff2')
    expect(typeOf('C:/p/data.json')).toBe('application/json; charset=utf-8')
    expect(typeOf('C:/p/draw.spec.ts')).toBeNull()
    expect(typeOf('C:/p/notes.txt')).toBeNull()
    expect(typeOf('C:/p/x.ts')).toBeNull()
    expect(typeOf('C:/p/noext')).toBeNull()
  })

  test('only the two board requests the panel makes', () => {
    expect(REQUESTS).toEqual(['board.get', 'board.page', 'usage.get'])
  })
})

