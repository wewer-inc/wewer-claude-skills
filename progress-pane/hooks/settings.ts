import type { PluginOptions, ToolSpec } from 'claude-code'

import type { Settings } from '../types'

// The pane's three settings: userConfig fields in plugin.json, stored by
// Claude Code, which reloads the module when one changes.

const OPEN = ['always', 'plan', 'manual'] as const
export const DEFAULTS: Settings = { changes: false, system: true, open: 'always' }

export function readSettings(options: PluginOptions): Settings {
  const o = options as Record<string, unknown>
  return {
    changes: typeof o.changes === 'boolean' ? o.changes : DEFAULTS.changes,
    system: typeof o.system === 'boolean' ? o.system : DEFAULTS.system,
    open: OPEN.includes(o.open as Settings['open']) ? (o.open as Settings['open']) : DEFAULTS.open,
  }
}

// Checks a pane_settings call: the fields to set, or why not.
export function settingsUpdate(input: Record<string, unknown>): { set: [keyof Settings, boolean | string][] } | { error: string } {
  const set: [keyof Settings, boolean | string][] = []
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) continue
    if (k === 'changes' || k === 'system') {
      if (typeof v !== 'boolean') return { error: `${k} must be true or false` }
      set.push([k, v])
    } else if (k === 'open') {
      if (!OPEN.includes(v as Settings['open'])) return { error: 'open must be always, plan or manual' }
      set.push([k, v as string])
    } else return { error: `unknown setting "${k}"` }
  }
  if (!set.length) return { error: 'Name at least one setting: changes, system or open.' }
  return { set }
}

export function savedText(set: [keyof Settings, boolean | string][]): string {
  const parts = set.map(([k, v]) => `${k} ${v === true ? 'on' : v === false ? 'off' : v}`)
  return `Saved: ${parts.join(', ')}. The pane reloads with the new settings.`
}

export const SETTINGS_TOOL: ToolSpec = {
  name: 'pane_settings',
  title: 'Progress pane settings',
  isDeferred: true,
  searchHint: 'progress pane settings: changes box, system box, when the pane opens',
  description: "Turns parts of the user's progress pane on or off, or changes when it opens. Use when the user asks to change the pane.",
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      changes: { type: 'boolean', description: 'Show the changes box: files not committed and commits not pushed.' },
      system: { type: 'boolean', description: 'Show the system box: CPU, RAM, swap and disk.' },
      open: { type: 'string', enum: [...OPEN], description: 'always: every session; plan: once this session has a plan; manual: only on /progress.' },
    },
  },
}
