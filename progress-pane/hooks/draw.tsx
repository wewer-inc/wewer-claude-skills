import type { Meter, Settings, Snapshot } from '../types'
import { shortPath } from './pathline'
import { clamp } from './system'

export type View = { cols: number; rows: number; surface: string; settings: Settings }

// btop-like palette: dim frames, warm titles, cells ramped by position.
// Black, grey and white with warm accents, after btop on a black terminal:
// grey frames, amber titles led by a red letter, white values, grey labels,
// and meters that run red → orange → yellow.
export const BG = '#0a0a0a'
export const C = {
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

// Glyphs every monospaced face has: printable ASCII and the plain box lines.
const SAFE = /^[\x20-\x7e─│┌┐└┘·]$/
// Control characters a hand-edited plan may hold: each drawn as one space,
// so a line break can't split a row and the widths stay as measured.
const CTRL = /[\x00-\x1f\x7f]/g

function ago(saved: number, now: number): string {
  if (!saved) return ''
  const mins = Math.max(0, Math.floor((now - saved) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  return `${Math.floor(mins / 60)}h ${mins % 60}m ago`
}

// Draws the whole pane body as rows of character art. The caller passes the
// surface's element table, the snapshot and the body size.
export function drawPane(el: { Box: any; Text: any }, s: Snapshot, view: View): unknown {
  const { Box, Text } = el
  // The pane's own body, inside its frame: draw exactly this, never more.
  const W = Math.max(28, view.cols || 44)
  const bodyRows = Math.max(6, view.rows || 30)
  const inner = W - 4

  // The path line: the folder, then the branch, dim and unframed. It always
  // shows, so the boxes get one row less.
  let pathSegs: { t: string; c?: string }[] | null = null
  if (s.cwd) {
    const br = s.branch ? ` · ${[...s.branch].slice(0, 24).join('')}` : ''
    const room = W - [...br].length
    pathSegs = room >= 8 ? [{ t: shortPath(s.cwd, s.home, room), c: C.dim }, { t: br, c: C.dim }] : [{ t: shortPath(s.cwd, s.home, W), c: C.dim }]
  }
  const rows = bodyRows - (pathSegs ? 1 : 0)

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
  // The terminal draws a row as one Text. The desktop app draws it on its
  // monospaced face, and puts each glyph that face may lack in a one-cell Box,
  // so a fallback font's width can't shift the row.
  const desktop = view.surface === 'desktop'
  const draw = (segs: Seg[]) => {
    if (!desktop) {
      return (
        <Text wrap="truncate-end">
          {segs.map(g => (
            <Text color={g.c} bold={g.b}>
              {g.t.replace(CTRL, ' ')}
            </Text>
          ))}
        </Text>
      )
    }
    const kids: unknown[] = []
    for (const g of segs) {
      let run = ''
      const flush = () => {
        if (run) kids.push(<Text color={g.c} bold={g.b}>{run}</Text>)
        run = ''
      }
      for (const ch of g.t.replace(CTRL, ' ')) {
        if (SAFE.test(ch)) {
          run += ch
          continue
        }
        flush()
        kids.push(
          <Box width={1}>
            <Text color={g.c} bold={g.b}>
              {ch}
            </Text>
          </Box>,
        )
      }
      flush()
    }
    return (
      <Box flexDirection="row" height={1}>
        {kids as never}
      </Box>
    )
  }
  // Right-aligned value after a left part, filling the inner width.
  const lr = (left: Seg[], right: Seg[]): Seg[] => {
    const gap = inner - len(left) - len(right)
    if (gap >= 1) return [...left, { t: ' '.repeat(gap) }, ...right]
    // Too long: the left part is cut, never the value on the right.
    const room = inner - len(right) - 1
    return room >= 1 ? [...fitSegs(left, room), { t: ' ' }, ...right] : fitSegs(right, inner)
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
  const system = view.settings.system ? s.system : []
  const questions = p?.waiting?.length ?? 0
  const st = STATUS[questions > 0 ? 'waiting' : (p?.status ?? (p ? 'running' : 'idle'))] ?? STATUS.running
  const statusSegs: Seg[] = [{ t: `${st.icon} ${st.label}`, c: st.color, b: true }]

  if (p) {
    const phases = p.phases ?? []
    const tw = phases.reduce((a, ph) => a + (ph.weight ?? 1), 0) || 1
    const overall = phases.reduce((a, ph) => a + (ph.weight ?? 1) * (ph.total ? ph.done / ph.total : 0), 0) / tw
    const doneCount = phases.filter(ph => ph.total && ph.done >= ph.total).length

    const items = p.tasks?.items ?? []
    const tdone = items.filter(t => t.status === 'done').length
    // Progress comes from the phases; a plan with only tasks counts its tasks,
    // and a plan with neither shows no percentage.
    const progress = phases.length ? overall : items.length ? tdone / items.length : null
    const cur = items.find(t => t.status === 'active')
    const tasksRow = (): Seg[] => [
      { t: '  └ ', c: C.border },
      { t: `${tdone}/${items.length} tasks`, c: C.good, b: true },
      ...(cur ? [{ t: ' · ', c: C.dim }, { t: `${cur.id} ${cur.name}`, c: C.text }] : []),
    ]

    // --- plan: the whole piece of work ---------------------------------
    const plan: Panel = {
      title: 'plan',
      right: statusSegs,
      footer: s.savedAt ? [{ t: `plan updated ${ago(s.savedAt, s.checkedAt)}`, c: C.dim }] : undefined,
      rows: [],
      prio: 100,
      keep: true,
    }
    const titleSeg: Seg = { t: p.title, c: C.text, b: true }
    plan.rows.push({ segs: progress === null ? [titleSeg] : lr([titleSeg], [{ t: pct(progress), c: C.accent, b: true }]), prio: 99 })
    if (!phases.length && items.length) {
      plan.rows.push({ segs: bar(tdone / items.length, inner, RAMP_PLAN), prio: 98 })
      plan.rows.push({ segs: tasksRow(), prio: 91 })
    }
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
      // Tasks belong to the whole plan: their line goes under the first active phase.
      let tasksShown = false
      for (const ph of phases) {
        const f = ph.total ? ph.done / ph.total : 0
        const active = f > 0 && f < 1
        const col = f >= 1 ? C.good : active ? C.warn : C.dim
        const icon = f >= 1 ? '✔ ' : active ? '▶ ' : '  '
        const label = fitSegs([{ t: icon, c: col }, { t: ph.name, c: f === 0 ? C.dim : C.text, b: active }], inner - bw - 6)
        plan.rows.push({ segs: [...label, { t: ' ' }, ...bar(f, bw, active ? RAMP_LOAD : [col]), { t: pct(f).padStart(5), c: col }], prio: active ? 92 : 86 })
        if (active && items.length && !tasksShown) {
          tasksShown = true
          plan.rows.push({ segs: tasksRow(), prio: 91 })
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

  // --- open questions: only with a plan; "none" when there are none -------
  if (p) {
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
  // --- changes: optional, inside a repository ----------------------------
  const ch = view.settings.changes ? s.changes : null
  if (ch) {
    const n = (k: number, word: string) => `${k} ${word}${k === 1 ? '' : 's'}`
    const clean = ch.files === 0 && ch.unpushed === 0
    panels.push({
      title: 'changes',
      right: clean ? [{ t: 'clean', c: C.dim }] : undefined,
      rows: clean
        ? [{ segs: [{ t: 'nothing to commit or push', c: C.dim }], prio: 42 }]
        : [
            {
              segs: [
                { t: `${n(ch.files, 'file')} changed`, c: C.text },
                { t: ' · ', c: C.dim },
                { t: `+${ch.added}`, c: C.good },
                { t: ' ' },
                { t: `−${ch.removed}`, c: C.warn },
              ],
              prio: 42,
            },
            { segs: ch.unpushed ? [{ t: `${n(ch.unpushed, 'commit')} not pushed`, c: C.accent }] : [{ t: 'nothing to push', c: C.dim }], prio: 41 },
          ],
      prio: 40,
    })
  }

  if (s.session.length || s.cost) {
    panels.push({
      title: 'session',
      right: s.cost ? [{ t: s.cost, c: C.accent, b: true }] : undefined,
      rows: meters(s.session, (_m, i) => (i === 0 ? 38 : 32)),
      prio: 38,
    })
  }
  if (system.length) {
    panels.push({
      title: 'system',
      rows: meters(system, m => (m.label === 'Swap' ? 30 : m.label === 'Disk' ? 31 : 36)),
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
    // Still too tall (a tiny pane): kept boxes give up rows too, lowest first,
    // and of equals the last (question 1 stays before question 30); a box
    // left empty goes. The plan's title row is the last to go.
    while (height() > rows) {
      let worst: { pn: Panel; i: number } | null = null
      for (const pn of panels) {
        pn.rows.forEach((r, i) => {
          if (!worst || r.prio <= worst.pn.rows[worst.i]!.prio) worst = { pn, i }
        })
      }
      if (!worst) {
        for (const pn of panels) pn.keep = false
        break
      }
      const w = worst as { pn: Panel; i: number }
      w.pn.rows.splice(w.i, 1)
      if (!w.pn.rows.length) w.pn.keep = false
    }
  }
  squeeze()
  // When the full session and system boxes don't fit, keep one compact
  // line of the key meters instead, so load is always on screen.
  const fullShown = panels.some(pn => (pn.title === 'system' || pn.title === 'session') && pn.rows.length)
  const keyMeters = [
    system.find(m => m.label === 'CPU'),
    system.find(m => m.label === 'RAM'),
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
  if (pathSegs) out.push(draw(pathSegs))
  for (const pn of panels) {
    if (!pn.rows.length && !pn.keep) continue
    out.push(draw(top(pn)))
    pn.rows.forEach(r => out.push(draw(body(r.segs))))
    out.push(draw(bottom(pn)))
  }
  return (
    <Box flexDirection="column" backgroundColor={BG} mono>
      {out as never}
    </Box>
  )
}
