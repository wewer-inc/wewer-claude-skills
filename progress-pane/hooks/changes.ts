import type { EngineInterface } from 'claude-code'

import type { Changes } from '../types'

// The changes box: files not committed and commits not pushed, from git.

export function parseChanges(porcelain: string, numstat: string, unpushed: string): Changes {
  const files = porcelain.split('\n').filter(l => /^[12u?] /.test(l)).length
  let added = 0
  let removed = 0
  for (const l of numstat.split('\n')) {
    const [a = '', r = ''] = l.split('\t')
    if (/^\d+$/.test(a)) added += Number(a)
    if (/^\d+$/.test(r)) removed += Number(r)
  }
  const n = Number(unpushed.trim())
  return { files, added, removed, unpushed: Number.isFinite(n) && n > 0 ? n : 0 }
}

const GIT_TIMEOUT = 2000

async function git($: EngineInterface, cwd: string, args: string[]): Promise<string | null> {
  try {
    const r = await $.process.run(['git', '-C', cwd, ...args], { timeoutMs: GIT_TIMEOUT })
    return r.exitCode === 0 ? r.stdout : null
  } catch {
    return null
  }
}

// One git refresh at a time: a call while one runs gets that one's answer.
let inflight: Promise<Changes | null> | null = null

// Null when git is missing, the folder is no repository, or status fails.
export function sampleChanges($: EngineInterface, cwd: string): Promise<Changes | null> {
  inflight ??= (async () => {
    try {
      const status = await git($, cwd, ['status', '--porcelain=v2'])
      if (status === null) return null
      const [numstat, unpushed] = await Promise.all([
        git($, cwd, ['diff', 'HEAD', '--numstat']),
        git($, cwd, ['rev-list', '--count', 'HEAD', '--not', '--remotes']),
      ])
      return parseChanges(status, numstat ?? '', unpushed ?? '')
    } finally {
      inflight = null
    }
  })()
  return inflight
}
