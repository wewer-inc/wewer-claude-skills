import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Meter, Progress, Snapshot } from '../types'

// The pane reads ~/.claude/progress/<project-slug>.json, where the slug is the
// session's project root with every "/" turned into "-" (the same name Claude
// uses for the project's folder under ~/.claude/projects). Claude keeps that
// file current; the pane only reads it.

const PANE = 'progress-pane'
const TITLE = 'Progress'
const snap = atom({ plugin: 'progress-pane', key: 'snap' } as const, null, { shape: 'snap-1' })

let lastCpu: { idle: number; total: number } | null = null

function slugFor(root: string): string {
  return root.replace(/[^A-Za-z0-9]/g, '-')
}

function clamp(n: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0))
}

function gib(kb: number): string {
  return `${(kb / 1048576).toFixed(1)}G`
}

// Linux and WSL read /proc; macOS answers the same shape from sysctl, vm_stat
// and ps (CPU there is a one-line percentage, `cpupct N`).
const SYSTEM_SH = [
  'if [ -r /proc/stat ]; then cat /proc/stat; echo @@; cat /proc/meminfo',
  'else n=$(sysctl -n hw.ncpu 2>/dev/null || echo 1)',
  'ps -A -o %cpu= | awk -v n="$n" \'{s+=$1} END {printf "cpupct %d\\n", s/n}\'',
  'echo @@',
  'pg=$(sysctl -n hw.pagesize); tot=$(sysctl -n hw.memsize)',
  'vm_stat | awk -v pg="$pg" -v tot="$tot" \'/Pages free/ {f=$3} /Pages inactive/ {i=$3} /Pages speculative/ {s=$3} END {gsub(/\\./,"",f); gsub(/\\./,"",i); gsub(/\\./,"",s); printf "MemTotal: %d kB\\nMemAvailable: %d kB\\n", tot/1024, (f+i+s)*pg/1024}\'',
  'sysctl -n vm.swapusage | awk \'{t=$3; u=$6; sub(/M/,"",t); sub(/M/,"",u); printf "SwapTotal: %d kB\\nSwapFree: %d kB\\n", t*1024, (t-u)*1024}\'',
  'fi; echo @@; df -kP /',
].join('\n')

function parseSystem(stat: string, mem: string, df: string): Meter[] {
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

function ancestors(dir: string): string[] {
  const out: string[] = []
  let d = dir.replace(/\/+$/, '')
  while (d && d !== '/') {
    out.push(d)
    d = d.slice(0, d.lastIndexOf('/'))
  }
  return out
}

// ~/.claude/progress, from HOME (not from the mod's own folder, which can be a
// link under a session's dev-mods folder).
let progressDir = ''
async function progressBase($: EngineInterface): Promise<string> {
  if (!progressDir) {
    const r = await $.process.run(['sh', '-c', 'printf %s "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"'], { timeoutMs: 2000 })
    progressDir = `${r.stdout.trim()}/progress`
  }
  return progressDir
}

async function findPlan($: EngineInterface): Promise<{ file: string; progress: Progress | null; savedAt: number }> {
  const base = await progressBase($)
  const root = await $.session.root()
  const cwd = await $.session.cwd()
  const tried = new Set<string>()
  for (const dir of [...ancestors(root), ...ancestors(cwd)]) {
    const file = `${base}/${slugFor(dir)}.json`
    if (tried.has(file)) continue
    tried.add(file)
    try {
      const st = await $.fs.stat(file)
      const progress = JSON.parse(await $.fs.read(file)) as Progress
      return { file, progress, savedAt: st.mtimeMs }
    } catch {
      // try the next folder up
    }
  }
  return { file: `${base}/${slugFor(root)}.json`, progress: null, savedAt: 0 }
}

async function sample($: EngineInterface): Promise<void> {
  const { file, progress, savedAt } = await findPlan($)

  let system: Meter[] = []
  try {
    const r = await $.process.run(['sh', '-c', SYSTEM_SH], {
      timeoutMs: 2000,
    })
    const [stat = '', mem = '', df = ''] = r.stdout.split('@@')
    system = parseSystem(stat, mem, df)
  } catch {
    system = []
  }

  const session: Meter[] = []
  let cost: string | undefined
  try {
    const u = await $.session.usage()
    const c = u.context
    if (c.window > 0) {
      const used = c.percent !== undefined ? c.percent / 100 : (c.tokens ?? 0) / c.window
      const tok = c.tokens !== undefined ? `${Math.round(c.tokens / 1000)}k/` : ''
      session.push({ label: 'Context', used: clamp(used), detail: `${tok}${Math.round(c.window / 1000)}k` })
    }
    for (const rl of u.rateLimits) {
      const label = rl.kind === 'five_hour' ? '5h limit' : rl.kind === 'seven_day' ? '7d limit' : rl.kind
      session.push({ label, used: clamp(rl.percentUsed / 100), detail: `${Math.round(rl.percentUsed)}%` })
    }
    if (u.cost) cost = `$${u.cost.usd.toFixed(2)}${u.cost.hasUnknownPrice ? '+' : ''}`
  } catch {
    // usage is best effort
  }

  await update($, snap, () => ({ progress, file, savedAt, checkedAt: Date.now(), system, session, cost }))
}

// btop-like palette: dim frames, warm titles, cells ramped by position.
// Black, grey and white with warm accents, after btop on a black terminal:
// grey frames, amber titles led by a red letter, white values, grey labels,
// and meters that run red → orange → yellow.
const BG = '#0a0a0a'
const C = {
  border: '#5c5c5c',
  title: '#e8a33d',
  lead: '#ff4d3a',
  label: '#9a9a9a',
  text: '#f0f0f0',
  dim: '#5a5a5a',
  empty: '#2a2a2a',
  accent: '#ffd23f',
  good: '#e6e6e6',
  warn: '#ffb02e',
  ask: '#ff4d3a',
} as const
const RAMP_LOAD = ['#a8201a', '#c8321c', '#e0481e', '#ee6a1f', '#f48c22', '#f8ad28', '#fbcb33', '#fde24a'] as const
const RAMP_PLAN = RAMP_LOAD

const STATUS = {
  running: { icon: '●', label: 'Running', color: '#ffd23f' },
  completed: { icon: '✔', label: 'Completed', color: '#f0f0f0' },
  waiting: { icon: '◆', label: 'Waiting on you', color: '#ff4d3a' },
  idle: { icon: '○', label: 'Idle', color: '#5a5a5a' },
} as const

const pct = (f: number) => `${Math.round(clamp(f) * 100)}%`

function ago(saved: number, now: number): string {
  if (!saved) return ''
  const mins = Math.max(0, Math.floor((now - saved) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  return `${Math.floor(mins / 60)}h ${mins % 60}m ago`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'progress', description: 'Open the progress pane' })
    void sample($)
    $.clock.every(3000, () => void sample($))
    void $.ui.open({ id: PANE, title: TITLE, backgroundColor: BG })
    return next(e)
  })

  on('command.run', { command: 'progress' }, async $ => {
    await sample($)
    await $.ui.open({ id: PANE, title: TITLE, backgroundColor: BG })
    return { text: 'Progress pane opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const s = await read($, snap)
    if (!s) return <Text color={C.dim}>Loading…</Text>

    // The pane's own body, inside its frame: draw exactly this, never more.
    const W = Math.max(28, e.props.bodyColumns || 44)
    const rows = Math.max(6, e.props.scroll?.bodyRows || 30)
    const inner = W - 4

    // ---- building blocks -------------------------------------------------
    type Seg = { t: string; c?: string; b?: boolean }
    const len = (segs: Seg[]) => segs.reduce((n, g) => n + [...g.t].length, 0)
    const fitSegs = (segs: Seg[], w: number): Seg[] => {
      const out: Seg[] = []
      let left = w
      for (const g of segs) {
        if (left <= 0) break
        const chars = [...g.t]
        if (chars.length <= left) {
          out.push(g)
          left -= chars.length
        } else {
          out.push({ ...g, t: chars.slice(0, Math.max(0, left - 1)).join('') + '…' })
          left = 0
        }
      }
      if (left > 0) out.push({ t: ' '.repeat(left) })
      return out
    }
    const draw = (segs: Seg[]) => (
      <Text wrap="truncate-end">
        {segs.map(g => (
          <Text color={g.c} bold={g.b}>
            {g.t}
          </Text>
        ))}
      </Text>
    )
    // Right-aligned value after a left part, filling the inner width.
    const lr = (left: Seg[], right: Seg[]): Seg[] => {
      const gap = inner - len(left) - len(right)
      return gap >= 1 ? [...left, { t: ' '.repeat(gap) }, ...right] : fitSegs([...left, { t: ' ' }, ...right], inner)
    }
    // A bar of cells, coloured by each cell's position (btop style).
    const bar = (f: number, w: number, ramp: readonly string[]): Seg[] => {
      const n = Math.round(clamp(f) * w)
      const segs: Seg[] = []
      for (let i = 0; i < n; i++) {
        const c = ramp[Math.min(ramp.length - 1, Math.floor((i / w) * ramp.length))]
        const last = segs[segs.length - 1]
        if (last && last.c === c) last.t += '■'
        else segs.push({ t: '■', c })
      }
      if (w - n > 0) segs.push({ t: '■'.repeat(w - n), c: C.empty })
      return segs
    }

    type Row = { segs: Seg[]; prio: number }
    type Panel = { title: string; right?: Seg[]; footer?: Seg[]; rows: Row[]; prio: number; keep?: boolean }
    const top = (p: Panel): Seg[] => {
      const [first = '', ...rest] = [...p.title]
      const head: Seg[] = [
        { t: '╭─┐', c: C.border },
        { t: first, c: C.lead, b: true },
        { t: rest.join(''), c: C.title, b: true },
        { t: '┌', c: C.border },
      ]
      const tail: Seg[] = p.right ? [{ t: '┐', c: C.border }, ...p.right, { t: '┌─╮', c: C.border }] : [{ t: '─╮', c: C.border }]
      let fill = W - len(head) - len(tail)
      if (fill < 1 && p.right) {
        // Too narrow for both: cut the right label to what fits.
        const room = W - len(head) - 1 - 5
        const r = room > 1 ? fitSegs(p.right, room) : []
        const t2: Seg[] = r.length ? [{ t: '┐', c: C.border }, ...r, { t: '┌─╮', c: C.border }] : [{ t: '─╮', c: C.border }]
        fill = W - len(head) - len(t2)
        return [...head, { t: '─'.repeat(Math.max(1, fill)), c: C.border }, ...t2]
      }
      return [...head, { t: '─'.repeat(Math.max(1, fill)), c: C.border }, ...tail]
    }
    const bottom = (p: Panel): Seg[] => {
      const tail: Seg[] = p.footer ? [{ t: '┘', c: C.border }, ...p.footer, { t: '└─╯', c: C.border }] : [{ t: '─╯', c: C.border }]
      return [{ t: '╰', c: C.border }, { t: '─'.repeat(Math.max(1, W - 1 - len(tail))), c: C.border }, ...tail]
    }
    const body = (segs: Seg[]): Seg[] => [{ t: '│ ', c: C.border }, ...fitSegs(segs, inner), { t: ' │', c: C.border }]

    // ---- panels ----------------------------------------------------------
    const panels: Panel[] = []
    const p = s.progress
    const questions = p?.waiting?.length ?? 0
    const st = STATUS[questions > 0 ? 'waiting' : (p?.status ?? (p ? 'running' : 'idle'))]
    const statusSegs: Seg[] = [{ t: `${st.icon} ${st.label}`, c: st.color, b: true }]

    if (p) {
      const phases = p.phases ?? []
      const tw = phases.reduce((a, ph) => a + (ph.weight ?? 1), 0) || 1
      const overall = phases.reduce((a, ph) => a + (ph.weight ?? 1) * (ph.total ? ph.done / ph.total : 0), 0) / tw
      const doneCount = phases.filter(ph => ph.total && ph.done >= ph.total).length

      const items = p.tasks?.items ?? []
      const tdone = items.filter(t => t.status === 'done').length

      // --- plan: the whole piece of work ---------------------------------
      const plan: Panel = {
        title: 'plan',
        right: statusSegs,
        footer: s.savedAt ? [{ t: `plan updated ${ago(s.savedAt, s.checkedAt)}`, c: C.dim }] : undefined,
        rows: [],
        prio: 100,
        keep: true,
      }
      plan.rows.push({ segs: lr([{ t: p.title, c: C.text, b: true }], [{ t: pct(overall), c: C.accent, b: true }]), prio: 99 })
      if (phases.length) {
        plan.rows.push({ segs: bar(overall, inner, RAMP_PLAN), prio: 98 })
        plan.rows.push({
          segs: lr(
            [{ t: `${doneCount}/${phases.length} phases done`, c: C.label }],
            p.started ? [{ t: `since ${p.started}`, c: C.dim }] : [],
          ),
          prio: 90,
        })
        const bw = Math.max(5, Math.min(10, Math.floor(inner / 4)))
        for (const ph of phases) {
          const f = ph.total ? ph.done / ph.total : 0
          const active = f > 0 && f < 1
          const col = f >= 1 ? C.good : active ? C.warn : C.dim
          const icon = f >= 1 ? '✔ ' : active ? '▶ ' : '  '
          const label = fitSegs([{ t: icon, c: col }, { t: ph.name, c: f === 0 ? C.dim : C.text, b: active }], inner - bw - 6)
          plan.rows.push({ segs: [...label, { t: ' ' }, ...bar(f, bw, active ? RAMP_LOAD : [col]), { t: pct(f).padStart(5), c: col }], prio: active ? 92 : 86 })
          if (active && items.length) {
            const cur = items.find(t => t.status === 'active')
            plan.rows.push({
              segs: [
                { t: '  └ ', c: C.border },
                { t: `${tdone}/${items.length} tasks`, c: C.good, b: true },
                ...(cur ? [{ t: ' · ', c: C.dim }, { t: `${cur.id} ${cur.name}`, c: C.text }] : []),
              ],
              prio: 91,
            })
          }
          if (ph.note && active) plan.rows.push({ segs: [{ t: '  └ ', c: C.border }, { t: ph.note, c: C.label }], prio: 84 })
        }
      }
      if (p.now) plan.rows.push({ segs: [{ t: 'now  ', c: C.warn, b: true }, { t: p.now, c: C.text }], prio: 96 })
      if (p.next) plan.rows.push({ segs: [{ t: 'next ', c: C.accent, b: true }, { t: p.next, c: C.label }], prio: 89 })
      for (const n of p.notes ?? []) plan.rows.push({ segs: [{ t: '! ', c: C.warn, b: true }, { t: n, c: C.text }], prio: 80 })
      panels.push(plan)

      // --- recent activity -------------------------------------------------
      const log = p.log ?? []
      if (log.length) {
        panels.push({
          title: 'activity',
          rows: log.slice(-8).reverse().map((l, i) => ({
            segs: [{ t: l.at ? `${l.at} ` : '', c: C.dim }, { t: l.text, c: i === 0 ? C.text : C.label }],
            prio: 78 - i * 2,
          })),
          prio: 78,
        })
      }
    }

    // --- open questions: always shown, last, even when there are none ------
    {
      const qs = p?.waiting ?? []
      panels.push({
        title: 'open questions',
        right: qs.length ? [{ t: `${qs.length} open`, c: C.ask, b: true }] : [{ t: 'none', c: C.dim }],
        rows: qs.length
          ? qs.map((q, i) => ({ segs: [{ t: `${i + 1}. `, c: C.ask, b: true }, { t: q, c: C.text }], prio: 95 }))
          : [{ segs: [{ t: 'Nothing waiting on you', c: C.dim }], prio: 95 }],
        prio: 97,
        keep: true,
      })
    }
    if (!p) {
      panels.unshift({
        title: 'plan',
        right: statusSegs,
        rows: [
          { segs: [{ t: 'No plan file for this project', c: C.dim }], prio: 99 },
          { segs: [{ t: s.file.replace(/^.*\/progress\//, '~/.claude/progress/'), c: C.dim }], prio: 98 },
        ],
        prio: 100,
        keep: true,
      })
    }

    const meters = (ms: Meter[], prioOf: (m: Meter, i: number) => number): Row[] => {
      const lw = Math.max(4, ...ms.map(m => m.label.length))
      const dw = Math.max(4, ...ms.map(m => m.detail.length))
      const bw = Math.max(6, inner - lw - dw - 2)
      return ms.map((m, i) => ({
        segs: [
          { t: m.label.padEnd(lw), c: C.label },
          { t: ' ' },
          ...bar(m.used, bw, RAMP_LOAD),
          { t: ' ' },
          { t: m.detail.padStart(dw), c: C.text },
        ],
        prio: prioOf(m, i),
      }))
    }
    if (s.session.length || s.cost) {
      panels.push({
        title: 'session',
        right: s.cost ? [{ t: s.cost, c: C.accent, b: true }] : undefined,
        rows: meters(s.session, (_m, i) => (i === 0 ? 38 : 32)),
        prio: 38,
      })
    }
    if (s.system.length) {
      panels.push({
        title: 'system',
        rows: meters(s.system, m => (m.label === 'Swap' ? 30 : m.label === 'Disk' ? 31 : 36)),
        prio: 36,
      })
    }

    // ---- fit: never scroll ----------------------------------------------
    const height = () => panels.reduce((n, pn) => n + (pn.rows.length || pn.keep ? pn.rows.length + 2 : 0), 0)
    const squeeze = () => {
      while (height() > rows) {
        let worst: { pn: Panel; i: number } | null = null
        for (const pn of panels) {
          pn.rows.forEach((r, i) => {
            if (r.prio < 95 && (!worst || r.prio < worst.pn.rows[worst.i]!.prio)) worst = { pn, i }
          })
        }
        if (!worst) break
        const w = worst as { pn: Panel; i: number }
        w.pn.rows.splice(w.i, 1)
      }
      const order = [...panels].filter(pn => !pn.keep).sort((a, b) => a.prio - b.prio)
      while (height() > rows && order.length) order.shift()!.rows = []
    }
    squeeze()
    // When the full session and system boxes don't fit, keep one compact
    // line of the key meters instead, so load is always on screen.
    const fullShown = panels.some(pn => (pn.title === 'system' || pn.title === 'session') && pn.rows.length)
    const keyMeters = [
      s.system.find(m => m.label === 'CPU'),
      s.system.find(m => m.label === 'RAM'),
      s.session.find(m => m.label === 'Context'),
    ].filter((m): m is Meter => !!m)
    if (!fullShown && keyMeters.length) {
      const short = (m: Meter) => (m.label === 'Context' ? 'CTX' : m.label)
      let ms = keyMeters
      let cell = Math.floor((inner - ms.length * 9 - (ms.length - 1) * 2) / ms.length)
      if (cell < 2) {
        ms = ms.slice(0, 2)
        cell = Math.floor((inner - ms.length * 9 - (ms.length - 1) * 2) / ms.length)
      }
      const segs: Seg[] = []
      ms.forEach((m, i) => {
        if (i) segs.push({ t: '  ' })
        segs.push({ t: `${short(m)} `, c: C.label }, ...bar(m.used, Math.max(1, cell), RAMP_LOAD), { t: ` ${pct(m.used).padStart(4)}`, c: C.text })
      })
      panels.push({ title: 'load', right: s.cost ? [{ t: s.cost, c: C.accent, b: true }] : undefined, rows: [{ segs, prio: 85 }], prio: 85 })
      squeeze()
    }

    const out: unknown[] = []
    for (const pn of panels) {
      if (!pn.rows.length && !pn.keep) continue
      out.push(draw(top(pn)))
      pn.rows.forEach(r => out.push(draw(body(r.segs))))
      out.push(draw(bottom(pn)))
    }
    return (
      <Box flexDirection="column" backgroundColor={BG}>
        {out as never}
      </Box>
    )
  })
}
