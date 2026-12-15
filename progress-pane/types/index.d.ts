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
export type Meter = { label: string; used: number; detail: string }
export type Snapshot = {
  progress: Progress | null
  file: string
  savedAt: number
  checkedAt: number
  system: Meter[]
  session: Meter[]
  cost?: string
}

declare module 'claude-code' {
  interface PluginState {
    'progress-pane': { snap: Shaped<Snapshot | null> }
  }
}
