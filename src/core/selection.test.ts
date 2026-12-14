import { describe, expect, it } from 'vitest'
import { estimateTokens } from './estimate'
import { rankNotes } from './rank'
import { makeWorkspace } from './test-helpers'

describe('character estimate', () => {
  it.each([['', 0], ['abcd', 1], ['abcde', 2], ['机器人', 3], ['abcd机器', 3], ['😀', 1], ['e\u0301', 2]])('estimates %j as %i', (text, count) => {
    expect(estimateTokens(text)).toBe(count)
  })
})
describe('task ranking', () => {
  it('prefers lexical task relevance and weights note titles', () => {
    const notes = makeWorkspace([{ body: 'unrelated' }, { body: 'ROBOT navigation' }, { title: 'robot', body: 'other' }]).notes
    expect(rankNotes(notes, 'robot').map(n => n.id)).toEqual(['note-2', 'note-1', 'note-0'])
  })
  it('preserves input order for ties and empty queries', () => {
    const notes = makeWorkspace([{ body: 'robot' }, { body: 'robot' }, { body: 'robot' }]).notes
    expect(rankNotes(notes, 'robot').map(n => n.id)).toEqual(['note-0', 'note-1', 'note-2'])
    expect(rankNotes(notes, '  ').map(n => n.id)).toEqual(['note-0', 'note-1', 'note-2'])
  })
  it('puts pins first without mutating notes', () => {
    const notes = makeWorkspace([{ body: 'robot' }, { pinned: true, body: 'other' }]).notes
    expect(rankNotes(notes, 'robot').map(n => n.id)).toEqual(['note-1', 'note-0'])
    expect(notes.map(n => n.id)).toEqual(['note-0', 'note-1'])
  })
  it('matches Chinese lexical context and handles long repeated task queries', () => {
    const notes = makeWorkspace([{ body: '其他记录' }, { body: '机器人导航路径' }]).notes
    expect(rankNotes(notes, '机器人导航 '.repeat(10_000)).map(n => n.id)).toEqual(['note-1', 'note-0'])
  })
})
