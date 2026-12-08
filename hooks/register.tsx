import type { Register, EngineInterface } from 'claude-code'

// ClaudeWindows — /window: a layout picker with ASCII previews, right in the terminal.
// Arranging runs locally with no model call; only "New layout" asks Haiku once.
// https://github.com/ninodinoo/ClaudeWindows

type Rect = [number, number, number, number] // x, y, w, h as fractions 0..1
type Layout = { id: string; name: string; hint: string; front: boolean; custom?: boolean; rects: (n: number) => Rect[] }
type Saved = { id: string; name: string; desc: string; front: boolean; slots: Rect[] }

const PANE = 'window-picker'

const grid = (n: number, cols: number): Rect[] => {
  const rows = Math.ceil(n / cols)
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols)
    const inRow = row === rows - 1 ? n - row * cols : cols
    return [(i - row * cols) / inRow, row / rows, 1 / inRow, 1 / rows] as Rect
  })
}

const BUILTIN: Layout[] = [
  { id: 'grid', name: 'Grid', hint: 'evenly tiled', front: false,
    rects: n => grid(n, n <= 3 ? n : Math.ceil(Math.sqrt(n))) },
  { id: 'focus', name: 'Focus', hint: 'active window large', front: true,
    rects: n => n === 1 ? [[0, 0, 1, 1]] : [[0, 0, 0.6, 1] as Rect].concat(
      Array.from({ length: n - 1 }, (_, i) => [0.6, i / (n - 1), 0.4, 1 / (n - 1)] as Rect)) },
  { id: 'columns', name: 'Columns', hint: 'all side by side', front: false, rects: n => grid(n, n) },
  { id: 'rows', name: 'Rows', hint: 'all stacked vertically', front: false, rects: n => grid(n, 1) },
  { id: 'stack', name: 'Stack', hint: 'cascaded, overlapping', front: false,
    rects: n => { const d = n > 1 ? Math.min(0.1, 0.4 / (n - 1)) : 0
      return Array.from({ length: n }, (_, i) => [i * d, i * d * 1.5, 0.6, 0.6] as Rect) } },
]

const fromSaved = (s: Saved): Layout => ({
  id: s.id, name: s.name, hint: s.desc, front: s.front, custom: true,
  rects: n => Array.from({ length: n }, (_, i) => s.slots[Math.min(i, s.slots.length - 1)] ?? [0, 0, 1, 1] as Rect),
})

// ASCII preview: every window as a box with its number.
const CW = 26, CH = 8
const preview = (rects: Rect[]): string => {
  const g = Array.from({ length: CH }, () => Array(CW).fill(' '))
  rects.forEach(([x, y, w, h], i) => {
    const x0 = Math.round(x * CW), x1 = Math.max(x0 + 2, Math.round((x + w) * CW) - 1)
    const y0 = Math.round(y * CH), y1 = Math.max(y0 + 1, Math.round((y + h) * CH) - 1)
    for (let r = y0; r <= Math.min(y1, CH - 1); r++)
      for (let c = x0; c <= Math.min(x1, CW - 1); c++) {
        const top = r === y0, bot = r === y1, left = c === x0, right = c === x1
        const line = g[r]
        if (line) line[c] = top && left ? '┌' : top && right ? '┐' : bot && left ? '└' : bot && right ? '┘'
          : top || bot ? '─' : left || right ? '│' : ' '
      }
    const label = String(i + 1)
    const cr = Math.min(CH - 1, Math.floor((y0 + y1) / 2)), cc = Math.min(CW - 1, Math.floor((x0 + x1) / 2))
    g[cr > y0 && cr < y1 ? cr : y0][cc] = label
  })
  return g.map(r => r.join('')).join('\n')
}

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['name', 'front', 'slots'],
  properties: {
    name: { type: 'string' },
    front: { type: 'boolean' },
    slots: { type: 'array', items: { type: 'object', additionalProperties: false,
      required: ['x', 'y', 'w', 'h'],
      properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } } } },
  },
}

let count = 0
let status = ''
let busy = false
let sel = 0            // highlighted layout
let focused = ''       // key of the element holding focus
let perRow = 3         // cards per row (for ↑/↓)
let ids: string[] = []

async function loadSaved($: EngineInterface): Promise<Saved[]> {
  return ((await $.store.get('layouts')) as Saved[] | undefined) ?? []
}

function redraw($: EngineInterface) {
  $.ui.invalidate('ui.render')
}

// The bundled script, found through the plugin's own folder.
async function script($: EngineInterface): Promise<string> {
  const env = await $.process.hookEnv()
  return `${env.CLAUDE_PLUGIN_ROOT}/scripts/window`
}

async function openPicker($: EngineInterface) {
  const r = await $.process.run([await script($), 'count'], { timeoutMs: 15000 })
  count = parseInt(r.stdout.trim(), 10) || 0
  status = ''
  sel = 0
  await $.ui.open({ id: PANE, title: 'Arrange windows', focus: true, closeOnEscape: true })
  redraw($)
}

async function apply($: EngineInterface, l: Layout, n: number) {
  status = `Arranging: ${l.name} …`; redraw($)
  const spec = JSON.stringify({ f: l.front, r: l.rects(n) })
  const r = await $.process.run([await script($), 'rects', spec], { timeoutMs: 30000 })
  const out = (r.stdout || r.stderr).trim()
  await $.ui.close({ id: PANE })
  $.ui.toast(r.exitCode === 0 ? `${l.name}: ${out}` : `Error: ${out}`)
}

async function remove($: EngineInterface, id: string) {
  await $.store.set('layouts', (await loadSaved($)).filter(s => s.id !== id))
  status = 'Layout deleted.'; redraw($)
}

async function create($: EngineInterface, desc: string, n: number) {
  if (!desc.trim() || busy) return
  busy = true; status = 'Creating layout …'; redraw($)
  const prompt = `Create a window layout for a Mac screen from this description: "${desc}".
Give each window as a slot with x, y (top left), w, h as fractions from 0 to 1. Slots must not overlap unless the description asks for it, and should fill the screen. Order the slots so the most important comes first.
If the description names no number of windows, plan for ${n} windows.
front = true if the first slot is meant for the currently active window (e.g. "one big"), else false.
name: a short name in the language of the description, at most 18 characters.`
  try {
    const r = await $.model.complete({ model: 'haiku', prompt, schema: SCHEMA, maxTokens: 800 })
    if (!r.isAnswered) throw new Error(r.reason)
    const o = JSON.parse(r.text)
    const c = (v: unknown) => Math.min(1, Math.max(0, Number(v) || 0))
    const slots: Rect[] = (o.slots || []).map((s: { x: number; y: number; w: number; h: number }) => [c(s.x), c(s.y), c(s.w), c(s.h)] as Rect)
      .filter((s: Rect) => s[2] > 0.02 && s[3] > 0.02)
    if (!slots.length) throw new Error('no windows found in the reply')
    const saved: Saved = { id: `c${Date.now()}`, name: String(o.name || desc).slice(0, 24), desc, front: !!o.front, slots }
    await $.store.set('layouts', [...(await loadSaved($)), saved])
    status = `Saved: ${saved.name}. You can pick it from the list now.`
  } catch (err) {
    status = `Could not create a layout: ${err instanceof Error ? err.message : String(err)}`
  }
  busy = false; redraw($)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'window', description: 'Arrange your Terminal windows: pick a layout with a preview, or describe a new one' })
    return next(e)
  })

  on('command.run', { command: 'window' }, async $ => {
    await openPicker($)
    return { text: 'Window picker open (Esc closes).', isTextDisplayOnly: true }
  })

  // Track focus so the highlight follows Tab and clicks too.
  on('ui.focus', { requestId: PANE }, async ($, e, next) => {
    focused = e.element ?? ''
    const i = ids.indexOf(focused)
    if (i >= 0 && i !== sel) { sel = i; $.ui.invalidate('ui.render') }
    return next(e)
  })

  // Arrow keys move the highlight between layout cards; Enter presses the highlighted one.
  on('ui.key', { requestId: PANE }, async ($, e, next) => {
    const k = e.key
    if (!['left', 'right', 'up', 'down'].includes(k) || e.ctrl || e.meta || e.shift) return next(e)
    const onCard = focused.startsWith('l:') || focused === ''
    if (!onCard) {
      if (k !== 'up') return next(e)                 // in the text field ←/→ edit the text
    } else if (k === 'left') sel = Math.max(0, sel - 1)
    else if (k === 'right') sel = Math.min(ids.length - 1, sel + 1)
    else if (k === 'up') sel = Math.max(0, sel - perRow)
    else if (k === 'down') {
      if (sel + perRow > ids.length - 1 && Math.floor(sel / perRow) === Math.floor((ids.length - 1) / perRow)) {
        void $.ui.focus({ requestId: PANE, key: 'new' })
        return {}
      }
      sel = Math.min(ids.length - 1, sel + perRow)
    }
    void $.ui.focus({ requestId: PANE, key: ids[sel] })
    $.ui.invalidate('ui.render')
    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const n = Math.max(1, count)
    const seen = new Set<string>()
    const layouts = [...BUILTIN, ...(await loadSaved($)).map(fromSaved)].filter(l => {
      const k = JSON.stringify(l.rects(n)) + l.front   // show identical arrangements once
      if (!l.custom && seen.has(k)) return false
      seen.add(k); return true
    })
    ids = layouts.map(l => `l:${l.id}`)
    sel = Math.min(sel, ids.length - 1)
    perRow = Math.max(1, Math.floor(((e.viewport?.columns ?? 80) - 2) / (CW + 6)))

    return (
      <Box flexDirection="column" paddingX={1}>
        <Text>
          <Text bold>{count} {count === 1 ? 'window' : 'windows'}</Text>
          <Text dimColor>  ·  ←↑→↓ choose · Enter arrange · ↓ at the end: new layout · Esc close</Text>
        </Text>
        <Box flexDirection="row" flexWrap="wrap" columnGap={2} rowGap={1} marginTop={1}>
          {layouts.map((l, i) => (
            <Button key={`l:${l.id}`} plain autoFocus={i === sel ? true : undefined} onPress={() => apply($, l, n)}>
              <Box flexDirection="column" width={CW + 4} paddingX={0}
                borderStyle="round" borderColor={i === sel ? 'cyan' : 'gray'}>
                <Text bold color={i === sel ? 'cyan' : undefined}>{i === sel ? '▶ ' : '  '}{l.name}{l.custom ? ' ★' : ''}</Text>
                <Text dimColor>{l.hint.slice(0, CW)}</Text>
                <Text>{preview(l.rects(n))}</Text>
              </Box>
            </Button>
          ))}
        </Box>
        {layouts.some(l => l.custom) && (
          <Box flexDirection="row" flexWrap="wrap" columnGap={1} marginTop={1}>
            <Text dimColor>Delete your own:</Text>
            {layouts.filter(l => l.custom).map(l => (
              <Button key={`d:${l.id}`} dimColor onPress={() => remove($, l.id)}>{`✕ ${l.name}`}</Button>
            ))}
          </Box>
        )}
        <Box marginTop={1}>
          <Input key="new" label="New layout: " submitLabel="save"
            placeholder="e.g. one big on the left, two stacked on the right" onSubmit={v => create($, v, n)} />
        </Box>
        {status ? <Text color="yellow">{status}</Text> : null}
      </Box>
    )
  })
}
