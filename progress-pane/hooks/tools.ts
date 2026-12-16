import type { ToolSpec } from 'claude-code'

// The tool the model calls to keep this session's plan current. The pane
// answers it itself at tool.call (matched as mcp__progress-pane__progress),
// so it never asks for permission.

const str = { type: 'string' }
const strList = { type: 'array', items: str }
const oneOrMany = { anyOf: [str, strList] }
const taskStatus = { type: 'string', enum: ['done', 'active', 'todo'] }

export const PROGRESS_TOOL: ToolSpec = {
  name: 'progress',
  title: 'Progress',
  isDeferred: false,
  whenToUse: 'Multi-step work in this session: create the plan when it starts and update it at each milestone.',
  description: `Keeps the user's progress pane current. The pane sits beside the chat and shows this session's plan: its phases, the active task, what is happening now and next, recent milestones and the questions waiting on the user.

Call it as soon as multi-step work starts (a plan, phases, a long build), then at every milestone without being asked: a task starts or finishes, a commit lands (a background agent's too), a review comes back, a push or deploy, a new question for the user, or one answered.

- Send only what changed. \`phase\` and \`task\` patch one item by name or id; \`ask\` adds a question and \`answered\` removes one; \`log\` adds a milestone. \`phases\`, \`tasks\`, \`waiting\` and \`notes\` replace what is stored.
- Never send times or dates; the pane adds them.
- Keep \`now\` and each question to one short line.
- Set \`status\` to \`completed\` when the work is done and \`idle\` when nothing is in progress.
- Starting unrelated work? Send \`reset: true\` with a new \`title\`.
- Unsure what the plan holds, for example after a compaction? Call with no fields to read it.

This tool replaces any older instruction to write progress JSON files yourself.`,
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      title: { ...str, description: 'Short name of the work.' },
      status: { type: 'string', enum: ['running', 'completed', 'idle'] },
      phases: {
        type: 'array',
        description: 'Every phase, replacing the stored list.',
        items: {
          type: 'object',
          required: ['name', 'done', 'total'],
          properties: { name: str, weight: { type: 'number' }, done: { type: 'number' }, total: { type: 'number' }, note: str },
        },
      },
      tasks: {
        type: 'object',
        description: 'The current phase\'s tasks, replacing the stored list.',
        required: ['items'],
        properties: {
          heading: str,
          items: { type: 'array', items: { type: 'object', required: ['id', 'name'], properties: { id: str, name: str, status: taskStatus } } },
        },
      },
      now: { ...str, description: 'One line: what is happening right now.' },
      next: { ...str, description: 'One line: what comes after it.' },
      notes: { ...strList, description: 'Standing caveats, replacing the stored list.' },
      waiting: { ...strList, description: 'Open questions for the user, replacing the stored list.' },
      phase: {
        type: 'array',
        description: 'Patches to phases, matched by name.',
        items: { type: 'object', required: ['name'], properties: { name: str, done: { type: 'number' }, total: { type: 'number' }, note: str } },
      },
      task: {
        type: 'array',
        description: 'Patches to tasks, matched by id. A new id needs a name.',
        items: { type: 'object', required: ['id'], properties: { id: str, status: taskStatus, name: str } },
      },
      ask: { ...oneOrMany, description: 'Questions to add for the user.' },
      answered: {
        anyOf: [str, { type: 'number' }, { type: 'array', items: { anyOf: [str, { type: 'number' }] } }],
        description: 'Questions now answered: their text or their 1-based number.',
      },
      log: { ...oneOrMany, description: 'Milestones to add to the activity log.' },
      reset: { type: 'boolean', description: 'Start a new plan from scratch.' },
    },
  },
}

// In the desktop app, which keeps its own task list, this tells Claude what
// each one is for, so the pane's plan holds what the app's list does not.
export const desktopSection = (checklistTool: string, progressTool: string) =>
  ({
    id: 'progress-pane:desktop',
    scope: 'session',
    text: `# Progress pane and the app's task list
The progress pane beside the chat and the app's task list (\`${checklistTool}\`) have separate jobs. Keep the task list for the steps of the current request, as the app asks. Use \`${progressTool}\` for work that spans several requests: its phases, what comes next and the questions waiting on the user, updated at milestones, not at every step. A request finished in one turn needs no pane plan.`,
  }) as const
