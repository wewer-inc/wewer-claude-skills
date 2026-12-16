import { expect, test } from 'claude-code/testing'

import { mountPane, plan, PROGRESS, readLines, SESSIONS, setup, start } from './helpers'

const FILE = `${SESSIONS}/S1.json`
const DAY = 86_400_000

const call = ($: any, input: object, more: object = {}) => $.tool.call({ tool: PROGRESS, ...input, ...more })
// A test's own $.tool.call gets a refusal as { deny }, as a plugin's would.
const denyText = (r: any) => r.deny ?? (r.isError ? String(r.text ?? '') : null)

test('registers progress up front in an interactive session', async ($, on) => {
  const { tools } = setup(on, { id: 'S1' })
  await start($)
  const spec = tools.find(t => t.name === 'progress')
  expect(spec !== undefined).toBe(true)
  expect(spec.isDeferred).toBe(false)
  expect(spec.description.includes('This tool replaces any older instruction')).toBe(true)
})

test('no tools in a session with no surface', async ($, on) => {
  const { tools } = setup(on, { id: 'S1', surface: null })
  await start($, null, false)
  expect(tools.length).toBe(0)
})

test('tools register when a surface attaches later', async ($, on) => {
  const { tools } = setup(on, { id: 'S1', surface: null })
  await start($, null, false)
  await $.session.attach({ surface: 'desktop', clientId: 'c1' } as never)
  expect(tools.map(t => t.name).includes('progress')).toBe(true)
})

test('first call creates the session file', async ($, on) => {
  const { files } = setup(on, { id: 'S1' })
  await start($)
  const r = await call($, { title: 'Build', phases: [{ name: 'A', done: 0, total: 2 }] })
  expect(String(r.result).startsWith('Progress updated:')).toBe(true)
  const saved = JSON.parse(files.get(FILE)!.text)
  expect(saved.title).toBe('Build')
  expect(typeof saved.started).toBe('string')
})

test('empty call reads the plan back', async ($, on) => {
  setup(on, { id: 'S1', files: { [FILE]: plan('Stored', { now: 'n' }) } })
  await start($)
  const r = await call($, {})
  expect(JSON.parse(String(r.result))).toEqual({ title: 'Stored', status: 'running', now: 'n' })
})

test('empty call with no plan says so', async ($, on) => {
  setup(on, { id: 'S1' })
  await start($)
  expect((await call($, {})).result).toBe('No plan yet.')
})

test('subagent call is refused', async ($, on) => {
  const { files } = setup(on, { id: 'S1', files: { [FILE]: plan('Stored') } })
  await start($)
  const before = files.get(FILE)!.text
  const r = await call($, { log: 'x' }, { agentId: 'a1' })
  expect(denyText(r)).toBe('Only the main conversation updates the progress pane.')
  expect(files.get(FILE)!.text).toBe(before)
})

test('parallel calls both land', async ($, on) => {
  const { files } = setup(on, { id: 'S1', files: { [FILE]: plan('Stored') } })
  await start($)
  await Promise.all([call($, { log: 'a' }), call($, { log: 'b' })])
  const log = JSON.parse(files.get(FILE)!.text).log.map((l: any) => l.text)
  expect(log.includes('a') && log.includes('b')).toBe(true)
})

test('corrupt file refuses until reset', async ($, on) => {
  const { files } = setup(on, { id: 'S1', files: { [FILE]: '{"title":' } })
  await start($)
  expect(denyText(await call($, { log: 'x' }))).toBe('The plan file is unreadable. Call again with reset: true and the full plan.')
  const r = await call($, { reset: true, title: 'Fresh' })
  expect(String(r.result).startsWith('Progress updated:')).toBe(true)
  expect(JSON.parse(files.get(FILE)!.text).title).toBe('Fresh')
})

test('a bad update is refused with the reason', async ($, on) => {
  setup(on, { id: 'S1', files: { [FILE]: plan('Stored') } })
  await start($)
  expect(denyText(await call($, { status: 'done' }))).toBe('status must be running, completed or idle')
})

test('pane redraws at once', async ($, on) => {
  setup(on, { id: 'S1' })
  const { titles, ui } = await mountPane($, 44, 30)
  expect(titles).toEqual(['session', 'system'])
  await call($, { title: 'Fresh plan' })
  expect((await readLines(ui)).join('\n').includes('Fresh plan')).toBe(true)
  await ui.unmount()
})

test('no permission check', async ($, on) => {
  setup(on, { id: 'S1' })
  let checked = 0
  on('tool.check', () => {
    checked++
    return { decision: 'allow' }
  })
  await start($)
  await call($, { title: 'X' })
  expect(checked).toBe(0)
})

test('prune deletes only files older than 30 days', async ($, on) => {
  const now = Date.now()
  const { removed } = setup(on, {
    id: 'S1',
    files: {
      [`${SESSIONS}/old.json`]: { text: plan('Old'), mtimeMs: now - 31 * DAY },
      [`${SESSIONS}/new.json`]: { text: plan('New'), mtimeMs: now - DAY },
    },
  })
  await start($)
  expect(removed).toEqual([`${SESSIONS}/old.json`])
})
