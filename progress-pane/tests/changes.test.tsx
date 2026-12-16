import { expect, test } from 'claude-code/testing'

import { parseChanges } from '../hooks/changes'
import { LINUX_OUT, mountPane, readLines, setup, start, until } from './helpers'

const PORCELAIN = '# branch.oid abc\n# branch.head main\n1 .M N... 100644 100644 100644 aaa bbb src/a.ts\n2 R. N... 100644 100644 100644 ccc ddd R100 b.ts\told.ts\n? new.txt\n'

test('parseChanges counts files, lines and unpushed commits', async () => {
  expect(parseChanges(PORCELAIN, '10\t2\ta.ts\n-\t-\timg.png\n', '5\n')).toEqual({ files: 3, added: 10, removed: 2, unpushed: 5 })
  expect(parseChanges('', '', '')).toEqual({ files: 0, added: 0, removed: 0, unpushed: 0 })
})

const isGit = (argv: readonly string[]) => argv[0] === 'git'
const gitWith = (answers: { status?: string | number; diff?: string | number; unpushed?: string | number }) => (argv: readonly string[]) => {
  if (!isGit(argv)) return LINUX_OUT
  const pick = (v: string | number | undefined) => (typeof v === 'number' ? { exitCode: v } : { exitCode: 0, stdout: v ?? '' })
  if (argv.includes('status')) return pick(answers.status)
  if (argv.includes('diff')) return pick(answers.diff)
  return pick(answers.unpushed)
}
const on_ = { options: { changes: true } }

test('changes box shows files, lines and unpushed commits', on_, async ($, on) => {
  const { runs } = setup(on, { branch: 'main', run: gitWith({ status: PORCELAIN, diff: '10\t2\ta.ts\n', unpushed: '1\n' }) })
  await start($)
  await until(() => runs.filter(isGit).length >= 3)
  const { titles, lines } = await mountPane($, 44, 40)
  expect(titles.includes('changes')).toBe(true)
  const all = lines.join('\n')
  expect(all.includes('3 files changed · +10 −2')).toBe(true)
  expect(all.includes('1 commit not pushed')).toBe(true)
  expect(titles.indexOf('changes') < titles.indexOf('session')).toBe(true)
})

test('not a repo hides the box', on_, async ($, on) => {
  const { runs } = setup(on, { run: gitWith({ status: 128 }) })
  await start($)
  await until(() => runs.some(isGit))
  const { titles } = await mountPane($, 44, 40)
  expect(titles.includes('changes')).toBe(false)
})

test('setting off never runs git', async ($, on) => {
  const { runs } = setup(on, { branch: 'main', run: gitWith({ status: PORCELAIN }) })
  await mountPane($, 44, 40)
  await $.tool.call({ tool: 'mcp__progress-pane__progress', title: 'X' } as never)
  await new Promise(r => setTimeout(r, 50))
  expect(runs.some(isGit)).toBe(false)
})

test('clean repo', on_, async ($, on) => {
  const { runs } = setup(on, { branch: 'main', run: gitWith({ status: '# branch.oid abc\n', diff: '', unpushed: '0\n' }) })
  await start($)
  await until(() => runs.filter(isGit).length >= 3)
  const { lines } = await mountPane($, 44, 40)
  const top = lines.find(l => l.includes('changes'))!
  expect(top.includes('clean')).toBe(true)
  expect(lines.join('\n').includes('nothing to commit or push')).toBe(true)
})

test('no commits yet', on_, async ($, on) => {
  const { runs } = setup(on, { branch: 'main', run: gitWith({ status: '? a.txt\n? b.txt\n', diff: 128, unpushed: 128 }) })
  await start($)
  await until(() => runs.filter(isGit).length >= 3)
  const { lines } = await mountPane($, 44, 40)
  const all = lines.join('\n')
  expect(all.includes('2 files changed · +0 −0')).toBe(true)
  expect(all.includes('nothing to push')).toBe(true)
})

test('refresh after a tool call', on_, async ($, on) => {
  const { runs } = setup(on, { branch: 'main', run: gitWith({ status: PORCELAIN, diff: '', unpushed: '0\n' }) })
  on('tool.call', { tool: 'Bash' }, () => ({ deny: 'not in tests' }))
  await start($)
  await until(() => runs.filter(isGit).length >= 3)
  const before = runs.filter(isGit).length
  await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
  await until(() => runs.filter(isGit).length > before)
  expect(runs.filter(isGit).length > before).toBe(true)
})

test('changes box redraws after a refresh', on_, async ($, on) => {
  let status = '# branch.oid abc\n'
  const { runs } = setup(on, { branch: 'main', run: (argv) => (argv.includes('status') ? { exitCode: 0, stdout: status } : gitWith({ diff: '', unpushed: '0\n' })(argv)) })
  on('tool.call', { tool: 'Bash' }, () => ({ deny: 'not in tests' }))
  const { ui } = await mountPane($, 44, 40)
  await until(() => runs.filter(isGit).length >= 3)
  status = '? new.txt\n'
  const before = runs.filter(isGit).length
  await $.tool.call({ tool: 'Bash', command: 'touch new.txt' } as never)
  await until(() => runs.filter(isGit).length >= before + 3)
  let shown = false
  for (let i = 0; i < 50 && !shown; i++) {
    shown = (await readLines(ui)).join('\n').includes('1 file changed')
    if (!shown) await new Promise(r => setTimeout(r, 10))
  }
  expect(shown).toBe(true)
})
