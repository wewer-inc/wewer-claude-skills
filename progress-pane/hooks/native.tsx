import type { RenderElement } from 'claude-code'

import type { Checklist, Meter, Snapshot } from '../types'
import { ago, C, pct, planFacts, RAMP_LOAD, type View } from './draw'
import { shortPath } from './pathline'
import { clamp } from './system'

// The desktop app's pane, drawn with the app's own parts: its font, sizes and
// background, and text in the person's theme colors, so it follows light and
// dark mode. The pane's own colors stay for section labels, status, question
// numbers and the bars. The terminal keeps its character art (draw.tsx).

// Theme keys: the app maps them to the person's light or dark theme.
const BODY = 'text'
const MUTED = 'inactive'
const TRACK = 'subtle'
const PLAN_BAR = C.warn

const STATUS = {
  running: { icon: '●', label: 'Running', color: C.warn },
  completed: { icon: '✔', label: 'Completed', color: 'success' },
  waiting: { icon: '◆', label: 'Waiting on you', color: C.ask },
  idle: { icon: '○', label: 'Idle', color: MUTED },
} as const

// A hand-edited plan may hold control characters, C1 ones from a misread
// encoding included: a run of them reads as one space.
const clean = (s: string) => s.replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ')

export type NativeView = View & { placement?: string }
type El = { Box: any; Text: any; Progress: any }

// What the pane copies from the desktop app: its checklist, and the
// questions of any question card open now.
export type AppView = { list: Checklist | null; asked: string[] }

export function drawNative(el: El, s: Snapshot, app: AppView, view: NativeView): RenderElement {
  const { Box, Text, Progress } = el
  const p = s.progress
  const settings = view.settings
  const system = settings.system ? s.system : []
  const list = app.list
  const questions = [...app.asked, ...(p?.waiting ?? [])]
  const st = STATUS[questions.length ? 'waiting' : (p?.status ?? 'running')] ?? STATUS.running

  const label = (t: string, right?: unknown) => (
    <Box flexDirection="row" justifyContent="space-between" gap="sm">
      {[
        <Text size="footnote" weight="semibold" color={C.title}>
          {t}
        </Text>,
        ...(right ? [right] : []),
      ]}
    </Box>
  )
  const section = (key: string, rows: unknown[]) => (
    <Box key={key} flexDirection="column" gap="xs">
      {rows as never}
    </Box>
  )
  const line = (parts: [string, string, boolean?][], wrap: 'wrap' | 'truncate-end' = 'truncate-end', size?: string) => (
    <Text wrap={wrap} size={size}>
      {parts.map(([t, color, bold]) => (
        <Text color={color} weight={bold ? 'semibold' : undefined}>
          {clean(t)}
        </Text>
      ))}
    </Text>
  )

  // A level, not a task: a drawn bar, the ramp in 8 steps over a muted track.
  // Each step's share of the track is its flexGrow; the rest stays empty.
  const bar = (used: number) => {
    const step = 100 / RAMP_LOAD.length
    const fills = RAMP_LOAD.map((_, i) => Math.max(0, Math.min(1, clamp(used) * RAMP_LOAD.length - i)) * step)
    const rest = 100 - fills.reduce((a, w) => a + w, 0)
    return [
      ...fills.flatMap((w, i) => (w > 0 ? [<Box flexGrow={w} backgroundColor={RAMP_LOAD[i]} />] : [])),
      ...(rest > 0 ? [<Box flexGrow={rest} />] : []),
    ]
  }
  const meterRows = (ms: Meter[]) => {
    const lw = Math.max(4, ...ms.map(m => m.label.length)) + 1
    return ms.map(m => (
      <Box flexDirection="row" gap="sm" alignItems="center">
        <Box width={lw}>
          <Text color={MUTED} wrap="truncate-end">
            {m.label}
          </Text>
        </Box>
        <Box flexGrow={1} height={0.5} flexDirection="row" backgroundColor={TRACK}>
          {bar(m.used) as never}
        </Box>
        <Text color={BODY} tabular>
          {m.detail}
        </Text>
      </Box>
    ))
  }

  const statusText = (
    <Text size="footnote" weight="semibold" color={st.color}>
      {`${st.icon} ${st.label}`}
    </Text>
  )

  // ---- the plan -----------------------------------------------------------
  // The title is the progress bar's label, with the figure beside it; a plan
  // with nothing to count shows its title alone.
  const planHead = () => {
    const f = planFacts(p!)
    const title = clean(p!.title)
    if (f.progress === null) {
      return (
        <Text weight="semibold" color={BODY} wrap="truncate-end">
          {title}
        </Text>
      )
    }
    const figure = f.phases.length ? `${f.doneCount} of ${f.phases.length} phases` : `${f.tdone} of ${f.items.length} tasks`
    return <Progress label={title.trim() || 'Plan'} value={f.progress} valueText={`${figure} · ${pct(f.progress)}`} color={PLAN_BAR} />
  }

  // ---- widget: the minimized pane --------------------------------------------
  if (view.placement === 'widget') {
    if (p) return section('widget', [label('Plan', statusText), planHead()])
    const key = [system.find(m => m.label === 'CPU'), system.find(m => m.label === 'RAM'), s.session.find(m => m.label === 'Context')].filter(
      (m): m is Meter => !!m,
    )
    return section('widget', meterRows(key))
  }

  const out: unknown[] = []
  if (s.cwd) {
    const br = s.branch ? ` · ${s.branch}` : ''
    out.push(
      <Text size="caption" color={MUTED} wrap="truncate-end">
        {clean(shortPath(s.cwd, s.home, Math.max(20, view.cols || 44)) + br)}
      </Text>,
    )
  }

  if (p) {
    const f = planFacts(p)
    const rows: unknown[] = [label('Plan', statusText), planHead()]
    const tasksLine = () =>
      line([[`${f.tdone}/${f.items.length} tasks`, BODY, true], ...(f.cur ? ([[` · ${f.cur.id} ${f.cur.name}`, MUTED]] as [string, string][]) : [])], 'truncate-end', 'footnote')
    if (!f.phases.length && f.items.length) rows.push(tasksLine())
    let tasksShown = false
    for (const ph of f.phases) {
      const done = ph.total ? ph.done / ph.total : 0
      const active = done > 0 && done < 1
      const icon = done >= 1 ? '✓' : active ? '▶' : ''
      rows.push(
        <Box flexDirection="row" gap="sm">
          <Box width={2}>
            <Text color={active ? C.warn : MUTED}>{icon}</Text>
          </Box>
          <Box flexGrow={1} flexShrink={1}>
            <Text color={active ? BODY : MUTED} weight={active ? 'semibold' : undefined} wrap="truncate-end">
              {clean(ph.name)}
            </Text>
          </Box>
          <Text color={active ? BODY : MUTED} tabular>
            {pct(done)}
          </Text>
        </Box>,
      )
      if (active && f.items.length && !tasksShown) {
        tasksShown = true
        rows.push(<Box paddingLeft={3}>{tasksLine()}</Box>)
      }
      if (active && ph.note) rows.push(<Box paddingLeft={3}>{line([[ph.note, MUTED]], 'truncate-end', 'footnote')}</Box>)
    }
    if (p.now) rows.push(line([['Now  ', C.warn, true], [p.now, BODY]]))
    if (p.next) rows.push(line([['Next  ', C.title, true], [p.next, MUTED]]))
    for (const n of p.notes ?? []) rows.push(line([['! ', C.warn, true], [n, BODY]], 'wrap'))
    const when = [p.started ? `since ${p.started}` : '', s.savedAt ? `updated ${ago(s.savedAt, s.checkedAt)}` : ''].filter(Boolean).join(' · ')
    if (when) rows.push(line([[when, MUTED]], 'truncate-end', 'caption'))
    out.push(section('plan', rows))
  }

  // ---- the app's checklist for the current request ---------------------------
  if (list && list.items.length) {
    const done = list.items.filter(i => i.status === 'completed').length
    const rows: unknown[] = [
      label(
        'Checklist',
        <Text size="footnote" color={MUTED} tabular>
          {`${done} of ${list.items.length}`}
        </Text>,
      ),
    ]
    if (list.earlier) rows.push(line([['From before your last message', MUTED]], 'truncate-end', 'caption'))
    if (list.intro) rows.push(line([[list.intro, MUTED]], 'wrap', 'footnote'))
    for (const it of list.items) {
      const mark =
        it.status === 'completed' ? (['✓ ', MUTED, MUTED] as const) : it.status === 'in_progress' ? (['● ', C.warn, BODY] as const) : (['○ ', MUTED, BODY] as const)
      rows.push(line([[mark[0], mark[1]], [it.content, mark[2], it.status === 'in_progress']]))
    }
    out.push(section('checklist', rows))
  }

  if (p?.log?.length) {
    out.push(
      section('activity', [
        label('Activity'),
        ...p.log
          .slice(-8)
          .reverse()
          .map((l, i) => line([[l.at ? `${l.at}  ` : '', MUTED], [l.text, i === 0 ? BODY : MUTED]], 'truncate-end', 'footnote')),
      ]),
    )
  }

  if (p || app.asked.length) {
    out.push(
      section('questions', [
        label(
          'Open questions',
          questions.length ? (
            <Text size="footnote" weight="semibold" color={C.ask}>
              {`${questions.length} open`}
            </Text>
          ) : (
            <Text size="footnote" color={MUTED}>
              none
            </Text>
          ),
        ),
        ...(questions.length ? questions.map((q, i) => line([[`${i + 1}. `, C.ask, true], [q, BODY]], 'wrap')) : [line([['Nothing waiting on you', MUTED]])]),
      ]),
    )
  }

  const ch = settings.changes ? s.changes : null
  if (ch) {
    const n = (k: number, word: string) => `${k} ${word}${k === 1 ? '' : 's'}`
    const clean_ = ch.files === 0 && ch.unpushed === 0
    out.push(
      section('changes', [
        label(
          'Changes',
          clean_ ? (
            <Text size="footnote" color={MUTED}>
              clean
            </Text>
          ) : undefined,
        ),
        ...(clean_
          ? [line([['nothing to commit or push', MUTED]])]
          : [
              line([[`${n(ch.files, 'file')} changed`, BODY], [' · ', MUTED], [`+${ch.added}`, 'success'], [' ', MUTED], [`−${ch.removed}`, C.warn]]),
              line([[ch.unpushed ? `${n(ch.unpushed, 'commit')} not pushed` : 'nothing to push', ch.unpushed ? C.title : MUTED]]),
            ]),
      ]),
    )
  }

  if (s.session.length || s.cost) {
    out.push(
      section('session', [
        label(
          'Session',
          s.cost ? (
            <Text size="footnote" weight="semibold" color={C.title} tabular>
              {s.cost}
            </Text>
          ) : undefined,
        ),
        ...meterRows(s.session),
      ]),
    )
  }
  if (system.length) out.push(section('system', [label('System'), ...meterRows(system)]))

  return (
    <Box flexDirection="column" gap="md">
      {out as never}
    </Box>
  )
}
