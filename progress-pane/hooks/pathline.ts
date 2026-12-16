// The folder line at the top of the pane: home shown as ~, and a long path
// shortened in the middle so the last folders stay whole.

const ELLIPSIS = '…'
const width = (s: string) => [...s].length

export function shortPath(cwd: string, home: string, max: number): string {
  if (max < 1) return ''
  const sep = cwd.includes('\\') ? '\\' : '/'
  const h = home.replace(/[\\/]+$/, '')
  let p = cwd
  if (h && (p === h || p.startsWith(h + sep))) p = `~${p.slice(h.length)}`
  if (width(p) <= max) return p

  // The head is ~, a drive such as C:, or empty for a path from /.
  const [head = '', ...rest] = p.split(sep)
  const folders = rest.filter(Boolean)
  const last = folders[folders.length - 1] ?? p
  let out = `${head}${sep}${ELLIPSIS}${sep}${last}`
  if (width(out) > max) {
    for (const c of [`${ELLIPSIS}${sep}${last}`, last]) if (width(c) <= max) return c
    return [...last].slice(0, max - 1).join('') + ELLIPSIS
  }
  for (let i = folders.length - 2; i >= 0; i--) {
    const next = `${head}${sep}${ELLIPSIS}${sep}${folders.slice(i).join(sep)}`
    if (width(next) > max) break
    out = next
  }
  return out
}
