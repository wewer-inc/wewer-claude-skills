// Shared test setup: an in-memory file system and the engine calls the pane
// makes, so each test states only what it is about. Sample data only.

export const HOME = '/home/u'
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
  // Answers process.run with this stdout (exit code 0); throw to fail the run.
  run?: (argv: readonly string[]) => string
}

const dirOf = (p: string) => p.slice(0, p.lastIndexOf('/'))
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1)

export function setup(on: any, opts: SetupOptions = {}): { files: Files; session: { id: string } } {
  const files: Files = new Map()
  for (const [path, f] of Object.entries(opts.files ?? {})) {
    files.set(path, typeof f === 'string' ? { text: f, mtimeMs: Date.now() - 120000 } : f)
  }
  const session = { id: opts.id ?? 'S' }
  const env: Record<string, string> = opts.env ?? { HOME }
  const missing = (path: string) => ({ deny: `ENOENT: no such file, ${path}` })

  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: session.id }))
  on('session.info', () => ({ value: { transcriptPath: '', platform: opts.platform ?? 'linux' } }))
  on('env.get', (_: unknown, e: any) => ({ value: env[e.name] }))
  on('fs.stat', (_: unknown, e: any) => {
    const f = files.get(e.path)
    return f ? { value: { mtimeMs: f.mtimeMs, size: f.text.length, kind: 'file', isLink: false } } : missing(e.path)
  })
  on('fs.read', (_: unknown, e: any) => {
    const f = files.get(e.path)
    return f ? { value: f.text } : missing(e.path)
  })
  on('fs.exists', (_: unknown, e: any) => ({ value: files.has(e.path) }))
  on('fs.write', (_: unknown, e: any) => {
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
    try {
      const stdout = opts.run ? opts.run(e.argv) : LINUX_OUT
      return { value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    } catch (err) {
      return { value: { exitCode: 1, stdout: '', stderr: String(err), isStdoutTruncated: false, isStderrTruncated: false } }
    }
  })
  on('session.usage', () => ({
    value: { startedAt: 0, context: { tokens: 412000, window: 1000000, percent: 41 }, rateLimits: [{ kind: 'five_hour', percentUsed: 23 }], cost: { usd: 12.34 } },
  }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('clock.every', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'progress' } }))
  return { files, session }
}

const started = new WeakSet<object>()

// Starts the session once, refreshes the snapshot through /progress, then
// mounts the pane at the given body size.
export async function mountPane(
  $: any,
  cols: number,
  rows: number,
  surface: 'terminal' | 'desktop' = 'terminal',
): Promise<{ lines: string[]; titles: string[]; ui: any }> {
  if (!started.has($)) {
    started.add($)
    await $.session.start({ cwd: `${HOME}/work/app`, surface, isInteractive: true })
  }
  await $.command.run({ command: 'progress' })
  const ui = await $.ui.mount({
    plugin: 'progress-pane',
    component: 'Pane',
    requestId: 'progress-pane',
    surface,
    props: { title: 'Progress', isFocused: false, bodyColumns: cols, placement: 'dock', scroll: { offset: 0, bodyRows: rows }, view: {} },
  })
  const nodes = await ui.findAll({ type: 'Text', text: /^[╭│╰].*[╮│╯]$/ })
  const lines: string[] = nodes.map((n: any) => n.text ?? '')
  const titles = lines.filter(l => l.startsWith('╭')).map(l => /^╭─┐(.*?)┌/.exec(l)?.[1] ?? '')
  return { lines, titles, ui }
}

export const plan = (title: string, more: object = {}) => JSON.stringify({ title, status: 'running', ...more })
