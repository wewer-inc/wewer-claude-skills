import { expect, test } from 'claude-code/testing'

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

for (const [cols, rows] of [[44, 60], [44, 30], [44, 16], [30, 24], [36, 22]] as const) {
  test(`fits ${cols}x${rows}`, async ($, on) => {
    on('command.register', () => ({ value: { command: 'progress' } }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('clock.every', () => ({ value: undefined }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('session.root', () => ({ value: '/mnt/d/proj' }))
    on('session.cwd', () => ({ value: '/mnt/d/proj/sub' }))
    on('fs.stat', () => ({ value: { mtimeMs: Date.now() - 120000, size: 1, kind: 'file', isLink: false } }))
    on('fs.read', () => ({ value: JSON.stringify(snapValue.progress) }))
    on('process.run', () => ({ value: { exitCode: 0, stdout: 'cpu  100 0 100 800 0 0 0 0\n@@MemTotal: 49331692 kB\nMemAvailable: 34144108 kB\nSwapTotal: 12582912 kB\nSwapFree: 12000000 kB\n@@Filesystem 1024-blocks Used Available Capacity Mounted\n/dev/sdc 1055762868 69671080 932388316 7% /', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
    on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 412000, window: 1000000, percent: 41 }, rateLimits: [{ kind: 'five_hour', percentUsed: 23 }], cost: { usd: 12.34 } } }))
    await $.session.start({ cwd: '/mnt/d/proj', surface: 'terminal', isInteractive: true })
    await $.command.run({ command: 'progress' } as never)
    const ui = await $.ui.mount({
      plugin: 'progress-pane',
      component: 'Pane',
      requestId: 'progress-pane',
      surface: 'terminal',
      props: { title: 'Progress', isFocused: false, bodyColumns: cols, placement: 'dock', scroll: { offset: 0, bodyRows: rows }, view: {} },
    } as never)
    const lines = await ui.findAll({ type: 'Text', text: /^[╭│╰].*[╮│╯]$/ })
    const texts = lines.map(l => l.text ?? '')
    expect(texts.length <= rows).toBe(true)
    for (const t of texts) expect([...t].length).toBe(cols)
    await ui.unmount()
  })
}

const MAC_OUT = 'cpupct 7\n@@MemTotal: 16777216 kB\nMemAvailable: 4960000 kB\nSwapTotal: 2097152 kB\nSwapFree: 1048064 kB\n@@Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/disk3s1 488245288 200000000 280000000 42% /'

test('open questions stays shown when empty, and macOS meters parse', async ($, on) => {
  on('command.register', () => ({ value: { command: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('clock.every', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.root', () => ({ value: '/Users/x/proj' }))
  on('session.cwd', () => ({ value: '/Users/x/proj' }))
  on('fs.stat', () => ({ value: { mtimeMs: Date.now(), size: 1, kind: 'file', isLink: false } }))
  on('fs.read', () => ({ value: JSON.stringify({ ...snapValue.progress, waiting: [] }) }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: MAC_OUT, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1000, window: 200000, percent: 1 }, rateLimits: [], cost: { usd: 0.5 } } }))
  await $.session.start({ cwd: '/Users/x/proj', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'progress' } as never)
  const ui = await $.ui.mount({
    plugin: 'progress-pane',
    component: 'Pane',
    requestId: 'progress-pane',
    surface: 'terminal',
    props: { title: 'Progress', isFocused: false, bodyColumns: 44, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} },
  } as never)
  const texts = (await ui.findAll({ type: 'Text', text: /^[╭│╰].*[╮│╯]$/ })).map(l => l.text ?? '')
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
