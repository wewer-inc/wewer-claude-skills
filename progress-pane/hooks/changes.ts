import type { EngineInterface, VcsDiffResult, VcsStatusResult } from 'claude-code'

import type { Changes } from '../types'

// The changes box: files not committed and commits not pushed. The engine
// answers, through vcs.status and vcs.diff, only for the trusted workspace's
// repository; the pane never runs git itself, so a repository's own config
// can't make it run anything.

// Null when the engine can't say (no repository, not trusted, git missing).
export function toChanges(status: VcsStatusResult, diff: VcsDiffResult): Changes | null {
  if (!status.changes) return null
  let added = 0
  let removed = 0
  for (const f of diff.files ?? []) {
    added += f.added
    removed += f.removed
  }
  return { files: status.changes.length, added, removed, unpushed: status.unpublished }
}

const UNKNOWN_DIFF: VcsDiffResult = { unknown: null }

// One refresh at a time: a call while one runs gets that one's answer.
let inflight: Promise<Changes | null> | null = null

export function sampleChanges($: EngineInterface, cwd: string): Promise<Changes | null> {
  inflight ??= (async () => {
    try {
      const wc = await $.vcs.detect({ path: cwd })
      if (!wc) return null
      const status = await $.vcs.status({ path: wc.root, vcs: wc.vcs })
      if (!status.changes) return null
      // No commit yet, or a system with no diff: lines count as 0.
      const diff = await $.vcs.diff({ path: wc.root, vcs: wc.vcs, base: 'head', isStatOnly: true }).catch(() => UNKNOWN_DIFF)
      return toChanges(status, diff)
    } catch {
      return null
    } finally {
      inflight = null
    }
  })()
  return inflight
}
