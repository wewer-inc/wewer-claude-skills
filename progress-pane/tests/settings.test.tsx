import { expect, test } from 'claude-code/testing'

import { readSettings } from '../hooks/settings'
import { mountPane, plan, PROGRESS, SESSIONS, SETTINGS, setup, start } from './helpers'

test('readSettings falls back to the defaults', async () => {
  expect(readSettings({})).toEqual({ changes: false, system: true, open: 'always' })
  expect(readSettings({ open: 'x' }).open).toBe('always')
  expect(readSettings({ changes: true, system: false, open: 'plan' })).toEqual({ changes: true, system: false, open: 'plan' })
})

test('system off hides the system box', { options: { system: false } }, async ($, on) => {
  setup(on)
  const { titles, lines } = await mountPane($, 44, 30)
  expect(titles.includes('system')).toBe(false)
  expect(titles.includes('session')).toBe(true)
  expect(lines.join('\n').includes('CPU')).toBe(false)
})

test('system off: the compact load line shows context only', { options: { system: false } }, async ($, on) => {
  // A short pane with activity to give way: the meter boxes become the load line.
  const log = ['one', 'two', 'three', 'four', 'five'].map(text => ({ at: '09:00', text }))
  setup(on, { files: { [`${SESSIONS}/S.json`]: plan('Small plan', { now: 'Working', log }) } })
  const { titles, lines } = await mountPane($, 30, 12)
  expect(titles.includes('load')).toBe(true)
  const all = lines.join('\n')
  expect(all.includes('CTX')).toBe(true)
  expect(all.includes('CPU')).toBe(false)
})

test('open always opens at start', async ($, on) => {
  const { opened } = setup(on)
  await start($)
  expect(opened.length).toBe(1)
})

test('open manual waits for /progress', { options: { open: 'manual' } }, async ($, on) => {
  const { opened } = setup(on)
  await start($)
  expect(opened.length).toBe(0)
  await $.command.run({ command: 'progress' } as never)
  expect(opened.length).toBe(1)
})

test('open plan opens once, when the plan is first written', { options: { open: 'plan' } }, async ($, on) => {
  const { opened } = setup(on, { id: 'S1' })
  await start($)
  expect(opened.length).toBe(0)
  await $.tool.call({ tool: PROGRESS, title: 'Build' } as never)
  expect(opened.length).toBe(1)
  await $.tool.call({ tool: PROGRESS, log: 'more' } as never)
  expect(opened.length).toBe(1)
})

test('pane_settings is deferred and writes the setting', async ($, on) => {
  const { tools, configSets } = setup(on)
  await start($)
  const spec = tools.find(t => t.name === 'pane_settings')
  expect(spec.isDeferred).toBe(true)
  const r: any = await $.tool.call({ tool: SETTINGS, changes: true, open: 'plan' } as never)
  expect(configSets).toEqual([
    { key: 'progress-pane.changes', value: true },
    { key: 'progress-pane.open', value: 'plan' },
  ])
  expect(r.result).toBe('Saved: changes on, open plan. The pane reloads with the new settings.')
})

test('pane_settings needs a setting, and a valid one', async ($, on) => {
  const { configSets } = setup(on)
  await start($)
  const empty: any = await $.tool.call({ tool: SETTINGS } as never)
  expect(empty.deny).toBe('Name at least one setting: changes, system or open.')
  const bad: any = await $.tool.call({ tool: SETTINGS, open: 'often' } as never)
  expect(bad.deny).toBe('open must be always, plan or manual')
  expect(configSets).toEqual([])
})
