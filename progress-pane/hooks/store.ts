import type { EngineInterface } from 'claude-code'

import type { Phase, Progress, ProgressUpdate, Task } from '../types'

// Plans live one per session, at <config root>/progress/sessions/<id>.json.

// The Claude config folder: CLAUDE_CONFIG_DIR, else ~/.claude. (The engine's
// session.info().configRoot is the project settings folder, not this.)
export async function configRoot($: EngineInterface): Promise<string> {
  const dir = (await $.env.get('CLAUDE_CONFIG_DIR')) || `${(await $.env.get('HOME')) || (await $.env.get('USERPROFILE')) || ''}/.claude`
  return dir.replace(/[\\/]+$/, '')
}

export function sessionsDir(root: string): string {
  return `${root}/progress/sessions`
}

export function planFile(dir: string, id: string): string {
  return `${dir}/${id}.json`
}

// Only a missing path means "no plan". A plan that is there but can't be read
// (a lock, a deny rule, the read cap) or isn't a plan is corrupt: the tool then
// refuses until a reset, so an update never writes over a plan it never saw.
const isMissing = (err: unknown) => /failed: ENOENT$/.test(err instanceof Error ? err.message : String(err))

export async function readPlan(
  $: EngineInterface,
  file: string,
): Promise<{ progress: Progress | null; savedAt: number; isCorrupt: boolean }> {
  let savedAt: number
  let text: string
  try {
    const st = await $.fs.stat(file)
    if (st.kind !== 'file') return { progress: null, savedAt: 0, isCorrupt: true }
    savedAt = st.mtimeMs
    text = await $.fs.read(file)
  } catch (err) {
    return { progress: null, savedAt: 0, isCorrupt: !isMissing(err) }
  }
  try {
    const progress = JSON.parse(text) as unknown
    return isPlan(progress) ? { progress, savedAt, isCorrupt: false } : { progress: null, savedAt, isCorrupt: true }
  } catch {
    return { progress: null, savedAt, isCorrupt: true }
  }
}

// What a stored plan's status may be: what the tool sends, and 1.x's waiting.
const PLAN_STATUSES = ['running', 'completed', 'waiting', 'idle']

// Every string sent, on one line: a line break or tab becomes a space and
// other control characters go, so no row the pane draws can break its frame.
function oneLine(v: unknown): unknown {
  if (typeof v === 'string') return v.replace(/[\r\n\t\v\f]+/g, ' ').replace(/[\x00-\x1f\x7f]/g, '')
  if (Array.isArray(v)) return v.map(oneLine)
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, oneLine(x)]))
  return v
}

// The shape the pane draws and the tool patches; a hand edit can break it.
function isPlan(v: unknown): v is Progress {
  const opt = (x: unknown, ok: (x: unknown) => boolean) => x === undefined || ok(x)
  const list = (ok: (x: unknown) => boolean) => (x: unknown) => Array.isArray(x) && x.every(ok)
  const phase = (p: unknown) => isObj(p) && isStr(p.name) && isNum(p.done) && isNum(p.total) && opt(p.weight, isNum) && opt(p.note, isStr)
  const task = (t: unknown) => isObj(t) && isStr(t.id) && isStr(t.name) && isStr(t.status)
  const entry = (l: unknown) => isObj(l) && isStr(l.text) && opt(l.at, isStr)
  return (
    isObj(v) &&
    isStr(v.title) &&
    opt(v.status, s => PLAN_STATUSES.includes(s as string)) &&
    opt(v.phases, list(phase)) &&
    opt(v.tasks, t => isObj(t) && opt(t.heading, isStr) && list(task)(t.items)) &&
    ['now', 'next', 'started'].every(k => opt(v[k], isStr)) &&
    opt(v.notes, list(isStr)) &&
    opt(v.waiting, list(isStr)) &&
    opt(v.log, list(entry))
  )
}

// ---- plan updates ------------------------------------------------------------

const FIELDS = ['title', 'status', 'phases', 'tasks', 'now', 'next', 'notes', 'waiting', 'phase', 'task', 'ask', 'answered', 'log', 'reset'] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const LOG_KEEP = 20

class Invalid extends Error {}

const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

function need<T>(ok: boolean, k: string, what: string, v: unknown): T {
  if (!ok) throw new Invalid(`"${k}" must be ${what}`)
  return v as T
}
const str = (k: string, v: unknown) => need<string>(isStr(v), k, 'a string', v)
const num = (k: string, v: unknown) => need<number>(isNum(v), k, 'a number', v)
const list = (k: string, v: unknown) => need<unknown[]>(Array.isArray(v), k, 'a list', v)
const strs = (k: string, v: unknown) => list(k, v).map(x => str(k, x))
const oneOrMany = (k: string, v: unknown): string[] =>
  isStr(v) ? [v] : need<unknown[]>(Array.isArray(v), k, 'a string or a list', v).map(x => str(k, x))

function phaseOf(v: unknown): Phase {
  if (!isObj(v)) throw new Invalid('"phases" must be a list of { name, done, total }')
  const ph: Phase = { name: str('name', v.name), done: num('done', v.done), total: num('total', v.total) }
  if (v.weight !== undefined) ph.weight = num('weight', v.weight)
  if (v.note !== undefined) ph.note = str('note', v.note)
  return ph
}

const STATUSES = ['done', 'active', 'todo'] as const
function taskStatus(v: unknown): Task['status'] {
  if (!STATUSES.includes(v as Task['status'])) throw new Invalid('task status must be done, active or todo')
  return v as Task['status']
}
function taskOf(v: unknown): Task {
  if (!isObj(v)) throw new Invalid('"tasks" items must be { id, name, status }')
  return { id: str('id', isNum(v.id) ? String(v.id) : v.id), name: str('name', v.name), status: taskStatus(v.status ?? 'todo') }
}

const two = (n: number) => String(n).padStart(2, '0')

export function isEmptyUpdate(u: object): boolean {
  return Object.values(u).every(v => v === undefined)
}

// Applies one tool call to the stored plan. Pure: the caller reads and writes.
export function applyUpdate(prev: Progress | null, u: ProgressUpdate, now: Date): { plan: Progress } | { error: string } {
  try {
    const raw = oneLine(u) as Record<string, unknown>
    for (const k of Object.keys(raw)) {
      if (!(FIELDS as readonly string[]).includes(k)) throw new Invalid(`unknown field "${k}"`)
    }
    if (raw.reset !== undefined) need<boolean>(typeof raw.reset === 'boolean', 'reset', 'true or false', raw.reset)
    const base = raw.reset === true ? null : prev
    if (!base && raw.title === undefined) throw new Invalid('a new plan needs a title')
    const p: Progress = base ? structuredClone(base) : ({} as Progress)

    // 2. whole values
    if (raw.title !== undefined) p.title = str('title', raw.title)
    if (raw.status !== undefined) {
      if (!['running', 'completed', 'idle'].includes(raw.status as string)) throw new Invalid('status must be running, completed or idle')
      p.status = raw.status as Progress['status']
    }
    if (raw.phases !== undefined) p.phases = list('phases', raw.phases).map(phaseOf)
    if (raw.tasks !== undefined) {
      const t = need<Record<string, unknown>>(isObj(raw.tasks), 'tasks', 'an object with heading and items', raw.tasks)
      p.tasks = { heading: str('heading', t.heading ?? 'Tasks'), items: list('items', t.items).map(taskOf) }
    }
    if (raw.now !== undefined) p.now = str('now', raw.now)
    if (raw.next !== undefined) p.next = str('next', raw.next)
    if (raw.notes !== undefined) p.notes = strs('notes', raw.notes)
    if (raw.waiting !== undefined) p.waiting = strs('waiting', raw.waiting)

    // 3. phase patches, by name
    if (raw.phase !== undefined) {
      for (const v of list('phase', raw.phase)) {
        if (!isObj(v)) throw new Invalid('"phase" must be a list of { name, done?, total?, note? }')
        const name = str('name', v.name)
        const ph = p.phases?.find(x => x.name === name)
        if (!ph) throw new Invalid(`no phase named "${name}"`)
        if (v.done !== undefined) ph.done = num('done', v.done)
        if (v.total !== undefined) ph.total = num('total', v.total)
        if (v.note !== undefined) ph.note = str('note', v.note)
      }
    }

    // 4. task patches, by id; an unknown id is added
    if (raw.task !== undefined) {
      for (const v of list('task', raw.task)) {
        if (!isObj(v)) throw new Invalid('"task" must be a list of { id, status?, name? }')
        const id = str('id', isNum(v.id) ? String(v.id) : v.id)
        p.tasks ??= { heading: 'Tasks', items: [] }
        const t = p.tasks.items.find(x => x.id === id)
        if (t) {
          if (v.status !== undefined) t.status = taskStatus(v.status)
          if (v.name !== undefined) t.name = str('name', v.name)
        } else {
          if (v.name === undefined) throw new Invalid(`task "${id}" is new and needs a name`)
          p.tasks.items.push({ id, name: str('name', v.name), status: taskStatus(v.status ?? 'todo') })
        }
      }
    }

    // 5. questions asked, 6. questions answered
    if (raw.ask !== undefined) {
      const w = (p.waiting ??= [])
      for (const q of oneOrMany('ask', raw.ask)) if (!w.includes(q)) w.push(q)
    }
    if (raw.answered !== undefined) {
      const a = raw.answered
      const items = isStr(a) || isNum(a) ? [a] : need<unknown[]>(Array.isArray(a), 'answered', 'a string, a number or a list', a)
      const w = p.waiting ?? []
      const gone = new Set<string>()
      for (const x of items) {
        if (isNum(x)) {
          const q = w[x - 1]
          if (q !== undefined) gone.add(q)
        } else gone.add(str('answered', x))
      }
      p.waiting = w.filter(q => !gone.has(q))
    }

    // 7. log, 8. started
    if (raw.log !== undefined) {
      const at = `${two(now.getHours())}:${two(now.getMinutes())}`
      p.log = [...(p.log ?? []), ...oneOrMany('log', raw.log).map(text => ({ at, text }))].slice(-LOG_KEEP)
    }
    p.started ??= `${MONTHS[now.getMonth()]} ${now.getDate()}`
    return { plan: p }
  } catch (e) {
    if (e instanceof Invalid) return { error: e.message }
    throw e
  }
}

export function summarize(p: Progress): string {
  const parts: string[] = []
  const phases = p.phases ?? []
  if (phases.length) parts.push(`${phases.filter(ph => ph.total && ph.done >= ph.total).length}/${phases.length} phases`)
  const items = p.tasks?.items ?? []
  if (items.length) parts.push(`${items.filter(t => t.status === 'done').length}/${items.length} tasks`)
  const q = p.waiting?.length ?? 0
  parts.push(q ? `${q} open question${q === 1 ? '' : 's'}` : 'no open questions')
  return `Progress updated: ${parts.join(', ')}.`
}

// ---- writes ------------------------------------------------------------------

// One write at a time, so parallel tool calls each read the other's result.
let chain: Promise<unknown> = Promise.resolve()
export function writeSerial<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn)
  chain = run.catch(() => undefined)
  return run
}

// Deletes session plans untouched for maxAgeMs. Answers how many it deleted.
// Removes plans untouched for 30 days, never the running session's own (a
// resume after a month keeps it), and temp files a cut-off write left behind.
const TMP_AGE = 3_600_000
export async function pruneOld($: EngineInterface, dir: string, nowMs: number, keepId: string, maxAgeMs = 30 * 86_400_000): Promise<number> {
  let n = 0
  try {
    for (const f of await $.fs.list(dir)) {
      if (f.kind !== 'file' || f.name === `${keepId}.json`) continue
      const age = nowMs - f.mtimeMs
      if (f.name.endsWith('.json') ? age <= maxAgeMs : !f.name.endsWith('.json.tmp') || age <= TMP_AGE) continue
      try {
        await $.fs.remove(`${dir}/${f.name}`)
        n++
      } catch {
        // another session may have taken it
      }
    }
  } catch {
    // no sessions folder yet
  }
  return n
}

// ---- session swaps -----------------------------------------------------------

// How a session.load swaps the conversation, told by its input's shape:
// /resume names an id; /clear keeps nothing; plan mode's "clear and implement"
// keeps only new text rows; /branch (and /btw) keep rows, which carry handles;
// /rewind names the running id and the rows it keeps.
export type SwapKind = 'resume' | 'clear' | 'carry' | 'branch' | 'rewind'

export function classifySwap(e: { id?: string; messages?: readonly { handle?: unknown }[] }): SwapKind {
  if (e.id && e.messages) return 'rewind'
  if (e.id) return 'resume'
  const m = e.messages ?? []
  if (m.length === 0) return 'clear'
  return m.some(r => r.handle !== undefined) ? 'branch' : 'carry'
}

// Copies the plan to the id now bound, and keeps the old one: a resume of the
// old session still finds it, and a swap read wrong loses nothing. Never
// overwrites a plan the new id already has; a clear or a resume copies none.
export async function movePlan($: EngineInterface, dir: string, kind: SwapKind, fromId: string, toId: string): Promise<void> {
  if (fromId === toId || kind === 'clear' || kind === 'resume') return
  const from = planFile(dir, fromId)
  const to = planFile(dir, toId)
  if (!(await $.fs.exists(from)) || (await $.fs.exists(to))) return
  await $.fs.copy(from, to)
}
