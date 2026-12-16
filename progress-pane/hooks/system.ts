import type { EngineInterface } from 'claude-code'

import type { Meter } from '../types'

let lastCpu: { idle: number; total: number } | null = null

export function clamp(n: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0))
}

function gib(kb: number): string {
  return `${(kb / 1048576).toFixed(1)}G`
}

// Linux and WSL read /proc; macOS answers the same shape from sysctl, vm_stat
// and ps (CPU there is a one-line percentage, `cpupct N`).
export const SYSTEM_SH = [
  'if [ -r /proc/stat ]; then cat /proc/stat; echo @@; cat /proc/meminfo',
  'else n=$(sysctl -n hw.ncpu 2>/dev/null || echo 1)',
  'ps -A -o %cpu= | awk -v n="$n" \'{s+=$1} END {printf "cpupct %d\\n", s/n}\'',
  'echo @@',
  'pg=$(sysctl -n hw.pagesize); tot=$(sysctl -n hw.memsize)',
  'vm_stat | awk -v pg="$pg" -v tot="$tot" \'/Pages free/ {f=$3} /Pages inactive/ {i=$3} /Pages speculative/ {s=$3} END {gsub(/\\./,"",f); gsub(/\\./,"",i); gsub(/\\./,"",s); printf "MemTotal: %d kB\\nMemAvailable: %d kB\\n", tot/1024, (f+i+s)*pg/1024}\'',
  'sysctl -n vm.swapusage | awk \'{t=$3; u=$6; sub(/M/,"",t); sub(/M/,"",u); printf "SwapTotal: %d kB\\nSwapFree: %d kB\\n", t*1024, (t-u)*1024}\'',
  'fi; echo @@; df -kP /',
].join('\n')

export function parseSystem(stat: string, mem: string, df: string): Meter[] {
  const out: Meter[] = []
  const pctLine = /^cpupct (\d+)/m.exec(stat)
  if (pctLine) {
    const used = clamp(Number(pctLine[1]) / 100)
    out.push({ label: 'CPU', used, detail: `${Math.round(used * 100)}%` })
  }
  const cpuLine = stat.split('\n').find(l => l.startsWith('cpu '))
  if (cpuLine) {
    const v = cpuLine.trim().split(/\s+/).slice(1).map(Number)
    const idle = (v[3] ?? 0) + (v[4] ?? 0)
    const total = v.reduce((s, x) => s + (Number.isFinite(x) ? x : 0), 0)
    const prev = lastCpu
    lastCpu = { idle, total }
    if (prev && total > prev.total) {
      const used = 1 - (idle - prev.idle) / (total - prev.total)
      out.push({ label: 'CPU', used: clamp(used), detail: `${Math.round(clamp(used) * 100)}%` })
    } else {
      out.push({ label: 'CPU', used: 0, detail: '…' })
    }
  }
  const kv = new Map<string, number>()
  for (const l of mem.split('\n')) {
    const m = /^(\w+):\s+(\d+)/.exec(l)
    if (m && m[1] && m[2]) kv.set(m[1], Number(m[2]))
  }
  const total = kv.get('MemTotal') ?? 0
  const avail = kv.get('MemAvailable') ?? 0
  if (total > 0) {
    out.push({ label: 'RAM', used: clamp((total - avail) / total), detail: `${gib(total - avail)}/${gib(total)}` })
  }
  const st = kv.get('SwapTotal') ?? 0
  const sf = kv.get('SwapFree') ?? 0
  if (st > 0) out.push({ label: 'Swap', used: clamp((st - sf) / st), detail: `${gib(st - sf)}/${gib(st)}` })
  const d = df.trim().split('\n').pop()?.trim().split(/\s+/)
  if (d && d.length >= 4) {
    const size = Number(d[1])
    const used = Number(d[2])
    if (size > 0) out.push({ label: 'Disk', used: clamp(used / size), detail: `${gib(used)}/${gib(size)}` })
  }
  return out
}

// Windows: PowerShell 5.1, which every Windows has, printing the same shape.
// CPU from Win32_Processor, RAM in kB from Win32_OperatingSystem, swap in MB
// from Win32_PageFileUsage, and the system drive in bytes from Win32_LogicalDisk.
export const WINDOWS_PS = [
  "$ErrorActionPreference='SilentlyContinue'",
  '$c=(Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average',
  '"cpupct $([int]$c)"',
  '$o=Get-CimInstance Win32_OperatingSystem',
  '"@@MemTotal: $($o.TotalVisibleMemorySize) kB"',
  '"MemAvailable: $($o.FreePhysicalMemory) kB"',
  '$pt=[long]0; $pu=[long]0',
  'foreach($p in @(Get-CimInstance Win32_PageFileUsage)){ $pt+=$p.AllocatedBaseSize; $pu+=$p.CurrentUsage }',
  '"SwapTotal: $($pt*1024) kB"',
  '"SwapFree: $(($pt-$pu)*1024) kB"',
  "$d=Get-CimInstance Win32_LogicalDisk -Filter \"DeviceID='$env:SystemDrive'\"",
  '$s=[long]($d.Size/1024); $f=[long]($d.FreeSpace/1024); $u=$s-$f',
  '"@@Filesystem 1024-blocks Used Available Capacity Mounted"',
  '"$($d.DeviceID) $s $u $f $([int]($u*100/[math]::Max($s,1)))% $($d.DeviceID)"',
].join('; ')

// What to run for the meters, and how often: PowerShell starts slowly, so
// Windows samples every 10 seconds instead of every 3. Each is named by its
// full path and run from a system folder, so a program of the same name in
// the session's folder is never picked instead.
export function systemCommand(
  platform: string | undefined,
  systemRoot: string | undefined,
): { argv: string[]; cwd: string; intervalMs: number; timeoutMs: number } {
  if (platform === 'windows') {
    const root = (systemRoot || 'C:\\Windows').replace(/[\\/]+$/, '')
    const ps = `${root}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`
    return { argv: [ps, '-NoProfile', '-NonInteractive', '-Command', WINDOWS_PS], cwd: root, intervalMs: 10000, timeoutMs: 8000 }
  }
  return { argv: ['/bin/sh', '-c', SYSTEM_SH], cwd: '/', intervalMs: 3000, timeoutMs: 2000 }
}

let lastMeters: Meter[] = []
let lastAt = 0
let running: Promise<Meter[]> | null = null

// The machine's meters, sampled at most once per interval; one run at a time.
export function sampleSystem($: EngineInterface, platform: string | undefined): Promise<Meter[]> {
  if (running) return running
  if (Date.now() - lastAt < (platform === 'windows' ? 10000 : 3000) - 250) return Promise.resolve(lastMeters)
  lastAt = Date.now()
  running = (async () => {
    try {
      const systemRoot = platform === 'windows' ? await $.env.get('SystemRoot').catch(() => undefined) : undefined
      const cmd = systemCommand(platform, systemRoot)
      const r = await $.process.run(cmd.argv, { cwd: cmd.cwd, timeoutMs: cmd.timeoutMs })
      const [stat = '', mem = '', df = ''] = r.stdout.split('@@')
      lastMeters = parseSystem(stat, mem, df)
    } catch {
      lastMeters = []
    } finally {
      running = null
    }
    return lastMeters
  })()
  return running
}
