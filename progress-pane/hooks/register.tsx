import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Meter, Progress, ProgressUpdate, Settings } from '../types'
import { sampleChanges } from './changes'
import { APP_CHECKLIST, APP_CHECKLIST_MATCH, applyChecklist, ASK, askedQuestions } from './checklist'
import { C, drawPane } from './draw'
import { drawNative } from './native'
import { DEFAULTS, readSettings, savedText, settingsUpdate, SETTINGS_TOOL } from './settings'
import { applyUpdate, classifySwap, configRoot, isEmptyUpdate, movePlan, planFile, pruneOld, readPlan, sessionsDir, summarize, writeSerial } from './store'
import { clamp, sampleSystem } from './system'
import { desktopSection, PROGRESS_TOOL } from './tools'

// progress-pane 2.0: a side pane per session. It shows this session's plan,
// read from <config root>/progress/sessions/<session id>.json, plus the
// session's usage and the machine's load. With no plan file, only the session
// and system boxes are drawn. Claude keeps the plan current through the
// `progress` tool, which the pane serves itself.

const PANE = 'progress-pane'
// How the engine lists the pane's progress tool to the model.
const PROGRESS_NAME = 'mcp__progress-pane__progress'
const TITLE = 'Progress'
const snap = atom({ plugin: 'progress-pane', key: 'snap' } as const, null, { shape: 'snap-2' })
// The desktop app's checklist, copied from its own tool's calls.
const checklist = atom({ plugin: 'progress-pane', key: 'checklist' } as const, null)
// The questions Claude is asking right now, while their card is open.
const asking = atom({ plugin: 'progress-pane', key: 'asking' } as const, [])

// Background work: a failure here (a session ending mid-sample) is dropped.
const quiet = (p: Promise<unknown>) => void p.catch(() => undefined)

// Read from options each time the module loads; a settings change reloads it.
let settings: Settings = DEFAULTS

// No background of the pane's own: the terminal drawing paints its black
// over the body, and the desktop app keeps the app's, whichever joins when.
const openPane = ($: EngineInterface) => $.ui.open({ id: PANE, title: TITLE })

// With open: plan, the pane opens the first time this session has a plan
// (or the desktop app's checklist).
let planOpened = false
async function openForPlan($: EngineInterface, progress: unknown): Promise<void> {
  if (settings.open !== 'plan' || planOpened || !progress) return
  planOpened = true
  await openPane($).catch(() => undefined)
}

async function sessionPlanFile($: EngineInterface): Promise<string> {
  return planFile(sessionsDir(await configRoot($)), await $.session.id())
}

async function findPlan($: EngineInterface): Promise<{ file: string; progress: Progress | null; savedAt: number }> {
  const file = await sessionPlanFile($)
  const { progress, savedAt } = await readPlan($, file)
  return { file, progress, savedAt }
}

// The folder the session works in and its branch, for the path line.
async function place($: EngineInterface): Promise<{ cwd: string; home: string; branch: string | null }> {
  const cwd = await $.session.cwd().catch(() => '')
  const home = (await $.env.get('HOME')) || (await $.env.get('USERPROFILE')) || ''
  let branch: string | null = null
  if (cwd) {
    try {
      branch = (await $.vcs.detect({ path: cwd }))?.branch ?? null
    } catch {
      branch = null
    }
  }
  return { cwd, home, branch }
}

// The changes box refreshes every 15 seconds and after each tool call.
const CHANGES_EVERY = 15_000
let lastChanges = 0
export async function refreshChanges($: EngineInterface): Promise<void> {
  lastChanges = Date.now()
  const cwd = await $.session.cwd()
  const changes = await sampleChanges($, cwd)
  await update($, snap, prev => (prev ? { ...prev, changes } : prev))
}

// The engine's platform, asked once per load: it picks the meters' sampler.
let platform: Promise<string | undefined> | null = null
const platformOf = ($: EngineInterface) => (platform ??= $.session.info().then(i => i.platform, () => undefined))

async function sample($: EngineInterface): Promise<void> {
  const system: Meter[] = settings.system ? await sampleSystem($, await platformOf($)) : []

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
    // The engine's figure is a local estimate, not billing: shown as ~$.
    if (u.cost) cost = `~$${u.cost.usd.toFixed(2)}${u.cost.hasUnknownPrice ? '+' : ''}`
  } catch {
    // usage is best effort
  }

  const where = await place($)
  // The plan is read last: the meters can take seconds (PowerShell on
  // Windows), and a plan read before them could undo a newer tool write.
  const { file, progress, savedAt } = await findPlan($)
  await update($, snap, prev => ({ progress, file, savedAt, checkedAt: Date.now(), system, session, cost, ...where, changes: settings.changes ? (prev?.changes ?? null) : null }))
  if (settings.changes && Date.now() - lastChanges >= CHANGES_EVERY) quiet(refreshChanges($))
  openForPlan($, progress)
}

// Tools go only to sessions something draws for: a headless run has no pane.
let toolsRegistered = false
async function registerTools($: EngineInterface): Promise<void> {
  if (toolsRegistered) return
  toolsRegistered = true
  try {
    await $.tool.register({ ...PROGRESS_TOOL, name: 'progress' })
    await $.tool.register({ ...SETTINGS_TOOL, name: 'pane_settings' })
  } catch {
    toolsRegistered = false
  }
}

const UNREADABLE = 'The plan file is unreadable. Call again with reset: true and the full plan.'

export const register: Register = (on, options) => {
  settings = readSettings(options)
  planOpened = false
  lastChanges = 0
  platform = null

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'progress', description: 'Open the progress pane' })
    if (e.surface !== null || (await $.session.surfaces()).length > 0) await registerTools($)
    await pruneOld($, sessionsDir(await configRoot($)), Date.now(), await $.session.id()).catch(() => 0)
    quiet(sample($))
    $.clock.every(3000, () => quiet(sample($)))
    if (settings.open === 'always') quiet(openPane($))
    return next(e)
  })

  on('session.attach', async ($, e, next) => {
    await registerTools($)
    return next(e)
  })

  // A /clear, /branch, /resume, /rewind or plan-mode clear binds another id:
  // carry, copy or leave the plan as that swap means.
  on('session.load', async ($, e, next) => {
    const fromId = await $.session.id()
    const kind = classifySwap(e)
    const r = await next(e)
    if (r.skip !== undefined) return r
    try {
      await movePlan($, sessionsDir(await configRoot($)), kind, fromId, r.id)
    } catch {
      // the plan stays where it was; the swap stands
    }
    quiet(sample($))
    return r
  }).catch(($, e, next) => next(e))

  // The model's `progress` calls, answered here: no permission prompt.
  on('tool.call', { tool: PROGRESS_NAME }, async ($, e) => {
    const { tool: _tool, tool_use_id: _id, agentId, requestMeta: _meta, consent: _consent, ...input } = e as Record<string, unknown>
    if (agentId) return { deny: 'Only the main conversation updates the progress pane.' }
    const file = await sessionPlanFile($)
    return writeSerial(async () => {
      const cur = await readPlan($, file)
      if (isEmptyUpdate(input)) {
        if (cur.isCorrupt) return { deny: UNREADABLE }
        return { result: cur.progress ? JSON.stringify(cur.progress) : 'No plan yet.' }
      }
      if (cur.isCorrupt && input.reset !== true) return { deny: UNREADABLE }
      const r = applyUpdate(cur.progress, input as ProgressUpdate, new Date())
      if ('error' in r) return { deny: r.error }
      // Written whole, then moved over the plan in one step: a write cut off
      // leaves the old plan, never half of the new one.
      await $.fs.write(`${file}.tmp`, JSON.stringify(r.plan, null, 2))
      await $.fs.rename(`${file}.tmp`, file)
      const at = Date.now()
      const s = await update($, snap, prev => (prev ? { ...prev, progress: r.plan, file, savedAt: at, checkedAt: at } : prev))
      if (!s) quiet(sample($))
      await openForPlan($, r.plan)
      return { result: summarize(r.plan) }
    })
  }).catch(() => ({ deny: 'The progress pane could not save the plan. Try again.' }))

  // The model's pane_settings calls: each field is a userConfig row.
  on('tool.call', { tool: 'mcp__progress-pane__pane_settings' }, async ($, e) => {
    const { tool: _tool, tool_use_id: _id, agentId: _agent, requestMeta: _meta, consent: _consent, ...input } = e as Record<string, unknown>
    const u = settingsUpdate(input)
    if ('error' in u) return { deny: u.error }
    for (const [k, value] of u.set) {
      const r = await $.config.set({ key: `progress-pane.${k}`, value })
      if (r.deny !== undefined) return { deny: r.deny }
    }
    return { result: savedText(u.set) }
  }).catch(() => ({ deny: 'The progress pane could not save the setting. Try again.' }))

  // Where the desktop app's task list is offered beside the pane's tool, say
  // what each keeps. Nowhere else: the terminal's prompt stays as it is.
  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    if (!e.tools.includes(APP_CHECKLIST) || !e.tools.includes(PROGRESS_NAME)) return r
    return { sections: [...r.sections, desktopSection(APP_CHECKLIST, PROGRESS_NAME)] }
  }).catch(($, e, next) => next(e))

  // A new message leaves the app's checklist in place, marked as from before
  // it, as the app shows its own; the list's next change makes it current.
  on('prompt.submit', async ($, e, next) => {
    const r = await next(e)
    if (r.drop === undefined && (await read($, checklist))) await update($, checklist, c => (c ? { ...c, earlier: true } : c))
    return r
  }).catch(($, e, next) => next(e))

  // A question card is open for as long as its call runs: the pane lists its
  // questions until it is answered, skipped, refused or stopped.
  on('tool.call', { tool: ASK }, async ($, e, next) => {
    const questions = askedQuestions(e)
    if (!questions.length) return next(e)
    const id = String((e as { tool_use_id?: unknown }).tool_use_id ?? '')
    await update($, asking, cur => [...cur.filter(a => a.id !== id), { id, questions }])
    try {
      return await next(e)
    } finally {
      await update($, asking, cur => cur.filter(a => a.id !== id))
    }
  }).catch(($, e, next) => next(e))

  // The desktop app's checklist: every call goes through untouched; once the
  // app has taken it, the pane copies it.
  on('tool.call', { tool: APP_CHECKLIST_MATCH }, async ($, e, next) => {
    const r = await next(e)
    if (r.deny === undefined && !r.isError) {
      const { tool: _tool, tool_use_id: _id, agentId, requestMeta: _meta, consent: _consent, ...input } = e as Record<string, unknown>
      if (!agentId) {
        const list = await update($, checklist, cur => applyChecklist(cur, input))
        await openForPlan($, list)
      }
    }
    return r
  }).catch(($, e, next) => next(e))

  // After any tool call: refresh the changes box, which the call may change.
  on('tool.call', async ($, e, next) => {
    const r = await next(e)
    if (settings.changes) quiet(refreshChanges($))
    return r
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'progress' }, async $ => {
    await sample($)
    await openPane($)
    return { text: 'Progress pane opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const el = $.ui.resolve(e)
    const s = await read($, snap)
    if (!s) return <el.Text color={C.dim}>Loading…</el.Text>
    const view = { cols: e.props.bodyColumns, rows: e.props.scroll?.bodyRows ?? 0, surface: e.surface, settings }
    if (e.surface === 'desktop') {
      const app = { list: await read($, checklist), asked: (await read($, asking)).flatMap(a => a.questions) }
      return drawNative(el as never, s, app, { ...view, placement: e.props.placement })
    }
    return drawPane(el, s, view)
  })
}
