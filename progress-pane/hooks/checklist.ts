import type { Checklist } from '../types'

// The desktop app's own task list tool, the checklist it shows under Claude's
// latest message. It is the app's, not a published API: if an update renames
// or reshapes it, the pane's checklist just stays empty.
export const APP_CHECKLIST = 'mcp__ccd_turn__update_plan'
// The same name as a hook matcher. The app's tool is in no published list, so
// a machine's generated types may not know it: a RegExp matches it by name.
export const APP_CHECKLIST_MATCH = /^mcp__ccd_turn__update_plan$/

type Status = Checklist['items'][number]['status']
const STATUSES: readonly Status[] = ['pending', 'in_progress', 'completed']

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStep = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1

function readItems(v: unknown): Checklist['items'] | null {
  if (!Array.isArray(v)) return null
  const items: Checklist['items'] = []
  for (const it of v) {
    if (!isRecord(it) || typeof it.content !== 'string' || !STATUSES.includes(it.status as Status)) return null
    items.push({ content: it.content, status: it.status as Status })
  }
  return items
}

// Applies one accepted call of the app's tool to the checklist, the way the
// app reads it: `items` replace the list, `advance` moves to the next step,
// `done` and `start` (counted from 1) set steps out of order. A shape it
// does not know leaves the checklist as it was.
export function applyChecklist(cur: Checklist | null, input: unknown): Checklist | null {
  if (!isRecord(input)) return cur
  if (input.items !== undefined) {
    const items = readItems(input.items)
    if (!items) return cur
    // An empty list is the app's list cleared.
    if (!items.length) return null
    return { intro: typeof input.intro === 'string' ? input.intro : '', items }
  }
  if (!cur) return cur
  if (input.advance === true) {
    const items = cur.items.map(i => ({ ...i }))
    const at = items.findIndex(i => i.status === 'in_progress')
    if (at >= 0) items[at]!.status = 'completed'
    const next = items.findIndex((i, n) => n > at && i.status === 'pending')
    if (next >= 0) items[next]!.status = 'in_progress'
    return { intro: cur.intro, items }
  }
  const done = input.done
  const start = input.start
  const hasDone = done !== undefined
  const hasStart = start !== undefined
  if (!hasDone && !hasStart) return cur
  if (hasDone && (!Array.isArray(done) || !done.every(isStep))) return cur
  if (hasStart && !isStep(start)) return cur
  const items = cur.items.map(i => ({ ...i }))
  for (const n of (done as number[] | undefined) ?? []) if (items[n - 1]) items[n - 1]!.status = 'completed'
  if (hasStart && items[(start as number) - 1]) items[(start as number) - 1]!.status = 'in_progress'
  return { intro: cur.intro, items }
}

// The question card's tool: Claude waits on the person while it is open.
export const ASK = 'AskUserQuestion'

// The questions of one AskUserQuestion call, as their text; none if the
// input is not the shape the tool takes.
export function askedQuestions(input: unknown): string[] {
  const qs = isRecord(input) ? input.questions : undefined
  if (!Array.isArray(qs)) return []
  return qs.flatMap(q => (isRecord(q) && typeof q.question === 'string' && q.question.trim() ? [q.question] : []))
}
