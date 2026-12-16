import { expect, test } from 'claude-code/testing'

import { HOME, mountPane, plan, SESSIONS, setup } from './helpers'

test('session sees only its own plan', async ($, on) => {
  setup(on, { id: 'B', files: { [`${SESSIONS}/A.json`]: plan('Plan A'), [`${SESSIONS}/B.json`]: plan('Plan B') } })
  const { lines } = await mountPane($, 44, 30)
  const all = lines.join('\n')
  expect(all.includes('Plan B')).toBe(true)
  expect(all.includes('Plan A')).toBe(false)
})

test('v1 project file is ignored', async ($, on) => {
  setup(on, { id: 'C', files: { [`${HOME}/.claude/progress/-mnt-d-proj.json`]: plan('Old plan') } })
  const { titles } = await mountPane($, 44, 30)
  expect(titles).toEqual(['session', 'system'])
})

test('no plan: no plan, activity or open questions box', async ($, on) => {
  setup(on, { id: 'N' })
  const { titles } = await mountPane($, 44, 30)
  expect(titles).toEqual(['session', 'system'])
})

test('config root comes from CLAUDE_CONFIG_DIR', async ($, on) => {
  setup(on, { id: 'D', env: { HOME, CLAUDE_CONFIG_DIR: '/cfg' }, files: { '/cfg/progress/sessions/D.json': plan('Plan D') } })
  const { lines } = await mountPane($, 44, 30)
  expect(lines.join('\n').includes('Plan D')).toBe(true)
})

test('config root falls back to USERPROFILE when HOME is unset', async ($, on) => {
  // The engine under test runs on Linux and resolves a C:\ path as relative,
  // so a POSIX value stands in for the Windows profile folder.
  setup(on, { id: 'E', env: { USERPROFILE: '/users/u' }, files: { '/users/u/.claude/progress/sessions/E.json': plan('Plan E') } })
  const { lines } = await mountPane($, 44, 30)
  expect(lines.join('\n').includes('Plan E')).toBe(true)
})

test('corrupt plan file draws no plan boxes', async ($, on) => {
  setup(on, { id: 'B', files: { [`${SESSIONS}/B.json`]: '{"title":' } })
  const { titles } = await mountPane($, 44, 30)
  expect(titles).toEqual(['session', 'system'])
})

test('path line leads with the folder and branch', async ($, on) => {
  setup(on, { id: 'P', branch: 'main', files: { [`${SESSIONS}/P.json`]: plan('Plan P') } })
  for (const [cols, rows] of [[44, 30], [30, 8], [28, 6]] as const) {
    const { rows: drawn, ui } = await mountPane($, cols, rows)
    expect(drawn[0]).toBe('~/work/app · main')
    expect(drawn.length <= rows).toBe(true)
    for (const r of drawn) expect([...r].length <= cols).toBe(true)
    await ui.unmount()
  }
})

test('path line outside a repo has no branch', async ($, on) => {
  setup(on, { cwd: '/srv/app' })
  const { rows } = await mountPane($, 44, 30)
  expect(rows[0]).toBe('/srv/app')
})

test('a 28x6 pane with a question still fits, plan title kept', async ($, on) => {
  setup(on, { id: 'Q', branch: 'main', files: { [`${SESSIONS}/Q.json`]: plan('Plan Q', { waiting: ['Ship it?'], now: 'Waiting' }) } })
  const { rows } = await mountPane($, 28, 6)
  expect(rows.length <= 6).toBe(true)
  for (const r of rows) expect([...r].length <= 28).toBe(true)
  expect(rows.join('\n').includes('Plan Q')).toBe(true)
})

test('a plan of the wrong shape draws no plan boxes, meters still drawn', async ($, on) => {
  setup(on, { id: 'W', files: { [`${SESSIONS}/W.json`]: '{"title":"x","phases":"oops"}' } })
  const { titles } = await mountPane($, 44, 30)
  expect(titles).toEqual(['session', 'system'])
})

test('a hand-edited status outside the list draws the meters, no plan', async ($, on) => {
  setup(on, { id: 'W', files: { [`${SESSIONS}/W.json`]: '{"title":"Hand edit","status":"done"}' } })
  const { titles } = await mountPane($, 44, 30)
  expect(titles).toEqual(['session', 'system'])
})

test('line breaks in a hand-edited plan never break the frame', async ($, on) => {
  const p = plan('Edited', { now: 'one\ntwo', waiting: ['Which?\n1. A\n2. B'], notes: ['x\ty'] })
  setup(on, { id: 'W', files: { [`${SESSIONS}/W.json`]: p } })
  const { rows } = await mountPane($, 44, 30)
  for (const r of rows) expect(/[\x00-\x1f\x7f]/.test(r)).toBe(false)
  expect(rows.length <= 30).toBe(true)
})
