// Shared test setup: an in-memory file system and the engine calls the pane
// makes, so each test states only what it is about. Sample data only.

export const HOME = '/home/u'
const started = new WeakSet<object>()
export const SESSIONS = `${HOME}/.claude/progress/sessions`

export const LINUX_OUT =
  'cpu  100 0 100 800 0 0 0 0\n@@MemTotal: 49331692 kB\nMemAvailable: 34144108 kB\nSwapTotal: 12582912 kB\nSwapFree: 12000000 kB\n@@Filesystem 1024-blocks Used Available Capacity Mounted\n/dev/sdc 1055762868 69671080 932388316 7% /'

export type File = { text: string; mtimeMs: number }
export type Files = Map<string, File>

export type SetupOptions = {
  id?: string
  files?: Record<string, string | File>
  platform?: string
  surface?: 'terminal' | 'desktop' | null
  env?: Record<string, string>
  // Answers process.run: a string is stdout with exit code 0; throw to fail.
  run?: (argv: readonly string[]) => string | { exitCode: number; stdout?: string }
  // What session.surfaces answers; default: the surface given, else none.
  surfaces?: string[]
  // The session's folder (default ~/work/app) and its git branch (default: no repo).
  cwd?: string
  branch?: string | null
  // Paths whose read fails although the file exists (a lock, a deny rule).
  unreadable?: string[]
  // What vcs.status and vcs.diff answer; default: unknown.
  vcsStatus?: () => unknown
  vcsDiff?: () => unknown
}

const dirOf = (p: string) => p.slice(0, p.lastIndexOf('/'))
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1)

export type Setup = {
  files: Files
  session: { id: string }
  tools: any[]
  removed: string[]
  opened: any[]
  configSets: any[]
  runs: string[][]
  writes: string[]
  vcsCalls: string[]
}

export function setup(on: any, opts: SetupOptions = {}): Setup {
  const files: Files = new Map()
  for (const [path, f] of Object.entries(opts.files ?? {})) {
    files.set(path, typeof f === 'string' ? { text: f, mtimeMs: Date.now() - 120000 } : f)
  }
  const session = { id: opts.id ?? 'S' }
  const env: Record<string, string> = opts.env ?? { HOME }
  // As the engine words it: " failed: ENOENT" last, for a missing path only.
  const missing = (path: string) => ({ deny: `${path} failed: ENOENT` })
  const tools: any[] = []
  const removed: string[] = []
  const opened: any[] = []
  const configSets: any[] = []
  const runs: string[][] = []
  const writes: string[] = []
  const vcsCalls: string[] = []

  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('session.attach', (_: unknown, e: any) => ({ clientId: e.clientId }))
  on('session.id', () => ({ value: session.id }))
  on('session.cwd', () => ({ value: opts.cwd ?? `${HOME}/work/app` }))
  // vcs.detect is answered with its own result: the working copy, or null.
  on('vcs.status', () => {
    vcsCalls.push('status')
    return opts.vcsStatus ? opts.vcsStatus() : { unknown: 'not in tests' }
  })
  on('vcs.diff', () => {
    vcsCalls.push('diff')
    return opts.vcsDiff ? opts.vcsDiff() : { unknown: null }
  })
  on('vcs.detect', (_: unknown, e: any) =>
    opts.branch ? { vcs: 'git', root: e.path, mainRoot: null, revision: null, branch: opts.branch, defaultBranch: 'main', remote: null } : null,
  )
  on('session.info', () => ({ value: { transcriptPath: '', platform: opts.platform ?? 'linux' } }))
  on('env.get', (_: unknown, e: any) => ({ value: env[e.name] }))
  on('fs.stat', (_: unknown, e: any) => {
    const f = files.get(e.path)
    return f ? { value: { mtimeMs: f.mtimeMs, size: f.text.length, kind: 'file', isLink: false } } : missing(e.path)
  })
  on('fs.read', (_: unknown, e: any) => {
    if (opts.unreadable?.includes(e.path)) return { deny: `EBUSY: resource busy or locked, ${e.path}` }
    const f = files.get(e.path)
    return f ? { value: f.text } : missing(e.path)
  })
  on('fs.exists', (_: unknown, e: any) => ({ value: files.has(e.path) }))
  on('fs.write', (_: unknown, e: any) => {
    writes.push(e.path)
    files.set(e.path, { text: e.text, mtimeMs: Date.now() })
    return { value: undefined }
  })
  on('fs.list', (_: unknown, e: any) => {
    const dir = String(e.path).replace(/\/+$/, '')
    const value = [...files.entries()]
      .filter(([p]) => dirOf(p) === dir)
      .map(([p, f]) => ({ name: nameOf(p), kind: 'file', size: f.text.length, mtimeMs: f.mtimeMs, isLink: false }))
    return { value }
  })
  on('fs.remove', (_: unknown, e: any) => {
    removed.push(e.path)
    files.delete(e.path)
    return { value: undefined }
  })
  on('fs.rename', (_: unknown, e: any) => {
    const f = files.get(e.from)
    if (!f) return missing(e.from)
    files.delete(e.from)
    files.set(e.to, f)
    return { value: undefined }
  })
  on('fs.copy', (_: unknown, e: any) => {
    const f = files.get(e.from)
    if (!f) return missing(e.from)
    files.set(e.to, { ...f })
    return { value: undefined }
  })
  on('process.run', (_: unknown, e: any) => {
    runs.push([...e.argv])
    try {
      const out = opts.run ? opts.run(e.argv) : LINUX_OUT
      const { exitCode, stdout = '' } = typeof out === 'string' ? { exitCode: 0, stdout: out } : out
      return { value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    } catch (err) {
      return { value: { exitCode: 1, stdout: '', stderr: String(err), isStdoutTruncated: false, isStderrTruncated: false } }
    }
  })
  on('session.usage', () => ({
    value: { startedAt: 0, context: { tokens: 412000, window: 1000000, percent: 41 }, rateLimits: [{ kind: 'five_hour', percentUsed: 23 }], cost: { usd: 12.34 } },
  }))
  on('ui.open', (_: unknown, e: any) => {
    opened.push(e)
    return { value: { isPlaced: true } }
  })
  on('config.set', (_: unknown, e: any) => {
    configSets.push({ key: e.key, value: e.value })
    return { value: e.value }
  })
  on('clock.every', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'progress' } }))
  on('tool.register', (_: unknown, e: any) => {
    tools.push(e)
    return { value: { tool: `mcp__progress-pane__${e.name}` } }
  })
  const surface = opts.surface === undefined ? 'terminal' : opts.surface
  on('session.surfaces', () => ({ value: opts.surfaces ?? (surface ? [surface] : []) }))
  return { files, session, tools, removed, opened, configSets, runs, writes, vcsCalls }
}

export const PROGRESS = 'mcp__progress-pane__progress'
export const SETTINGS = 'mcp__progress-pane__pane_settings'

export const textOf = (n: any): string => (typeof n === 'string' ? n : (n?.children ?? []).map(textOf).join(''))

// Every row the pane draws, top to bottom: the path line and each box's lines.
export async function readRows(ui: any): Promise<string[]> {
  const root = await ui.drawn()
  return (root.children ?? []).map(textOf)
}

// The boxes' lines alone, for a pane already mounted.
export async function readLines(ui: any): Promise<string[]> {
  return (await readRows(ui)).filter(r => /^[╭│╰].*[╮│╯]$/.test(r))
}

// Starts the session once (as mountPane does) without mounting the pane.
export async function start($: any, surface: 'terminal' | 'desktop' | null = 'terminal', isInteractive = true): Promise<void> {
  if (started.has($)) return
  started.add($)
  await $.session.start({ cwd: `${HOME}/work/app`, surface, isInteractive })
}


// Starts the session once, refreshes the snapshot through /progress, then
// mounts the pane at the given body size.
export async function mountPane(
  $: any,
  cols: number,
  rows: number,
  surface: 'terminal' | 'desktop' = 'terminal',
  placement = 'dock',
): Promise<{ rows: string[]; lines: string[]; titles: string[]; ui: any }> {
  await start($, surface)
  await $.command.run({ command: 'progress' })
  return mountOnly($, cols, rows, surface, placement)
}

// Mounts the pane on a surface without refreshing the snapshot first.
export async function mountOnly(
  $: any,
  cols: number,
  rows: number,
  surface: 'terminal' | 'desktop' = 'terminal',
  placement = 'dock',
): Promise<{ rows: string[]; lines: string[]; titles: string[]; ui: any }> {
  const ui = await $.ui.mount({
    plugin: 'progress-pane',
    component: 'Pane',
    requestId: 'progress-pane',
    surface,
    props: { title: 'Progress', isFocused: false, bodyColumns: cols, placement, scroll: { offset: 0, bodyRows: rows }, view: {} },
  })
  const rows_ = await readRows(ui)
  const lines = rows_.filter(r => /^[╭│╰].*[╮│╯]$/.test(r))
  const titles = lines.filter(l => l.startsWith('╭')).map(l => /^╭─┐(.*?)┌/.exec(l)?.[1] ?? '')
  return { rows: rows_, lines, titles, ui }
}

// Waits until cond() holds (work left running unawaited), up to about a second.
export async function until(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !cond(); i++) await new Promise(r => setTimeout(r, 10))
}

export const plan = (title: string, more: object = {}) => JSON.stringify({ title, status: 'running', ...more })
