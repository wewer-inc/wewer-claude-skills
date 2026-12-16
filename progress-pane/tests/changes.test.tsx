import { expect, test } from 'claude-code/testing'

import { toChanges } from '../hooks/changes'
import { mountPane, readLines, setup, start, until } from './helpers'

// The changes box asks the engine (vcs.status, vcs.diff), which answers only
// for the trusted workspace's repository; the pane never runs git itself.

const status = (files: string[], unpublished: number) => () => ({
  changes: files.map(path => ({ path, state: path.startsWith('new') ? 'untracked' : 'modified' })),
  unpublished,
})
const diff = (lines: [number, number][]) => () => ({
  base: 'abc',
  files: lines.map(([added, removed], i) => ({ path: `f${i}`, renamedFrom: null, added, removed, isBinary: false, isUntracked: false })),
})

test('toChanges counts files, lines and unpushed commits', async () => {
  expect(toChanges(status(['a.ts', 'b.ts', 'new.txt'], 5)() as never, diff([[10, 2], [0, 0]])() as never)).toEqual({ files: 3, added: 10, removed: 2, unpushed: 5 })
  expect(toChanges({ unknown: 'x' } as never, { unknown: null } as never)).toBe(null)
  expect(toChanges(status(['a'], 0)() as never, { unknown: null } as never)).toEqual({ files: 1, added: 0, removed: 0, unpushed: 0 })
})

const on_ = { options: { changes: true } }

test('changes box shows files, lines and unpushed commits', on_, async ($, on) => {
  const { vcsCalls, runs } = setup(on, { branch: 'main', vcsStatus: status(['a.ts', 'b.ts', 'new.txt'], 1), vcsDiff: diff([[10, 2]]) })
  await start($)
  await until(() => vcsCalls.length >= 2)
  const { titles, lines } = await mountPane($, 44, 40)
  expect(titles.includes('changes')).toBe(true)
  const all = lines.join('\n')
  expect(all.includes('3 files changed · +10 −2')).toBe(true)
  expect(all.includes('1 commit not pushed')).toBe(true)
  expect(titles.indexOf('changes') < titles.indexOf('session')).toBe(true)
  expect(runs.some(a => a[0] === 'git')).toBe(false)
})

test('no repository, or an untrusted one, hides the box', on_, async ($, on) => {
  const { vcsCalls } = setup(on, { branch: 'main' })
  await start($)
  await until(() => vcsCalls.length >= 1)
  const { titles } = await mountPane($, 44, 40)
  expect(titles.includes('changes')).toBe(false)
})

test('setting off never asks for changes', async ($, on) => {
  const { vcsCalls } = setup(on, { branch: 'main', vcsStatus: status(['a'], 0) })
  await mountPane($, 44, 40)
  await $.tool.call({ tool: 'mcp__progress-pane__progress', title: 'X' } as never)
  await new Promise(r => setTimeout(r, 50))
  expect(vcsCalls).toEqual([])
})

test('clean repo', on_, async ($, on) => {
  const { vcsCalls } = setup(on, { branch: 'main', vcsStatus: status([], 0), vcsDiff: diff([]) })
  await start($)
  await until(() => vcsCalls.length >= 2)
  const { lines } = await mountPane($, 44, 40)
  expect(lines.find(l => l.includes('changes'))!.includes('clean')).toBe(true)
  expect(lines.join('\n').includes('nothing to commit or push')).toBe(true)
})

test('no commits yet: the diff is unknown and counts as +0 −0', on_, async ($, on) => {
  const { vcsCalls } = setup(on, { branch: 'main', vcsStatus: status(['new1.txt', 'new2.txt'], 0) })
  await start($)
  await until(() => vcsCalls.length >= 2)
  const { lines } = await mountPane($, 44, 40)
  const all = lines.join('\n')
  expect(all.includes('2 files changed · +0 −0')).toBe(true)
  expect(all.includes('nothing to push')).toBe(true)
})

test('refresh after a tool call, and the box redraws', on_, async ($, on) => {
  let files = ['a.ts']
  const { vcsCalls } = setup(on, { branch: 'main', vcsStatus: () => status(files, 0)(), vcsDiff: diff([]) })
  on('tool.call', { tool: 'Bash' }, () => ({ deny: 'not in tests' }))
  const { ui } = await mountPane($, 44, 40)
  await until(() => vcsCalls.length >= 2)
  files = ['a.ts', 'b.ts']
  const before = vcsCalls.length
  await $.tool.call({ tool: 'Bash', command: 'touch b.ts' } as never)
  await until(() => vcsCalls.length >= before + 2)
  let shown = false
  for (let i = 0; i < 50 && !shown; i++) {
    shown = (await readLines(ui)).join('\n').includes('2 files changed')
    if (!shown) await new Promise(r => setTimeout(r, 10))
  }
  expect(shown).toBe(true)
})
