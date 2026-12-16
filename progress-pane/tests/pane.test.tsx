import { expect, test } from 'claude-code/testing'

import { mountOnly, mountPane, SESSIONS, setup } from './helpers'

const snapValue = {
  progress: {
    title: 'Sample project',
    status: 'running',
    phases: [
      { name: 'Phase 1 · Foundations', weight: 20, done: 1, total: 1 },
      { name: 'Phase 2 · Core features and review', weight: 25, done: 13.5, total: 14 },
      { name: 'Phase 3 · Web app', weight: 25, done: 0, total: 1 },
      { name: 'Phase 4 · Integrations', weight: 15, done: 0, total: 1 },
      { name: 'Phase 5 · Mobile, infra, docs', weight: 10, done: 0, total: 1 },
      { name: 'Ship · release and deploy', weight: 5, done: 0, total: 1 },
    ],
    tasks: {
      heading: 'Phase 2 tasks',
      items: Array.from({ length: 10 }, (_, i) => ({ id: String(i + 1), name: `Task number ${i + 1} with a long name`, status: i < 8 ? 'done' : i === 8 ? 'active' : 'todo' })),
    },
    now: 'Fixing review findings, with a fairly long description that must be cut',
    next: 'Re-review the fixes, then push',
    started: 'Dec 6',
    notes: ['Two items carried into the next phase'],
    log: [{ at: '14:30', text: 'Review started' }, { at: '14:52', text: 'Pushed tasks 8 and 9' }, { at: '15:00', text: 'Review findings sent for fixing' }],
    waiting: ['Is this question shown?'],
  },
  file: '/x.json',
  savedAt: 1000,
  checkedAt: 61000,
  system: [
    { label: 'CPU', used: 0.12, detail: '12%' },
    { label: 'RAM', used: 0.3, detail: '14.1G/47.0G' },
    { label: 'Swap', used: 0.05, detail: '0.6G/12.0G' },
    { label: 'Disk', used: 0.07, detail: '66.4G/1006.9G' },
  ],
  session: [
    { label: 'Context', used: 0.41, detail: '412k/1000k' },
    { label: '5h limit', used: 0.23, detail: '23%' },
  ],
  cost: '$12.34',
}

const planFiles = (p: object) => ({ [`${SESSIONS}/S.json`]: JSON.stringify(p) })

const SIZES = [[44, 60], [44, 30], [44, 16], [30, 24], [36, 22]] as const

for (const surface of ['terminal', 'desktop'] as const) {
  for (const [cols, rows] of SIZES) {
    test(`fits ${cols}x${rows} on ${surface}`, async ($, on) => {
      setup(on, { files: planFiles(snapValue.progress) })
      const { lines, ui } = await mountPane($, cols, rows, surface)
      expect(lines.length <= rows).toBe(true)
      for (const t of lines) expect([...t].length).toBe(cols)
      await ui.unmount()
    })
  }
}

for (const [cols, rows] of SIZES) {
  test(`desktop rows match terminal rows at ${cols}x${rows}`, async ($, on) => {
    setup(on, { files: planFiles(snapValue.progress) })
    const term = await mountPane($, cols, rows, 'terminal')
    await term.ui.unmount()
    const desk = await mountOnly($, cols, rows, 'desktop')
    expect(desk.rows).toEqual(term.rows)
    await desk.ui.unmount()
  })
}

// Printable ASCII and the box lines every monospaced face has.
const SAFE = /^[\x20-\x7e─│┌┐└┘·]$/
const count = (n: any, ok: (n: any) => boolean): number =>
  typeof n === 'string' ? 0 : (ok(n) ? 1 : 0) + (n?.children ?? []).reduce((k: number, c: any) => k + count(c, ok), 0)

test('risky glyphs sit in one-cell boxes on desktop, terminal rows untouched', async ($, on) => {
  setup(on, { files: planFiles(snapValue.progress) })
  const term = await mountPane($, 44, 60, 'terminal')
  const risky = [...term.rows.join('')].filter(ch => !SAFE.test(ch))
  expect(risky.length > 0).toBe(true)
  const isCell = (n: any) => n.type === 'Box' && n.props?.width === 1
  expect(count(await term.ui.drawn(), isCell)).toBe(0)
  await term.ui.unmount()
  const desk = await mountOnly($, 44, 60, 'desktop')
  const tree = await desk.ui.drawn()
  expect(tree.props.mono).toBe(true)
  expect(count(tree, isCell)).toBe(risky.length)
  await desk.ui.unmount()
})

const MAC_OUT = 'cpupct 7\n@@MemTotal: 16777216 kB\nMemAvailable: 4960000 kB\nSwapTotal: 2097152 kB\nSwapFree: 1048064 kB\n@@Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/disk3s1 488245288 200000000 280000000 42% /'

test('open questions says none when empty, and macOS meters parse', async ($, on) => {
  setup(on, { files: planFiles({ ...snapValue.progress, waiting: [] }), platform: 'macos', run: () => MAC_OUT })
  const { lines: texts, ui } = await mountPane($, 44, 60)
  const all = texts.join('\n')
  expect(all.includes('open questions')).toBe(true)
  expect(all.includes('Nothing waiting on you')).toBe(true)
  expect(all.includes('Waiting on you ')).toBe(false)
  expect(all.includes('CPU')).toBe(true)
  expect(all.includes('7%')).toBe(true)
  expect(all.includes('11.3G/16.0G')).toBe(true)
  const qi = texts.findIndex(t => t.includes('open questions'))
  const ai = texts.findIndex(t => t.includes('activity'))
  expect(qi > ai).toBe(true)
  await ui.unmount()
})

test('long title keeps the percentage', async ($, on) => {
  setup(on, { files: planFiles({ ...snapValue.progress, title: 'A'.repeat(200) }) })
  const { lines, ui } = await mountPane($, 30, 24)
  const row = lines.find(l => l.includes('AAAA'))!
  expect(/\d+% │$/.test(row)).toBe(true)
  expect([...row].length).toBe(30)
  await ui.unmount()
})

test('tasks line shows once, under the first active phase', async ($, on) => {
  const phases = [
    { name: 'One', done: 1, total: 2 },
    { name: 'Two', done: 1, total: 3 },
  ]
  const items = [
    { id: '1', name: 'Alpha', status: 'done' },
    { id: '2', name: 'Beta', status: 'active' },
  ]
  setup(on, { files: planFiles({ title: 'P', phases, tasks: { heading: 'h', items } }) })
  const { lines, ui } = await mountPane($, 44, 40)
  const at = lines.findIndex(l => l.includes(' tasks'))
  expect(lines.filter(l => l.includes(' tasks')).length).toBe(1)
  expect(lines[at - 1]!.includes('One')).toBe(true)
  await ui.unmount()
})

const extreme = {
  ...snapValue.progress,
  title: 'T'.repeat(200),
  waiting: Array.from({ length: 30 }, (_, i) => `Question ${i + 1} ${'q'.repeat(80)}`),
  tasks: { heading: 'h', items: Array.from({ length: 300 }, (_, i) => ({ id: String(i + 1), name: 'x'.repeat(60), status: i === 150 ? 'active' : 'todo' })) },
  notes: Array.from({ length: 20 }, () => 'n'.repeat(90)),
  log: Array.from({ length: 20 }, (_, i) => ({ at: '10:00', text: `${i} ${'l'.repeat(90)}` })),
}
for (const surface of ['terminal', 'desktop'] as const) {
  test(`extreme content fits 30x12 on ${surface}`, async ($, on) => {
    setup(on, { files: planFiles(extreme) })
    const { rows, lines, ui } = await mountPane($, 30, 12, surface)
    expect(rows.length <= 12).toBe(true)
    for (const t of lines) expect([...t].length).toBe(30)
    expect(lines.some(l => /\d+%/.test(l))).toBe(true)
    await ui.unmount()
  })
}

test('cost is marked an estimate', async ($, on) => {
  setup(on, {})
  const { lines, ui } = await mountPane($, 44, 40)
  expect(lines.some(l => l.includes('~$12.34'))).toBe(true)
  await ui.unmount()
})

test('a short pane keeps the first open questions', async ($, on) => {
  setup(on, { files: planFiles(extreme) })
  const { lines, ui } = await mountPane($, 30, 12)
  expect(lines.some(l => l.startsWith('│ 1. Question 1 '))).toBe(true)
  expect(lines.some(l => l.includes('30. Question 30'))).toBe(false)
  await ui.unmount()
})

test('a plan with tasks and no phases shows task progress', async ($, on) => {
  const items = [
    { id: '1', name: 'Repro', status: 'done' },
    { id: '2', name: 'Fix', status: 'active' },
    { id: '3', name: 'Test', status: 'todo' },
  ]
  setup(on, { files: planFiles({ title: 'Fix login bug', tasks: { heading: 'h', items } }) })
  const { lines, ui } = await mountPane($, 44, 30)
  expect(lines.find(l => l.includes('Fix login bug'))!.includes('33%')).toBe(true)
  expect(lines.some(l => l.includes('1/3 tasks') && l.includes('2 Fix'))).toBe(true)
  await ui.unmount()
})

test('a plan with only a title shows no percentage', async ($, on) => {
  setup(on, { files: planFiles({ title: 'Just a title' }) })
  const { lines, ui } = await mountPane($, 44, 30)
  expect(/\d+%/.test(lines.find(l => l.includes('Just a title'))!)).toBe(false)
  await ui.unmount()
})
