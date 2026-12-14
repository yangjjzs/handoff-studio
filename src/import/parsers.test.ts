import { describe, expect, it } from 'vitest'
import { parseDocument } from './index'
import { MAX_FILE_BYTES, MAX_NOTE_CHARS, MAX_NOTES } from '../core/limits'
import type { Workspace } from '../core/types'

const input = (text: string, name = 'example.json') => ({ name, text, bytes: new TextEncoder().encode(text).length, sha256: 'a'.repeat(64), importedAt: '2026-12-14T00:00:00Z' })
const parse = (value: unknown, name = 'example.json') => parseDocument(input(JSON.stringify(value), name))
const message = (role: string, text: unknown) => ({ author: { role }, content: { parts: [text] } })
const conversation = () => ({ title: 'Fictional planning', current_node: 'chosen', mapping: {
  root: { parent: null, message: null },
  user: { parent: 'root', message: message('user', 'Plan the launch') },
  chosen: { parent: 'user', message: message('assistant', 'Chosen answer') },
  other: { parent: 'user', message: message('assistant', 'Old branch') },
} })
const portable = (): Workspace => ({ schemaVersion: 1, id: 'workspace-1', title: 'Fictional', task: '', updatedAt: '2026-12-14T00:00:00Z',
  sources: [{ id: 'source-old', name: 'example.md', format: 'markdown', bytes: 5, sha256: 'b'.repeat(64), importedAt: '2026-12-14T00:00:00Z' }],
  notes: [{ id: 'note-old', sourceId: 'source-old', title: 'Title', body: 'Hello', category: 'reference', locator: 'L1', role: 'assistant', selected: true, pinned: false }],
})

describe('Markdown and text imports', () => {
  it('splits headings outside both fence styles and preserves normalized source lines', () => {
    const result = parseDocument(input('# Intro\r\nhello\r\n```md\r\n# code heading\r\n```\r\n~~~\r\n## also code\r\n~~~\r\n## Next\r\nworld', 'notes.md'))
    expect(result.notes.map(note => note.title)).toEqual(['Intro', 'Next'])
    expect(result.notes.map(note => note.locator)).toEqual(['L1-L8', 'L9-L10'])
    expect(result.notes[0].body).toContain('# code heading\n```')
    expect(result.notes[0].body).toContain('## also code')
  })
  it('keeps a plain text document whole and suggests a category', () => {
    const result = parseDocument(input('Next task\nPrepare the fictional release.', 'todo.txt'))
    expect(result.notes).toHaveLength(1)
    expect(result.notes[0]).toMatchObject({ body: 'Next task\nPrepare the fictional release.', category: 'task', locator: 'L1-L2' })
  })
  it('warns clearly for empty documents', () => {
    expect(parseDocument(input(' \r\n', 'empty.md'))).toMatchObject({ notes: [], warnings: [{ code: 'empty-document' }] })
  })
  it('rejects oversized bodies without truncation', () => {
    expect(() => parseDocument(input('x'.repeat(MAX_NOTE_CHARS + 1), 'large.txt'))).toThrow(/200000|200,000/)
  })
  it('rejects excessive notes without truncation', () => {
    expect(() => parseDocument(input(Array.from({ length: MAX_NOTES + 1 }, (_, i) => `# Note ${i}\ntext`).join('\n'), 'many.md'))).toThrow(/5000|5,000/)
  })
  it('uses content identities independently of filename and import time', () => {
    const a = parseDocument(input('Fictional note', 'first.txt'))
    const b = parseDocument({ ...input('Fictional note', 'renamed.txt'), importedAt: '2026-12-15T00:00:00Z' })
    expect(a.sources[0].id).toEqual(b.sources[0].id)
    expect(a.notes[0].id).toEqual(b.notes[0].id)
  })
})

describe('conversation imports', () => {
  it('keeps only the active ChatGPT branch in chronological order', () => {
    const result = parse([conversation()])
    expect(result.notes.map(note => note.body)).toEqual(['Plan the launch', 'Chosen answer'])
    expect(result.notes.map(note => note.role)).toEqual(['user', 'assistant'])
    expect(result.notes[1].locator).toContain('chosen')
  })
  it('falls back to the lexically first valid leaf with a warning', () => {
    const result = parse({ ...conversation(), current_node: 'missing' })
    expect(result.notes.map(note => note.body)).toEqual(['Plan the launch', 'Chosen answer'])
    expect(result.warnings.some(issue => issue.code === 'chatgpt-active-fallback')).toBe(true)
  })
  it('detects cycles and never imports a partial invalid branch', () => {
    const value = conversation()
    value.mapping.user.parent = 'chosen'
    const result = parse(value)
    expect(result.notes).toEqual([])
    expect(result.warnings.some(issue => issue.code === 'chatgpt-invalid-branch')).toBe(true)
  })
  it('ignores system/tool/reasoning and nontext content', () => {
    const result = parse({ current_node: 'end', mapping: {
      system: { parent: null, message: message('system', 'Hidden system instruction') },
      tool: { parent: 'system', message: message('tool', 'Tool output') },
      analysis: { parent: 'tool', message: { ...message('assistant', 'Private reasoning'), channel: 'analysis' } },
      end: { parent: 'analysis', message: { ...message('assistant', 'Visible'), content: { content_type: 'text', parts: ['Visible', { image: 'skip' }] } } },
    } })
    expect(result.notes.map(note => note.body)).toEqual(['Visible'])
  })
  it('reads Claude plain text or text blocks once with explicit roles', () => {
    const result = parse({ name: 'Fictional', chat_messages: [
      { uuid: 'u1', sender: 'human', text: 'Plain user text' },
      { uuid: 'a1', sender: 'assistant', text: 'Repeated fallback', content: [{ type: 'thinking', thinking: 'skip' }, { type: 'text', text: 'Visible block' }, { type: 'tool_result', text: 'skip' }] },
      { uuid: 't1', sender: 'tool', text: 'skip' },
    ] })
    expect(result.notes.map(note => note.body)).toEqual(['Plain user text', 'Visible block'])
    expect(result.notes.map(note => note.role)).toEqual(['user', 'assistant'])
    expect(result.notes[1].locator).toContain('a1')
  })
  it('does not leak unsupported Claude blocks through the plain text fallback', () => {
    expect(parse({ chat_messages: [{ sender: 'assistant', text: 'Hidden thought', content: [{ type: 'thinking', thinking: 'Hidden thought' }] }] }).notes).toEqual([])
  })
  it('rejects invalid JSON and unknown JSON schemas with readable typed errors', () => {
    expect(() => parseDocument(input('{broken'))).toThrow(/JSON/)
    expect(() => parse({ unexpected: true })).toThrow(/Unsupported/)
  })
  it('rejects files exceeding the original byte limit', () => {
    expect(() => parseDocument({ ...input('Hello', 'large.txt'), bytes: MAX_FILE_BYTES + 1 })).toThrow(/16 MiB/)
  })
})

describe('Codex JSONL imports', () => {
  const line = (type: string, payload: unknown) => JSON.stringify({ type, payload })
  it('prefers response records globally and never duplicates event families', () => {
    const result = parseDocument(input([
      line('event_msg', { type: 'user_message', message: 'duplicate' }),
      line('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Visible user' }] }),
      line('response_item', { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Visible answer' }] }),
      line('event_msg', { type: 'agent_message', message: 'duplicate answer' }),
      line('response_item', { type: 'reasoning', summary: [{ text: 'skip' }] }),
      line('response_item', { type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'skip' }] }),
      line('response_item', { type: 'function_call_output', output: 'skip' }),
    ].join('\n'), 'rollout.jsonl'))
    expect(result.notes.map(note => note.body)).toEqual(['Visible user', 'Visible answer'])
    expect(result.notes.map(note => note.role)).toEqual(['user', 'assistant'])
    expect(result.notes[0].locator).toBe('L2')
  })
  it('falls back to event text and reports malformed lines', () => {
    const result = parseDocument(input([line('session_meta', {}), '{bad', line('event_msg', { type: 'user_message', message: 'Hello' }), line('event_msg', { type: 'agent_message', message: 'Answer' })].join('\r\n'), 'rollout.jsonl'))
    expect(result.notes.map(note => note.body)).toEqual(['Hello', 'Answer'])
    expect(result.warnings[0]).toMatchObject({ code: 'invalid-jsonl-line', message: expect.stringContaining('L2') })
  })
  it('does not fall back to event records when non-narrative response records exist', () => {
    expect(parseDocument(input([line('response_item', { type: 'reasoning' }), line('event_msg', { type: 'agent_message', message: 'skip' })].join('\n'), 'rollout.jsonl')).notes).toEqual([])
  })
})

describe('portable JSON validation', () => {
  it('roundtrips note contents and remaps untrusted identifiers deterministically', () => {
    const value = portable()
    const result = parse(value)
    expect(result.sources[0].id).not.toBe('source-old')
    expect(result.notes[0]).toMatchObject({ body: 'Hello', role: 'assistant', sourceId: result.sources[0].id })
    expect(result.notes[0].id).not.toBe('note-old')
    expect(parse(value).notes[0].id).toBe(result.notes[0].id)
  })
  it.each(['format', 'category', 'role'] as const)('rejects unknown %s enums', key => {
    const value = portable()
    if (key === 'format') Object.assign(value.sources[0], { format: 'unknown' })
    else Object.assign(value.notes[0], { [key]: 'unknown' })
    expect(() => parse(value)).toThrow(/Invalid portable/)
  })
  it.each(['duplicate-source', 'duplicate-note', 'dangling-source', 'oversized-title', 'oversized-body', 'bad-bytes', 'bad-hash', 'bad-boolean', 'bad-version', 'too-many-notes'])('rejects %s', kind => {
    const value = portable()
    if (kind === 'duplicate-source') value.sources.push({ ...value.sources[0] })
    if (kind === 'duplicate-note') value.notes.push({ ...value.notes[0] })
    if (kind === 'dangling-source') value.notes[0].sourceId = 'missing'
    if (kind === 'oversized-title') value.notes[0].title = 'x'.repeat(241)
    if (kind === 'oversized-body') value.notes[0].body = 'x'.repeat(MAX_NOTE_CHARS + 1)
    if (kind === 'bad-bytes') value.sources[0].bytes = -1
    if (kind === 'bad-hash') value.sources[0].sha256 = 'invalid'
    if (kind === 'bad-boolean') Object.assign(value.notes[0], { selected: 'true' })
    if (kind === 'bad-version') Object.assign(value, { schemaVersion: 2 })
    if (kind === 'too-many-notes') value.notes = Array.from({ length: MAX_NOTES + 1 }, (_, i) => ({ ...value.notes[0], id: `n${i}` }))
    expect(() => parse(value)).toThrow(/Invalid portable/)
  })
  it.each(['__proto__', 'constructor', 'prototype'])('rejects prototype-pollution key %s at any depth', key => {
    const text = JSON.stringify(portable()).replace('"body":"Hello"', `"body":"Hello","extra":{"${key}":{}}`)
    expect(() => parseDocument(input(text))).toThrow(/Unsafe|prototype/)
  })
})

describe('import edge cases and bounded provenance', () => {
  it('does not leak ChatGPT analysis stored in metadata or tool-directed assistant messages', () => {
    const result = parse({ current_node: 'visible', mapping: {
      analysis: { parent: null, message: { ...message('assistant', 'Hidden metadata reasoning'), metadata: { channel: 'analysis' } } },
      tool: { parent: 'analysis', message: { ...message('assistant', 'Tool instruction'), recipient: 'python' } },
      visible: { parent: 'tool', message: message('assistant', 'Visible answer') },
    } })
    expect(result.notes.map(note => note.body)).toEqual(['Visible answer'])
  })
  it('rejects oversized message identifiers rather than creating unbounded locators', () => {
    expect(() => parse({ chat_messages: [{ uuid: 'x'.repeat(5000), sender: 'human', text: 'Hello' }] })).toThrow(/locator|identifier/i)
  })
  it('warns when display titles must be shortened while preserving the full body', () => {
    const text = '# ' + 'x'.repeat(241) + '\nFull body'
    const result = parseDocument(input(text, 'long-title.md'))
    expect(result.notes[0].title).toHaveLength(240)
    expect(result.notes[0].body).toBe(text)
    expect(result.warnings.some(issue => issue.code === 'title-shortened')).toBe(true)
  })
  it('rejects malformed conversation collection members instead of silently dropping them', () => {
    expect(() => parse([conversation(), { unexpected: true }])).toThrow(/Unsupported/)
  })
  it('skips a dangling active ChatGPT branch with a warning', () => {
    const value = conversation()
    value.mapping.chosen.parent = 'missing'
    const result = parse(value)
    expect(result.notes).toEqual([])
    expect(result.warnings.some(issue => issue.code === 'chatgpt-invalid-branch')).toBe(true)
  })
  it('picks the first valid leaf after rejecting an invalid fallback branch', () => {
    const result = parse({ current_node: null, mapping: {
      a: { parent: 'missing', message: message('assistant', 'Invalid') },
      z: { parent: null, message: message('user', 'Valid leaf') },
    } })
    expect(result.notes.map(note => note.body)).toEqual(['Valid leaf'])
  })
  it('rejects unsupported file extensions without interpreting them as plain text', () => {
    expect(() => parseDocument(input('Fictional', 'file.pdf'))).toThrow(/Unsupported file type/)
  })
  it('ignores Codex generated environment records while retaining visible user and assistant text', () => {
    const lines = [
      { type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>\nworking directory: fictional\n</environment_context>' }] } },
      { type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Help with the fictional project.' }] } },
      { type: 'response_item', payload: { type: 'message', role: 'assistant', channel: 'analysis', content: [{ type: 'output_text', text: 'Private reasoning' }] } },
      { type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Visible reply' }, { type: 'tool_result', text: 'Tool output' }] } },
    ].map(value => JSON.stringify(value)).join('\n')
    expect(parseDocument(input(lines, 'rollout.jsonl')).notes.map(note => note.body)).toEqual(['Help with the fictional project.', 'Visible reply'])
  })
  it.each(['empty-id', 'bad-date', 'bad-locator', 'bad-workspace-title', 'bad-task', 'bad-source-name', 'source-too-large'])('rejects portable %s', kind => {
    const value = portable()
    if (kind === 'empty-id') value.notes[0].id = ''
    if (kind === 'bad-date') value.updatedAt = 'yesterday'
    if (kind === 'bad-locator') value.notes[0].locator = 'x'.repeat(4097)
    if (kind === 'bad-workspace-title') value.title = 'x'.repeat(241)
    if (kind === 'bad-task') value.task = 'x'.repeat(MAX_NOTE_CHARS + 1)
    if (kind === 'bad-source-name') value.sources[0].name = 'x'.repeat(1025)
    if (kind === 'source-too-large') value.sources[0].bytes = MAX_FILE_BYTES + 1
    expect(() => parse(value)).toThrow(/Invalid portable/)
  })
  it('accepts exact note body and title boundaries without cutting content', () => {
    const value = portable()
    value.notes[0].body = 'x'.repeat(MAX_NOTE_CHARS)
    value.notes[0].title = 'x'.repeat(240)
    const result = parse(value)
    expect(result.notes[0].body.length).toBe(MAX_NOTE_CHARS)
    expect(result.notes[0].title.length).toBe(240)
  })
  it('bounds deeply nested JSON before schema handling', () => {
    expect(() => parseDocument(input('['.repeat(102) + '0' + ']'.repeat(102)))).toThrow(/complex/)
  })
})

describe('Markdown heading forms', () => {
  it('splits Setext headings while keeping underlines inside fenced code literal', () => {
    const text = 'Intro\n=====\nText\n```\nInside code\n---\n```\nNext\n----\nMore'
    const result = parseDocument(input(text, 'setext.md'))
    expect(result.notes.map(note => note.title)).toEqual(['Intro', 'Next'])
    expect(result.notes.map(note => note.locator)).toEqual(['L1-L7', 'L8-L10'])
    expect(result.notes[0].body).toContain('Inside code\n---')
  })
})

describe('portable workspace metadata', () => {
  it('preserves validated title and task for roundtrip restoration', () => {
    const value = portable()
    value.title = 'Fictional launch'
    value.task = 'Prepare a keyboard review.'
    expect(parse(value)).toMatchObject({ workspace: { title: 'Fictional launch', task: 'Prepare a keyboard review.' } })
  })
  it('does not suggest replacing workspace metadata for an ordinary import', () => {
    expect(parseDocument(input('Fictional note', 'note.txt'))).not.toHaveProperty('workspace')
  })
})

describe('portable edit provenance', () => {
  it('preserves the optional edited marker', () => {
    const value = portable()
    Object.assign(value.notes[0], { edited: true })
    expect(parse(value).notes[0]).toMatchObject({ edited: true })
  })
  it('rejects a nonboolean edited marker', () => {
    const value = portable()
    Object.assign(value.notes[0], { edited: 'yes' })
    expect(() => parse(value)).toThrow(/Invalid portable/)
  })
})

describe('legacy Claude plain text', () => {
  it('retains plain message text when the content-block array is empty', () => {
    const result = parse({ chat_messages: [{ uuid: 'legacy-message', sender: 'human', text: 'Visible legacy message', content: [] }] })
    expect(result.notes.map(note => note.body)).toEqual(['Visible legacy message'])
  })
})

describe('Codex malformed visible messages', () => {
  const jsonl = (records: unknown[]) => records.map(value => JSON.stringify(value)).join('\n')

  it.each(['user_message', 'agent_message'])('warns for malformed %s event text and retains a valid sibling', type => {
    const result = parseDocument(input(jsonl([
      { type: 'event_msg', payload: { type, message: 42 } },
      { type: 'event_msg', payload: { type: 'user_message', message: 'Valid fictional message' } },
    ]), 'rollout.jsonl'))
    expect(result.notes.map(note => note.body)).toEqual(['Valid fictional message'])
    expect(result.warnings).toEqual([{ file: 'rollout.jsonl', code: 'invalid-jsonl-line', message: expect.stringContaining('L1') }])
  })

  it.each([
    { type: 'message', content: [{ type: 'input_text', text: 'Missing role' }] },
    { type: 'message', role: 42, content: [{ type: 'input_text', text: 'Invalid role' }] },
    { type: 'message', role: 'user' },
    { type: 'message', role: 'assistant', content: 'Invalid content' },
    { type: 'message', role: 'user', content: [{ type: 'input_text', text: 42 }] },
    { type: 'message', role: 'assistant', content: [{ type: 'output_text' }] },
    { type: 'message', role: 'user', content: [null] },
  ])('warns for malformed response message %# and retains a valid sibling', payload => {
    const result = parseDocument(input(jsonl([
      { type: 'response_item', payload },
      { type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Valid fictional answer' }] } },
    ]), 'rollout.jsonl'))
    expect(result.notes.map(note => note.body)).toEqual(['Valid fictional answer'])
    expect(result.warnings).toEqual([{ file: 'rollout.jsonl', code: 'invalid-jsonl-line', message: expect.stringContaining('L1') }])
  })

  it('omits intentionally unsupported tool, reasoning and media content without malformed warnings', () => {
    const result = parseDocument(input(jsonl([
      { type: 'response_item', payload: { type: 'function_call_output', output: 42 } },
      { type: 'response_item', payload: { type: 'reasoning', summary: [] } },
      { type: 'response_item', payload: { type: 'message', role: 'tool', content: 'Ignored tool output' } },
      { type: 'response_item', payload: { type: 'message', role: 'assistant', channel: 'analysis', content: 'Ignored reasoning' } },
      { type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_image', image_url: 'fictional-image' }] } },
      { type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Visible fictional prompt' }] } },
    ]), 'rollout.jsonl'))
    expect(result.notes.map(note => note.body)).toEqual(['Visible fictional prompt'])
    expect(result.warnings).toEqual([])
  })
})

describe('calendar date validation', () => {
  it.each(['2026-02-30T00:00:00Z', '2025-02-29T00:00:00Z', '1900-02-29T00:00:00Z', '2026-04-31T00:00:00Z'])('rejects impossible portable calendar date %s', updatedAt => {
    expect(() => parse({ ...portable(), updatedAt })).toThrow(/Invalid portable/)
  })

  it.each(['2024-02-29T00:00:00Z', '2000-02-29T12:34:56.123Z', '2026-04-30T23:59:59+08:00', '2026-12-31T00:00:00Z'])('accepts valid calendar date %s', updatedAt => {
    expect(parse({ ...portable(), updatedAt }).notes[0].body).toBe('Hello')
  })

  it('rejects impossible calendar dates in original source metadata', () => {
    const value = portable()
    value.sources[0].importedAt = '2026-02-30T00:00:00Z'
    expect(() => parse(value)).toThrow(/Invalid portable/)
  })

  it('rejects impossible calendar dates at the parser input boundary', () => {
    expect(() => parseDocument({ ...input('Fictional', 'note.txt'), importedAt: '2026-02-30T00:00:00Z' })).toThrow(/timestamp/)
  })
})
