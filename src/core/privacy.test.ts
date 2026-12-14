import { describe, expect, it } from 'vitest'
import { maskText, scanText, scanWorkspace } from './privacy'
import { makeWorkspace } from './test-helpers'

const options = { maskEmails: true, maskHomePaths: true }
describe('privacy scanning', () => {
  it('masks repeated keys with UTF-16 offsets after Unicode', () => {
    const key = `sk-${'A'.repeat(32)}`
    const text = `机器人😀 ${key} ${key}`
    const findings = scanText(text, options)
    expect(findings).toHaveLength(2)
    expect(findings.map(f => text.slice(f.start, f.end))).toEqual([key, key])
    expect(findings[0].start).toBe(6)
    expect(maskText(text, options).text).toBe('机器人😀 [REDACTED] [REDACTED]')
  })
  it('merges overlapping assignment and key findings', () => {
    const text = `api_key="sk-${'B'.repeat(32)}"`
    expect(scanText(text, options)).toHaveLength(1)
    expect(maskText(text, options).text).toBe('api_key="[REDACTED]"')
  })
  it('masks entire multiline private keys before inner findings', () => {
    const text = `before\n-----BEGIN RSA PRIVATE KEY-----\nsk-${'C'.repeat(32)}\n-----END RSA PRIVATE KEY-----\nafter`
    expect(maskText(text, options).text).toBe('before\n[REDACTED]\nafter')
    expect(scanText(text, options)).toMatchObject([{ kind: 'private-key' }])
  })
  it.each([
    ['password = "fictional-secret-123"', 'password = "[REDACTED]"'],
    ['TOKEN: abcdefghijklmnop', 'TOKEN: [REDACTED]'],
    ['DATABASE_PASSWORD="fictional-secret-123"', 'DATABASE_PASSWORD="[REDACTED]"'],
    ['"C:\\Users\\Fictional User\\notes.txt"', '"[REDACTED]"'],
    ['https://demo:fictional-password@example.test/path', 'https://[REDACTED]@example.test/path'],
    ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmaWN0aW9uYWwifQ.abcdefghijklmnop', '[REDACTED]'],
    ['hello demo@example.test', 'hello [REDACTED]'],
    ['C:\\Users\\Fictional\\notes.txt', '[REDACTED]'],
    ['/home/fictional/notes.txt and /Users/Fictional/notes.txt', '[REDACTED] and [REDACTED]'],
  ])('masks sensitive pattern %s', (text, expected) => { expect(maskText(text, options).text).toBe(expected) })
  it.each(['password = true', 'token = 42', 'api_key = process.env.KEY', 'password = "example"', 'token = ${TOKEN}', 'token = <your-token>', 'password policy = strong'])('avoids assignment false positives in %s', text => {
    expect(scanText(text, options)).toEqual([])
  })
  it('allows optional email and path scans to be disabled while retaining keys', () => {
    expect(maskText(`demo@example.test /home/demo/file sk-${'D'.repeat(32)}`, { maskEmails: false, maskHomePaths: false }).text).toBe('demo@example.test /home/demo/file [REDACTED]')
  })
  it('uses a complete compact placeholder within portable field bounds', () => {
    const result = maskText(`${'x'.repeat(235)} demo@example.test`, options, 240).text
    expect(result).toBe('x'.repeat(235) + ' [X]')
    expect(result.length).toBeLessThanOrEqual(240)
  })
  it('preserves the entire safe suffix when bounded redaction would expand a valid field', () => {
    const text = 'a@b.co '.repeat(20) + 'SAFE_SUFFIX'
    const result = maskText(text, options, text.length)
    expect(result.text).toBe('[MASK] '.repeat(20) + 'SAFE_SUFFIX')
    expect(result.text).toHaveLength(text.length)
  })
  it('provides field locations without duplicating or exposing raw values', () => {
    const workspace = makeWorkspace([{ body: 'demo@example.test' }])
    workspace.title = 'demo@example.test'
    workspace.sources[0].name = 'demo@example.test'
    expect(scanWorkspace(workspace, options)).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'title', start: 0 }),
      expect.objectContaining({ field: 'name', sourceId: 'source-0' }),
      expect.objectContaining({ field: 'body', noteId: 'note-0' }),
    ]))
    expect(JSON.stringify(scanWorkspace(workspace, options))).not.toContain('demo@example.test')
  })
  it.each([
    { pattern: 'a.', maskEmails: true }, { pattern: 'a.', maskEmails: false },
    { pattern: 'a-', maskEmails: true }, { pattern: 'a-', maskEmails: false },
  ])('bounds near-miss scans for $pattern with maskEmails=$maskEmails', ({ pattern, maskEmails }) => {
    const text = pattern.repeat(50_000)
    const start = performance.now()
    expect(scanText(text, { maskEmails, maskHomePaths: true })).toEqual([])
    const elapsed = performance.now() - start
    expect(elapsed, `100000-character ${pattern} near-miss took ${elapsed.toFixed(1)}ms`).toBeLessThan(500)
  }, 20_000)
  it('retains long email local parts and domain matching with exact Unicode offsets', () => {
    const email = `${'a.'.repeat(25_000)}demo@example.test`
    const text = `😀 ${email} suffix`
    expect(scanText(text, options)).toEqual([{ start: 3, end: 3 + email.length, kind: 'email' }])
    expect(maskText(text, options).text).toBe('😀 [REDACTED] suffix')
  })
  it.each([true, false])('retains long credential URLs with maskEmails=%s', maskEmails => {
    const scheme = `${'a.'.repeat(25_000)}https`
    const credentials = `demo:${'p-'.repeat(25_000)}`
    const text = `😀 ${scheme}://${credentials}@example.test/path`
    expect(scanText(text, { maskEmails, maskHomePaths: true })).toEqual([{ start: 3 + scheme.length + 3, end: 3 + scheme.length + 3 + credentials.length, kind: 'credential' }])
    expect(maskText(text, { maskEmails, maskHomePaths: true }).text).toBe(`😀 ${scheme}://[REDACTED]@example.test/path`)
  })
  it.each([
    ['a@b.co@c.test', '[REDACTED]@c.test'],
    ['a@b.co-rest@c.test', '[REDACTED][REDACTED]'],
    ['..demo@example.test..--', '..[REDACTED]..--'],
    ['a@b..co a@-b.co a@b.co1', 'a@b..co a@-b.co a@b.co1'],
    ['a@b.co1.test a@b.com_suffix', '[REDACTED] a@b.com_suffix'],
    ['1http://user:pass@example.test/path', '1http://user:[REDACTED]/path'],
    ['1.http://user:pass@example.test/path', '1.http://[REDACTED]@example.test/path'],
    ['https://:pass@example.test/path', 'https://:[REDACTED]/path'],
  ])('preserves email and URL boundary behavior for %s', (text, expected) => {
    expect(maskText(text, options).text).toBe(expected)
  })
  it('bounds maximum-note near misses and repeated JWT header prefixes', () => {
    for (const text of ['a.'.repeat(100_000), 'eyJ'.repeat(33_333)]) {
      const start = performance.now()
      expect(scanText(text, options)).toEqual([])
      const elapsed = performance.now() - start
      expect(elapsed, `${text.slice(0, 3)} near-miss took ${elapsed.toFixed(1)}ms`).toBeLessThan(500)
    }
  }, 20_000)
  it('preserves the previous email grammar across a bounded punctuation corpus', () => {
    // The retired expression is a reference oracle only for these short fixtures.
    const previousEmail = /\b[A-Za-z\d.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z\d](?:[A-Za-z\d.-]*[A-Za-z\d])?\.[A-Za-z]{2,}\b/g
    const prefixes = ['', '😀 ', '..', '_', 'word ', 'a@b.co']
    const locals = ['demo', '+demo', 'a.b', 'a--b', '_x', 'x/y', 'x?y', 'x`y']
    const domains = ['example.test', 'b.co-rest@c.test', 'b.com_suffix', 'b..co', '1.co', 'a-b.co', 'b.co1.test', 'b.co1', 'x.test..--', 'a.b.c.de']
    for (const prefix of prefixes) for (const local of locals) for (const domain of domains) {
      const text = `${prefix}${local}@${domain}`
      expect(maskText(text, { maskEmails: true, maskHomePaths: false }).text, text).toBe(text.replace(previousEmail, '[REDACTED]'))
    }
  })
  it('preserves the previous credential URL grammar across a bounded punctuation corpus', () => {
    const previousUrl = /\b[a-z][a-z\d+.-]*:\/\/([^\s/@]+:[^\s/@]+)@/gi
    for (const prefix of ['', '_', '1', '.', '😀 ']) for (const scheme of ['https', 'a.b+c-d', '1http', '1.http', '_http', 'a--', '1']) {
      for (const credentials of ['u:p', 'u:pp:xx', ':pass', '::pass', 'u:', 'u:p@nested', 'u/p:x']) {
        const text = `${prefix}${scheme}://${credentials}@example.test/path`
        const expected = text.replace(previousUrl, (match: string, value: string) => `${match.slice(0, -value.length - 1)}[REDACTED]@`)
        expect(maskText(text, { maskEmails: false, maskHomePaths: false }).text, text).toBe(expected)
      }
    }
  })
  it('retains long valid email domains without restricting their previous length', () => {
    const email = `demo@${'long-'.repeat(15_000)}example.test`
    expect(scanText(`😀 ${email}`, options)).toEqual([{ start: 3, end: 3 + email.length, kind: 'email' }])
  })
})
