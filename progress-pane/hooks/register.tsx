import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Meter, Progress } from '../types'
import { BG, C, drawPane } from './draw'
import { clamp, parseSystem, SYSTEM_SH } from './system'

// The pane reads ~/.claude/progress/<project-slug>.json, where the slug is the
// session's project root with every "/" turned into "-" (the same name Claude
// uses for the project's folder under ~/.claude/projects). Claude keeps that
// file current; the pane only reads it.

const PANE = 'progress-pane'
const TITLE = 'Progress'
const snap = atom({ plugin: 'progress-pane', key: 'snap' } as const, null, { shape: 'snap-1' })

function slugFor(root: string): string {
  return root.replace(/[^A-Za-z0-9]/g, '-')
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
    const el = $.ui.resolve(e)
    const s = await read($, snap)
    if (!s) return <el.Text color={C.dim}>Loading…</el.Text>
    return drawPane(el, s, { cols: e.props.bodyColumns, rows: e.props.scroll?.bodyRows ?? 0, surface: e.surface })
  })
}
