import { expect, test } from 'claude-code/testing'

import { mountPane, SESSIONS, setup, start, textOf, until } from './helpers'

// AskUserQuestion's input, as Claude sends it. Sample data only.
const QUESTIONS = {
  questions: [
    { question: 'Which features matter most?', header: 'Features', multiSelect: true, options: [{ label: 'Voice', description: 'Talk to it' }, { label: 'Screen', description: 'It sees the screen' }] },
    { question: 'How soon do you need it?', header: 'Timing', multiSelect: false, options: [{ label: 'This week', description: 'Fast' }, { label: 'Next month', description: 'Later' }] },
  ],
}
const PLAN = { title: 'Sample project', status: 'running', waiting: ['Merge or open a PR?', 'Keep the old files?'] }
const files = (p: object) => ({ [`${SESSIONS}/S.json`]: JSON.stringify(p) })

// The test stands in for the question card: open until answered.
function card(on: any) {
  const c = { open: false, answer: () => {} }
  on('tool.call', { tool: 'AskUserQuestion' }, () => new Promise(res => {
    c.open = true
    c.answer = () => res({ result: 'User answered.' })
  }))
  return c
}

// The kit keeps $.state beneath the test's hooks: the last value written.
function watch(on: any, key: string) {
  const w = { value: undefined as any }
  on('state.set', (_: unknown, e: any, next: any) => {
    if (e.plugin === 'progress-pane' && e.key === key) w.value = e.value
    return next(e)
  })
  return w
}

// The kit runs one event at a time, so the pane can't be drawn while the card
// is open: the drawing tests seed what the hook writes instead.
function asking(on: any, questions: string[]) {
  on('state.get', (_: unknown, e: any, next: any) =>
    e.plugin === 'progress-pane' && e.key === 'asking' ? { value: { value: [{ id: 'toolu_1', questions }], version: 1 } } : next(e),
  )
}

async function desk($: any) {
  const { ui } = await mountPane($, 60, 60, 'desktop', 'dock')
  return { ui, all: textOf(await ui.drawn()) }
}

test('a question Claude asks is kept while the card is open', async ($, on) => {
  setup(on, { surface: 'desktop' })
  const w = watch(on, 'asking')
  const c = card(on)
  await start($, 'desktop')
  const call = $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'toolu_1', ...QUESTIONS } as never)
  await until(() => c.open)
  expect(w.value).toEqual([{ id: 'toolu_1', questions: ['Which features matter most?', 'How soon do you need it?'] }])
  c.answer()
  expect(await call).toEqual({ result: 'User answered.' } as never)
  expect(w.value).toEqual([])
})

test('a question the card refuses or fails on is let go', async ($, on) => {
  setup(on, { surface: 'desktop' })
  const w = watch(on, 'asking')
  on('tool.call', { tool: 'AskUserQuestion' }, () => ({ deny: 'Dismissed.' }))
  await start($, 'desktop')
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'toolu_2', ...QUESTIONS } as never)
  expect(w.value).toEqual([])
})

test('an open question shows with no plan', async ($, on) => {
  setup(on, { surface: 'desktop' })
  asking(on, ['Which features matter most?', 'How soon do you need it?'])
  await start($, 'desktop')
  const { all, ui } = await desk($)
  for (const t of ['Open questions', '2 open', 'Which features matter most?', 'How soon do you need it?']) expect([t, all.includes(t)]).toEqual([t, true])
  await ui.unmount()
})

test("open questions join the plan's own", async ($, on) => {
  setup(on, { files: files(PLAN), surface: 'desktop' })
  asking(on, ['Which features matter most?'])
  await start($, 'desktop')
  const { all, ui } = await desk($)
  expect(all.includes('3 open')).toBe(true)
  for (const t of ['Which features matter most?', ...PLAN.waiting]) expect([t, all.includes(t)]).toEqual([t, true])
  await ui.unmount()
})

test('no questions and no plan: no questions box', async ($, on) => {
  setup(on, { surface: 'desktop' })
  await start($, 'desktop')
  const { all, ui } = await desk($)
  expect(all.includes('Open questions')).toBe(false)
  await ui.unmount()
})
