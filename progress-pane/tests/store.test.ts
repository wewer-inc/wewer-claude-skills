import { expect, test } from 'claude-code/testing'

import { applyUpdate, isEmptyUpdate, summarize } from '../hooks/store'
import type { Progress, ProgressUpdate } from '../types'

const T = new Date(2026, 11, 15, 9, 5)

const ok = (prev: Progress | null, u: ProgressUpdate): Progress => {
  const r = applyUpdate(prev, u, T)
  if ('error' in r) throw new Error(r.error)
  return r.plan
}
const err = (prev: Progress | null, u: object) => {
  const r = applyUpdate(prev, u as ProgressUpdate, T)
  return 'error' in r ? r.error : null
}

test('new plan gets started', async () => {
  expect(ok(null, { title: 'X' }).started).toBe('Dec 15')
})

test('log is stamped and capped', async () => {
  let p = ok(null, { title: 'X' })
  for (let i = 1; i <= 25; i++) p = ok(p, { log: `m${i}` })
  expect(p.log!.length).toBe(20)
  expect(p.log![19]).toEqual({ at: '09:05', text: 'm25' })
})

test('phases replace, phase patches', async () => {
  let p = ok(null, { title: 'X', phases: [{ name: 'A', done: 0, total: 2 }, { name: 'B', done: 0, total: 1 }] })
  p = ok(p, { phase: [{ name: 'A', done: 1 }] })
  expect(p.phases![0]).toEqual({ name: 'A', done: 1, total: 2 })
  expect(err(p, { phase: [{ name: 'Z', done: 1 }] })).toBe('no phase named "Z"')
})

test('task patch and add', async () => {
  let p = ok(null, { title: 'X', tasks: { heading: 'Build', items: [{ id: '1', name: 'One', status: 'done' }, { id: '2', name: 'Two', status: 'active' }] } })
  p = ok(p, { task: [{ id: '2', status: 'done' }] })
  expect(p.tasks!.items[1]).toEqual({ id: '2', name: 'Two', status: 'done' })
  p = ok(p, { task: [{ id: '3', name: 'Three' }] })
  expect(p.tasks!.items[2]).toEqual({ id: '3', name: 'Three', status: 'todo' })
  expect(err(p, { task: [{ id: '9' }] })).toBe('task "9" is new and needs a name')
})

test('task patch on a plan with no tasks starts a list', async () => {
  const p = ok(ok(null, { title: 'X' }), { task: [{ id: '1', name: 'One', status: 'active' }] })
  expect(p.tasks).toEqual({ heading: 'Tasks', items: [{ id: '1', name: 'One', status: 'active' }] })
})

test('ask and answered', async () => {
  let p = ok(null, { title: 'X', ask: ['Q1', 'Q2'] })
  p = ok(p, { ask: 'Q1' })
  expect(p.waiting).toEqual(['Q1', 'Q2'])
  p = ok(p, { answered: 1 })
  expect(p.waiting).toEqual(['Q2'])
  p = ok(p, { answered: 'Q2' })
  expect(p.waiting).toEqual([])
  p = ok(p, { answered: 'not there' })
  expect(p.waiting).toEqual([])
})

test('reset', async () => {
  const full = ok(null, { title: 'Old', status: 'running', now: 'n', next: 'x', notes: ['a'], ask: 'Q', log: 'l', phases: [{ name: 'A', done: 0, total: 1 }] })
  const p = ok(full, { reset: true, title: 'New' })
  expect(Object.keys(p)).toEqual(['title', 'started'])
  expect(err(full, { reset: true })).toBe('a new plan needs a title')
})

test('errors', async () => {
  const p = ok(null, { title: 'X' })
  expect(err(p, { foo: 1 })).toBe('unknown field "foo"')
  expect(err(p, { status: 'done' })).toBe('status must be running, completed or idle')
  expect(err(null, { now: 'x' })).toBe('a new plan needs a title')
  expect(err(p, { now: 3 })).toBe('"now" must be a string')
  expect(err(p, { notes: 'x' })).toBe('"notes" must be a list')
  expect(err(p, { reset: 'yes' })).toBe('"reset" must be true or false')
  expect(err(ok(p, { phases: [{ name: 'A', done: 0, total: 1 }] }), { phase: [{ name: 'A', done: 'x' }] })).toBe('"done" must be a number')
})

test('summarize', async () => {
  const p = ok(null, {
    title: 'X',
    phases: [1, 2, 3, 4, 5].map(i => ({ name: `P${i}`, done: i <= 2 ? 1 : 0, total: 1 })),
    tasks: { heading: 'T', items: [1, 2, 3, 4, 5, 6, 7, 8].map(i => ({ id: String(i), name: `t${i}`, status: i <= 3 ? 'done' : 'todo' as const })) },
    ask: 'Q',
  })
  expect(summarize(p)).toBe('Progress updated: 2/5 phases, 3/8 tasks, 1 open question.')
  expect(summarize(ok(null, { title: 'Y' }))).toBe('Progress updated: no open questions.')
  expect(summarize(ok(null, { title: 'Y', ask: ['a', 'b'] }))).toBe('Progress updated: 2 open questions.')
})

test('isEmptyUpdate', async () => {
  expect(isEmptyUpdate({})).toBe(true)
  expect(isEmptyUpdate({ title: undefined })).toBe(true)
  expect(isEmptyUpdate({ log: 'x' })).toBe(false)
})
