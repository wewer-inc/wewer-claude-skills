export type Phase = { name: string; weight?: number; done: number; total: number; note?: string }
export type Task = { id: string; name: string; status: 'done' | 'active' | 'todo' }
export type Progress = {
  title: string
  status?: 'running' | 'completed' | 'waiting' | 'idle'
  phases?: Phase[]
  tasks?: { heading: string; items: Task[] }
  now?: string
  next?: string
  started?: string
  notes?: string[]
  log?: { at?: string; text: string }[]
  waiting?: string[]
}
// What one call of the `progress` tool may send. Whole values replace what is
// stored; `phase`, `task`, `ask`, `answered` and `log` patch it.
export type ProgressUpdate = {
  title?: string
  status?: 'running' | 'completed' | 'idle'
  phases?: Phase[]
  tasks?: { heading: string; items: Task[] }
  now?: string
  next?: string
  notes?: string[]
  waiting?: string[]
  phase?: { name: string; done?: number; total?: number; note?: string }[]
  task?: { id: string; status?: Task['status']; name?: string }[]
  ask?: string | string[]
  answered?: string | number | (string | number)[]
  log?: string | string[]
  reset?: boolean
}
// What the changes box shows: files changed, lines added and removed, and
// commits on no remote branch.
export type Changes = { files: number; added: number; removed: number; unpushed: number }
// The pane's userConfig fields, as register() reads them.
export type Settings = { changes: boolean; system: boolean; open: 'always' | 'plan' | 'manual' }
export type Meter = { label: string; used: number; detail: string }
// The desktop app's checklist for the current request, as the pane copies it
// from the app's own task list tool.
export type Checklist = {
  intro: string
  items: { content: string; status: 'pending' | 'in_progress' | 'completed' }[]
  // Set once a new message is sent, until the list next changes: the app
  // shows it then as "Plan from before your last message".
  earlier?: boolean
}
// Questions Claude is asking right now, one entry per open question card.
export type Asking = { id: string; questions: string[] }
export type Snapshot = {
  progress: Progress | null
  file: string
  savedAt: number
  checkedAt: number
  system: Meter[]
  session: Meter[]
  cost?: string
  // The session's folder, the home folder it is shown against, and the branch.
  cwd: string
  home: string
  branch: string | null
  // Null when the box is off, or git can't answer for this folder.
  changes: Changes | null
}

declare module 'claude-code' {
  interface PluginState {
    'progress-pane': { snap: Shaped<Snapshot | null>; checklist: Checklist | null; asking: Asking[] }
  }
}
