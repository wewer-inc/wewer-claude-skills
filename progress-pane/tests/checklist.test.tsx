import { expect, test } from 'claude-code/testing'

import { APP_CHECKLIST, applyChecklist } from '../hooks/checklist'
import { setup, start } from './helpers'

// The desktop app's own task list, as its tool takes it. Sample data only.
const LIST = {
  intro: 'Searching GitHub for well-built repos.',
  scope: 'first_task',
  items: [
    { content: 'Search for candidates', status: 'in_progress' },
    { content: 'Check health', status: 'pending' },
    { content: 'Shortlist', status: 'pending' },
    { content: 'Write it up', status: 'pending' },
  ],
}
const statuses = (c: any) => c.items.map((i: any) => i.status)

// The kit keeps $.state beneath the test's hooks: the last checklist written.
function watch(on: any) {
  const w = { value: null as any }
  on('state.set', (_: unknown, e: any, next: any) => {
    if (e.plugin === 'progress-pane' && e.key === 'checklist') w.value = e.value
    return next(e)
  })
  return w
}

// The test's own hook is the bottom of the chain: it stands in for the app.
function app(on: any, answer: () => object = () => ({ result: 'List updated.' })) {
  const seen: any[] = []
  on('tool.call', { tool: APP_CHECKLIST }, (_: unknown, e: any) => {
    seen.push(e)
    return answer()
  })
  return seen
}

test('items replace the list', () => {
  const c = applyChecklist(null, LIST)!
  expect(c.intro).toBe(LIST.intro)
  expect(c.items.map(i => i.content)).toEqual(['Search for candidates', 'Check health', 'Shortlist', 'Write it up'])
  expect(statuses(c)).toEqual(['in_progress', 'pending', 'pending', 'pending'])
  const again = applyChecklist(c, { intro: 'New plan.', items: [{ content: 'Only step', status: 'in_progress' }] })!
  expect(again.intro).toBe('New plan.')
  expect(again.items.length).toBe(1)
})

test('advance completes the active step and starts the next', () => {
  const c = applyChecklist(applyChecklist(null, LIST), { advance: true })!
  expect(statuses(c)).toEqual(['completed', 'in_progress', 'pending', 'pending'])
})

test('advance after the last step leaves none in progress', () => {
  let c = applyChecklist(null, LIST)
  for (let i = 0; i < 4; i++) c = applyChecklist(c, { advance: true })
  expect(statuses(c)).toEqual(['completed', 'completed', 'completed', 'completed'])
})

test('done and start apply by position', () => {
  const c = applyChecklist(applyChecklist(null, LIST), { done: [2], start: 4 })!
  expect(statuses(c)).toEqual(['in_progress', 'completed', 'pending', 'in_progress'])
})

test('an unknown shape changes nothing', () => {
  const c = applyChecklist(null, LIST)
  expect(applyChecklist(c, {})).toEqual(c)
  expect(applyChecklist(c, { items: 'x' })).toEqual(c)
  expect(applyChecklist(c, { items: [{ content: 'A', status: 'maybe' }] })).toEqual(c)
  expect(applyChecklist(c, { items: [{ status: 'pending' }] })).toEqual(c)
  expect(applyChecklist(c, { done: ['two'] })).toEqual(c)
  expect(applyChecklist(null, { advance: true })).toBe(null)
  expect(applyChecklist(c, null)).toEqual(c)
})

test('the call passes through unchanged', async ($, on) => {
  setup(on, { id: 'S1', surface: 'desktop' })
  const list = watch(on)
  const seen = app(on)
  await start($, 'desktop')
  const r: any = await $.tool.call({ tool: APP_CHECKLIST, ...LIST } as never)
  expect(r.result).toBe('List updated.')
  expect(seen.length).toBe(1)
  expect(seen[0].intro).toBe(LIST.intro)
  expect(seen[0].scope).toBe('first_task')
  expect(seen[0].items).toEqual(LIST.items)
  expect(list.value.items.length).toBe(4)
  await $.tool.call({ tool: APP_CHECKLIST, advance: true } as never)
  expect(statuses(list.value)).toEqual(['completed', 'in_progress', 'pending', 'pending'])
})

test('a refused call changes nothing', async ($, on) => {
  setup(on, { id: 'S1', surface: 'desktop' })
  const list = watch(on)
  app(on, () => ({ deny: 'intro is required with items' }))
  await start($, 'desktop')
  const r: any = await $.tool.call({ tool: APP_CHECKLIST, items: LIST.items } as never)
  expect(r.deny).toBe('intro is required with items')
  expect(list.value).toBe(null)
})

test('open plan opens the pane on a checklist', { options: { open: 'plan' } }, async ($, on) => {
  const { opened } = setup(on, { id: 'S1', surface: 'desktop' })
  app(on)
  await start($, 'desktop')
  expect(opened.length).toBe(0)
  await $.tool.call({ tool: APP_CHECKLIST, ...LIST } as never)
  expect(opened.length).toBe(1)
  await $.tool.call({ tool: APP_CHECKLIST, advance: true } as never)
  expect(opened.length).toBe(1)
})

test('an empty list clears the checklist', () => {
  expect(applyChecklist(applyChecklist(null, LIST), { intro: '', items: [] })).toBe(null)
})

test('any change makes an earlier list current', () => {
  const c = { ...applyChecklist(null, LIST)!, earlier: true }
  expect(applyChecklist(c, { advance: true })!.earlier).toBe(undefined)
  expect(applyChecklist(c, { done: [1], start: 2 })!.earlier).toBe(undefined)
  expect(applyChecklist(c, LIST)!.earlier).toBe(undefined)
  expect(applyChecklist(c, { bogus: 1 })).toBe(c)
})

// The app keeps its list past a new message, as "Plan from before your last
// message": the pane keeps it too, marked, until the list changes.
test('a new prompt keeps the checklist, marked as from before it', async ($, on) => {
  setup(on, { id: 'S1', surface: 'desktop' })
  const list = watch(on)
  app(on)
  on('prompt.submit', (_: unknown, e: any) => (e.text === 'drop me' ? { drop: 'Not now.' } : { text: e.text }))
  await start($, 'desktop')
  await $.tool.call({ tool: APP_CHECKLIST, ...LIST } as never)
  await $.prompt.submit({ text: 'drop me' } as never)
  expect(list.value.earlier).toBe(undefined)
  await $.prompt.submit({ text: 'Next request' } as never)
  expect(list.value.items.length).toBe(4)
  expect(list.value.earlier).toBe(true)
  await $.tool.call({ tool: APP_CHECKLIST, advance: true } as never)
  expect(list.value.earlier).toBe(undefined)
  expect(statuses(list.value)).toEqual(['completed', 'in_progress', 'pending', 'pending'])
})
