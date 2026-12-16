import { expect, test } from 'claude-code/testing'

import { parseSystem, systemCommand } from '../hooks/system'
import { mountPane, setup } from './helpers'

const MAC_OUT = 'cpupct 7\n@@MemTotal: 16777216 kB\nMemAvailable: 4960000 kB\nSwapTotal: 2097152 kB\nSwapFree: 1048064 kB\n@@Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/disk3s1 488245288 200000000 280000000 42% /'

const linux = (cpu: string) =>
  `${cpu}\n@@MemTotal: 49331692 kB\nMemAvailable: 34144108 kB\nSwapTotal: 12582912 kB\nSwapFree: 12000000 kB\n@@Filesystem 1024-blocks Used Available Capacity Mounted\n/dev/sdc 1055762868 69671080 932388316 7% /`

test('parses macOS output', async () => {
  const [stat = '', mem = '', df = ''] = MAC_OUT.split('@@')
  const m = parseSystem(stat, mem, df)
  expect(m.map(x => x.label)).toEqual(['CPU', 'RAM', 'Swap', 'Disk'])
  expect(m[0]!.detail).toBe('7%')
})

test('parses Linux output twice', async () => {
  const run = (cpu: string) => {
    const [stat = '', mem = '', df = ''] = linux(cpu).split('@@')
    return parseSystem(stat, mem, df)
  }
  run('cpu  100 0 100 800 0 0 0 0')
  const m = run('cpu  200 0 150 900 0 0 0 0')
  expect(m[0]!.label).toBe('CPU')
  expect(/^\d+%$/.test(m[0]!.detail)).toBe(true)
})

const WIN_OUT =
  'cpupct 12\r\n@@MemTotal: 33554432 kB\r\nMemAvailable: 16777216 kB\r\nSwapTotal: 4194304 kB\r\nSwapFree: 3145728 kB\r\n@@Filesystem 1024-blocks Used Available Capacity Mounted\r\nC: 488245288 200000000 288245288 41% C:\r\n'

test('system command per platform, by full path from a fixed folder', async () => {
  const win = systemCommand('windows', 'D:\\Win')
  expect(win.argv.slice(0, 4)).toEqual(['D:\\Win\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', '-NoProfile', '-NonInteractive', '-Command'])
  expect(win.cwd).toBe('D:\\Win')
  expect(win.intervalMs).toBe(10000)
  expect(systemCommand('windows', undefined).argv[0]).toBe('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe')
  for (const p of ['linux', 'wsl', 'macos', undefined]) {
    expect(systemCommand(p, undefined).argv[0]).toBe('/bin/sh')
    expect(systemCommand(p, undefined).cwd).toBe('/')
    expect(systemCommand(p, undefined).intervalMs).toBe(3000)
  }
})

test('parses Windows output', async () => {
  const [stat = '', mem = '', df = ''] = WIN_OUT.split('@@')
  const m = parseSystem(stat, mem, df)
  expect(m.map(x => x.label)).toEqual(['CPU', 'RAM', 'Swap', 'Disk'])
  expect(m[0]!.detail).toBe('12%')
  expect(m[1]!.detail).toBe('16.0G/32.0G')
  expect(m[2]!.detail).toBe('1.0G/4.0G')
})

test('Windows pane never runs sh', async ($, on) => {
  const ps = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
  const { runs } = setup(on, { platform: 'windows', run: argv => (argv[0] === ps ? WIN_OUT : '') })
  const { lines } = await mountPane($, 44, 40)
  expect(runs.some(a => /(^|\/)sh$/.test(a[0]!))).toBe(false)
  expect(runs.some(a => a[0] === ps)).toBe(true)
  expect(lines.join('\n').includes('16.0G/32.0G')).toBe(true)
})
