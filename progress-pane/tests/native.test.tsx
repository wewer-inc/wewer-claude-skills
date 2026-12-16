import { expect, test } from 'claude-code/testing'

import { APP_CHECKLIST, APP_CHECKLIST_MATCH } from '../hooks/checklist'
import { BG, C } from '../hooks/draw'
import { mountPane, SESSIONS, setup, start, textOf, until } from './helpers'

// The desktop app draws the pane with its own parts. Sample data only.
const PLAN = {
  title: 'Sample project',
  status: 'running',
  phases: [
    { name: 'Foundations', weight: 20, done: 1, total: 1 },
    { name: 'Core features', weight: 30, done: 13.5, total: 14, note: 'Two items carried' },
    { name: 'Web app', weight: 30, done: 0, total: 1 },
    { name: 'Ship', weight: 20, done: 0, total: 1 },
  ],
  tasks: { heading: 'Core tasks', items: [{ id: '8', name: 'Review fixes', status: 'active' }, { id: '7', name: 'Search', status: 'done' }] },
  now: 'Fixing review findings',
  next: 'Re-review, then push',
  started: 'Dec 6',
  log: [{ at: '14:52', text: 'Pushed task 7' }],
  waiting: ['Merge or open a PR?', 'Keep the old files?'],
}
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
const files = (p: object) => ({ [`${SESSIONS}/S.json`]: JSON.stringify(p) })

const walk = (n: any, out: any[] = []): any[] => {
  if (n && typeof n === 'object') {
    out.push(n)
    for (const c of n.children ?? []) walk(c, out)
  }
  return out
}
const strings = (n: any, out: string[] = []): string[] => {
  if (typeof n === 'string') out.push(n)
  else for (const c of n?.children ?? []) strings(c, out)
  return out
}
const nodes = (tree: any, type: string) => walk(tree).filter(n => n.type === type)
// The plan's progress bar, as the kit draws a Progress: its fill is a Box in
// the plan's orange, as wide as the share done.
const planBars = (tree: any) => walk(tree).filter(n => n.type === 'Box' && n.props?.backgroundColor === C.warn && String(n.props?.width).endsWith('%'))

async function desk($: any, placement = 'dock') {
  const { ui } = await mountPane($, 60, 60, 'desktop', placement)
  const tree = await ui.drawn()
  return { ui, tree, all: textOf(tree) }
}

// The test stands in for the app answering its own task list tool.
async function checklist($: any, on: any, more: object[] = []) {
  on('tool.call', { tool: APP_CHECKLIST }, () => ({ result: 'List updated.' }))
  await start($, 'desktop')
  await $.tool.call({ tool: APP_CHECKLIST, ...LIST } as never)
  for (const m of more) await $.tool.call({ tool: APP_CHECKLIST, ...m } as never)
}

test('no terminal art on desktop', async ($, on) => {
  setup(on, { files: files(PLAN), surface: 'desktop' })
  const { tree, ui } = await desk($)
  expect(walk(tree).some(n => n.props?.mono)).toBe(false)
  expect(strings(tree).some(s => /[╭╮╰╯│■]/.test(s))).toBe(false)
  expect(tree.props.backgroundColor).toBe(undefined)
  await ui.unmount()
})

test('the plan shows a native progress bar', async ($, on) => {
  setup(on, { files: files(PLAN), surface: 'desktop' })
  const { tree, all, ui } = await desk($)
  const bars = planBars(tree)
  expect(bars.length).toBe(1)
  // (20 + 30 × 13.5/14) / 100
  expect(Math.abs(parseFloat(bars[0].props.width) - 48.93) < 0.6).toBe(true)
  expect(all.includes('Sample project')).toBe(true)
  expect(all.includes('1 of 4 phases · 49%')).toBe(true)
  // The title shows once: as the bar's label.
  expect(all.split('Sample project').length).toBe(2)
  await ui.unmount()
})

test('a plan with tasks only counts its tasks', async ($, on) => {
  const items = Array.from({ length: 7 }, (_, i) => ({ id: String(i + 1), name: `Step ${i + 1}`, status: i < 3 ? 'done' : i === 3 ? 'active' : 'todo' }))
  setup(on, { files: files({ title: 'Tasks only', status: 'running', tasks: { heading: 'h', items } }), surface: 'desktop' })
  const { tree, all, ui } = await desk($)
  expect(planBars(tree).length).toBe(1)
  expect(all.includes('3 of 7 tasks · 43%')).toBe(true)
  await ui.unmount()
})

test('a title-only plan has no progress bar', async ($, on) => {
  setup(on, { files: files({ title: 'Just a title', status: 'running' }), surface: 'desktop' })
  const { tree, all, ui } = await desk($)
  expect(all.includes('Just a title')).toBe(true)
  expect(planBars(tree).length).toBe(0)
  await ui.unmount()
})

test('phases, now and next show', async ($, on) => {
  setup(on, { files: files(PLAN), surface: 'desktop' })
  const { all, ui } = await desk($)
  for (const t of ['Plan', 'Waiting on you', 'Foundations', 'Core features', 'Web app', 'Ship', '96%', 'Two items carried', '1/2 tasks', 'Review fixes', 'Now', 'Fixing review findings', 'Next', 'Re-review, then push', 'since Dec 6', 'Activity', 'Pushed task 7']) {
    expect([t, all.includes(t)]).toEqual([t, true])
  }
  await ui.unmount()
})

test('the checklist shows under the plan', async ($, on) => {
  setup(on, { files: files(PLAN), surface: 'desktop' })
  await checklist($, on, [{ advance: true }])
  const { all, ui } = await desk($)
  for (const t of ['Checklist', '1 of 4', LIST.intro, '✓', 'Search for candidates', '●', 'Check health', '○', 'Write it up']) {
    expect([t, all.includes(t)]).toEqual([t, true])
  }
  expect(all.indexOf('Sample project') < all.indexOf('Checklist')).toBe(true)
  expect(all.indexOf('Checklist') < all.indexOf('Open questions')).toBe(true)
  await ui.unmount()
})

test('a checklist from before the last message says so', async ($, on) => {
  setup(on, { surface: 'desktop' })
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  await checklist($, on)
  let { all, ui } = await desk($)
  expect(all.includes('From before your last message')).toBe(false)
  await ui.unmount()
  await $.prompt.submit({ text: 'Ask me a question' } as never)
  ;({ all, ui } = await desk($))
  expect(all.includes('From before your last message')).toBe(true)
  expect(all.includes('Search for candidates')).toBe(true)
  await ui.unmount()
})

test('a checklist shows with no plan', async ($, on) => {
  setup(on, { surface: 'desktop' })
  await checklist($, on)
  const { tree, all, ui } = await desk($)
  expect(all.includes('Checklist')).toBe(true)
  expect(all.includes('0 of 4')).toBe(true)
  expect(all.includes('Plan')).toBe(false)
  expect(planBars(tree).length).toBe(0)
  await ui.unmount()
})

// The share of a meter's track its filled cells take, in percent.
function filled(tree: any, label: string): number {
  const row = walk(tree).find(n => n.type === 'Box' && n.props?.flexDirection === 'row' && textOf(n).startsWith(label))
  const track = walk(row).find(n => n.type === 'Box' && n.props?.flexGrow === 1 && n.props?.backgroundColor)
  const parts: any[] = track?.children ?? []
  const grow = (cs: any[]) => cs.reduce((k: number, c: any) => k + (c.props?.flexGrow ?? 0), 0)
  return (grow(parts.filter(c => c.props?.backgroundColor)) / grow(parts)) * 100
}

test('meters draw as bars with their values', async ($, on) => {
  setup(on, { surface: 'desktop' })
  const { tree, all, ui } = await desk($)
  for (const t of ['Session', '~$12.34', 'Context', '412k/1000k', '5h limit', '23%', 'System', 'CPU', 'RAM', 'Swap', 'Disk']) {
    expect([t, all.includes(t)]).toEqual([t, true])
  }
  expect(Math.abs(filled(tree, 'Context') - 41) < 0.01).toBe(true)
  expect(Math.abs(filled(tree, '5h limit') - 23) < 0.01).toBe(true)
  await ui.unmount()
})

test("body text follows the theme, never the terminal's greys", async ($, on) => {
  setup(on, { files: files(PLAN), surface: 'desktop' })
  await checklist($, on)
  const { tree, ui } = await desk($)
  const greys: string[] = [C.text, C.label, C.dim, C.border, C.good, C.empty]
  const colors = nodes(tree, 'Text').map(n => n.props?.color).filter(Boolean)
  expect(colors.filter((c: string) => greys.includes(c))).toEqual([])
  expect(colors.includes('text')).toBe(true)
  expect(colors.includes('inactive')).toBe(true)
  await ui.unmount()
})

const vcsStatus = () => ({ changes: [{ path: 'a.ts', state: 'modified' }, { path: 'b.ts', state: 'modified' }], unpublished: 1 })
const vcsDiff = () => ({ base: 'abc', files: [{ path: 'a.ts', renamedFrom: null, added: 10, removed: 2, isBinary: false, isUntracked: false }] })

test('questions and changes show', { options: { changes: true } }, async ($, on) => {
  const { vcsCalls } = setup(on, { files: files(PLAN), surface: 'desktop', branch: 'main', vcsStatus, vcsDiff })
  await start($, 'desktop')
  await until(() => vcsCalls.length >= 2)
  const { all, ui } = await desk($)
  for (const t of ['Open questions', '2 open', '1.', 'Merge or open a PR?', '2.', 'Keep the old files?', 'Changes', '2 files changed', '+10', '−2', '1 commit not pushed']) {
    expect([t, all.includes(t)]).toEqual([t, true])
  }
  await ui.unmount()
})

test('the widget shows the plan and its progress', async ($, on) => {
  setup(on, { files: files(PLAN), surface: 'desktop' })
  const { tree, all, ui } = await desk($, 'widget')
  expect(all.includes('Sample project')).toBe(true)
  expect(planBars(tree).length).toBe(1)
  for (const t of ['System', 'Open questions', 'Foundations']) expect([t, all.includes(t)]).toEqual([t, false])
  await ui.unmount()
})

test('the widget with no plan shows CPU, RAM and context', async ($, on) => {
  setup(on, { surface: 'desktop' })
  const { all, ui } = await desk($, 'widget')
  for (const t of ['CPU', 'RAM', 'Context']) expect([t, all.includes(t)]).toEqual([t, true])
  for (const t of ['Swap', 'Disk', 'Session']) expect([t, all.includes(t)]).toEqual([t, false])
  await ui.unmount()
})

test('extreme content on desktop', async ($, on) => {
  const extreme = {
    ...PLAN,
    title: 'T'.repeat(300),
    now: 'line one\nline two\tand a bell\u0007',
    waiting: Array.from({ length: 50 }, (_, i) => `Question ${i + 1}\r\n${'q'.repeat(80)}`),
    notes: ['a\u001b[31mred'],
  }
  setup(on, { files: files(extreme), surface: 'desktop' })
  const { tree, all, ui } = await desk($)
  expect(all.includes('Question 50')).toBe(true)
  expect(strings(tree).some(s => /[\x00-\x1f\x7f]/.test(s))).toBe(false)
  await ui.unmount()
})

test('a blank title or stray control codes never blank the pane', async ($, on) => {
  const C1 = '\u0085'
  setup(on, { files: files({ ...PLAN, title: ' ', phases: [{ name: `Core${C1}features`, done: 1, total: 2 }], waiting: [`Ready${C1}?`] }), surface: 'desktop' })
  on('tool.call', { tool: APP_CHECKLIST_MATCH }, () => ({ result: 'List updated.' }))
  await start($, 'desktop')
  await $.tool.call({ tool: APP_CHECKLIST, intro: `Go${C1}`, items: [{ content: `Step${C1}one`, status: 'in_progress' }] } as never)
  const { tree, all, ui } = await desk($)
  for (const t of ['Core features', 'Ready ?', 'Step one', 'System']) expect([t, all.includes(t)]).toEqual([t, true])
  expect(strings(tree).some(s => /[\x80-\x9f]/.test(s))).toBe(false)
  await ui.unmount()
})

// The background is drawn, not set when the pane opens: a desktop client can
// join a terminal session later, and must get the app's own background.
for (const surfaces of [['desktop'], ['terminal'], ['terminal', 'desktop']]) {
  test(`the pane opens with no background of its own (${surfaces.join(' + ')})`, async ($, on) => {
    const { opened } = setup(on, { surface: surfaces[0] as never, surfaces })
    await start($, surfaces[0] as never)
    expect(opened.length).toBe(1)
    expect(opened[0].backgroundColor).toBe(undefined)
  })
}

test('the terminal pane paints its black over the whole body', async ($, on) => {
  setup(on, { surface: 'terminal' })
  const { ui } = await mountPane($, 44, 30)
  const root = await ui.drawn()
  expect(root.props.backgroundColor).toBe(BG)
  expect(root.props.minHeight).toBe(30)
  await ui.unmount()
})
