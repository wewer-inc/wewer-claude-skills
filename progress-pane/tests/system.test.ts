import { expect, test } from 'claude-code/testing'

import { parseSystem } from '../hooks/system'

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
