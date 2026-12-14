import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stdout } from 'node:process'
import { URL } from 'node:url'
import { JSDOM } from 'jsdom'

const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8')
const { window } = new JSDOM(html, { url: 'https://localhost/handoff-studio/' })
const { document, Node } = window
const policy = document.head.querySelector('meta[http-equiv="Content-Security-Policy"]')
assert.ok(policy, 'The production page must declare a Content Security Policy.')

const directives = new Map(policy.content.split(';').map(rule => {
  const [name, ...values] = rule.trim().split(/\s+/)
  return [name, values]
}))
for (const name of ['default-src', 'base-uri', 'connect-src', 'form-action']) {
  assert.deepEqual(directives.get(name), ["'none'"], `${name} must be disabled.`)
}
for (const name of ['script-src', 'style-src', 'worker-src']) {
  assert.deepEqual(directives.get(name), ["'self'"], `${name} must allow only same-origin assets.`)
}
for (const asset of document.querySelectorAll('script, link[rel="stylesheet"]')) {
  assert.ok(policy.compareDocumentPosition(asset) & Node.DOCUMENT_POSITION_FOLLOWING, 'Load active assets after the policy.')
  const assetPath = asset.getAttribute('src') ?? asset.getAttribute('href')
  assert.ok(assetPath?.startsWith('./assets/'), 'Keep application assets relative to the deployment path.')
}
assert.ok(document.querySelector('script[type="module"]'), 'The production entry script must exist.')
window.close()
stdout.write('Production Content Security Policy and relative asset paths verified.\n')
