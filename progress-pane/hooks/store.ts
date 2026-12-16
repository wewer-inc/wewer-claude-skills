import type { EngineInterface } from 'claude-code'

import type { Progress } from '../types'

// Plans live one per session, at <config root>/progress/sessions/<id>.json.

// The Claude config folder: CLAUDE_CONFIG_DIR, else ~/.claude. (The engine's
// session.info().configRoot is the project settings folder, not this.)
export async function configRoot($: EngineInterface): Promise<string> {
  const dir = (await $.env.get('CLAUDE_CONFIG_DIR')) || `${(await $.env.get('HOME')) || (await $.env.get('USERPROFILE')) || ''}/.claude`
  return dir.replace(/[\\/]+$/, '')
}

export function sessionsDir(root: string): string {
  return `${root}/progress/sessions`
}

export function planFile(dir: string, id: string): string {
  return `${dir}/${id}.json`
}

export async function readPlan(
  $: EngineInterface,
  file: string,
): Promise<{ progress: Progress | null; savedAt: number; isCorrupt: boolean }> {
  let savedAt: number
  let text: string
  try {
    savedAt = (await $.fs.stat(file)).mtimeMs
    text = await $.fs.read(file)
  } catch {
    return { progress: null, savedAt: 0, isCorrupt: false }
  }
  try {
    const progress = JSON.parse(text) as unknown
    if (!progress || typeof progress !== 'object' || Array.isArray(progress)) return { progress: null, savedAt, isCorrupt: true }
    return { progress: progress as Progress, savedAt, isCorrupt: false }
  } catch {
    return { progress: null, savedAt, isCorrupt: true }
  }
}
