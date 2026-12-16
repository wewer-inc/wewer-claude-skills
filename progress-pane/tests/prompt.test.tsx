import { expect, test } from 'claude-code/testing'

import { APP_CHECKLIST } from '../hooks/checklist'
import { PROGRESS, setup } from './helpers'

// The engine's own sections, standing beneath the plugin.
const BASE = [{ id: 'intro', text: 'You are Claude Code.', scope: 'shared' }]

function compose($: any, on: any, tools: string[]) {
  setup(on, { id: 'S1', surface: 'desktop' })
  on('prompt.compose', () => ({ sections: BASE }))
  return $.prompt.compose({ model: 'm', promptModel: 'm', surfaces: ['desktop'], tools, outputStyle: null, traits: [] } as never)
}

test('adds the desktop section when both tools are offered', async ($, on) => {
  const r: any = await compose($, on, ['Bash', APP_CHECKLIST, PROGRESS])
  expect(r.sections.length).toBe(2)
  const last = r.sections[r.sections.length - 1]
  expect(last.id).toBe('progress-pane:desktop')
  expect(last.scope).toBe('session')
  expect(last.text.includes(APP_CHECKLIST)).toBe(true)
  expect(last.text.includes('progress')).toBe(true)
  expect(last.text.includes('milestone')).toBe(true)
})

test("no section without the app's checklist", async ($, on) => {
  const r: any = await compose($, on, ['Bash', PROGRESS])
  expect(r.sections.map((s: any) => s.id)).toEqual(['intro'])
})

test('no section without the progress tool', async ($, on) => {
  const r: any = await compose($, on, ['Bash', APP_CHECKLIST])
  expect(r.sections.map((s: any) => s.id)).toEqual(['intro'])
})
