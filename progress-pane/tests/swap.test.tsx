import { expect, test } from 'claude-code/testing'

import { classifySwap, movePlan, type SwapKind } from '../hooks/store'
import { plan, SESSIONS, setup, start } from './helpers'

const O = `${SESSIONS}/O.json`
const N = `${SESSIONS}/N.json`

test('classifies each swap', async () => {
  expect(classifySwap({ id: 'x' })).toBe('resume')
  expect(classifySwap({ messages: [] })).toBe('clear')
  expect(classifySwap({ messages: [{ role: 'user', text: 'plan' } as never] })).toBe('carry')
  expect(classifySwap({ messages: [{ role: 'user', handle: 'h1' } as never] })).toBe('branch')
  expect(classifySwap({ id: 'x', messages: [{ handle: 'h1' } as never] })).toBe('rewind')
})

// The test kit has no engine core to bind a new id on session.load, so the
// moves are tested against a file system in memory, and the whole swap by hand.
const fakeFs = (start: Record<string, string>) => {
  const files = new Map(Object.entries(start))
  const $ = {
    fs: {
      exists: async (p: string) => files.has(p),
      rename: async (a: string, b: string) => {
        files.set(b, files.get(a)!)
        files.delete(a)
      },
      copy: async (a: string, b: string) => void files.set(b, files.get(a)!),
    },
  }
  return { files, $: $ as never }
}
const move = async (kind: SwapKind, start: Record<string, string>, to = 'N') => {
  const f = fakeFs(start)
  await movePlan(f.$, SESSIONS, kind, 'O', to)
  return f.files
}

test('clear starts empty and leaves the old plan', async () => {
  const files = await move('clear', { [O]: plan('Old') })
  expect([...files.keys()]).toEqual([O])
})

test('carry copies the plan to the new id and keeps the old one', async () => {
  const files = await move('carry', { [O]: plan('Old') })
  expect([...files.keys()].sort()).toEqual([N, O])
  expect(JSON.parse(files.get(N)!).title).toBe('Old')
})

test('branch copies the plan', async () => {
  const files = await move('branch', { [O]: plan('Old') })
  expect([...files.keys()].sort()).toEqual([N, O])
})

test('resume keeps the resumed plan byte-identical', async () => {
  const resumed = plan('Resumed', { now: 'x' })
  const files = await move('resume', { [O]: plan('Old'), [N]: resumed })
  expect(files.get(N)).toBe(resumed)
  expect(files.has(O)).toBe(true)
})

test('carry and branch never overwrite a plan the new id has', async () => {
  const theirs = plan('Theirs')
  for (const kind of ['carry', 'branch'] as const) {
    const files = await move(kind, { [O]: plan('Old'), [N]: theirs })
    expect(files.get(N)).toBe(theirs)
    expect(files.has(O)).toBe(true)
  }
})

test('rewind keeps the plan, and copies it to a new id', async () => {
  expect([...(await move('rewind', { [O]: plan('Old') }, 'O')).keys()]).toEqual([O])
  expect([...(await move('rewind', { [O]: plan('Old') })).keys()].sort()).toEqual([N, O])
})

test('nothing to move when there is no plan', async () => {
  expect([...(await move('carry', {})).keys()]).toEqual([])
})

test('a skipped swap moves nothing', async ($, on) => {
  const { files } = setup(on, { id: 'O', files: { [O]: plan('Old') } })
  on('session.load', () => ({ skip: 'on hold' }))
  await start($)
  const r = await $.session.load({ messages: [{ role: 'user', content: 'Implement the plan' } as never] })
  expect(r).toEqual({ skip: 'on hold' })
  expect([...files.keys()]).toEqual([O])
})
