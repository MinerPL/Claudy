// The crab in the AntiGravity terminal (`agy`): its status line runs agy/statusline.mjs, and `/pet` there
// is answered by agy/pet.mjs. Pure: the picture, the texts, agy's settings and plugin. No `$`, no Node.

import type { Activity, PetData, Reaction } from '../types'
import { ACTIVITY_TEXT, characterOf, clean, colorCommand, dayKey, mood, parseCharacter, skinCommand, streakInfo, wornSkin } from './pet.js'
import { WIDTH, crabPixels, klaudiaPixels, klaudiaPlacement } from './pixel.js'

/** What the script needs beside itself, in the same folders as here. */
export const AGY_FILES = ['agy/statusline.mjs', 'agy/pet.mjs', 'agy/ts.mjs', 'hooks/agy.ts', 'hooks/pet.ts', 'hooks/pixel.ts', 'hooks/klaudia.ts', 'hooks/raster.ts'] as const

export const agySettings = (home: string): string => `${home}/.gemini/antigravity-cli/settings.json`
export const agyFolder = (home: string): string => `${home}/.claudy`

// ---- agy's settings ----

const SCRIPT = '.claudy/agy/statusline.mjs'

export function agyCommand(folder: string, script = 'statusline.mjs'): string {
  const path = `${folder}/agy/${script}`.replace(/\\/g, '/')

  return /\s/.test(path) ? `node "${path}"` : `node ${path}`
}

export type SettingsEdit = { text?: string; error?: string }

function parseSettings(text: string): Record<string, unknown> | undefined {
  try {
    const json: unknown = text.trim() === '' ? {} : JSON.parse(text)

    return typeof json === 'object' && json !== null && !Array.isArray(json) ? (json as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

const commandOf = (settings: Record<string, unknown>): string => {
  const line = settings.statusLine as { command?: unknown } | null | undefined

  return typeof line?.command === 'string' ? line.command : ''
}

const UNREADABLE = 'Nie umiem odczytać ustawień agy (settings.json), więc niczego w nich nie zmieniam.'

/** The settings with the crab's status line; someone else's status line is never replaced. */
export function addStatusLine(text: string, command: string): SettingsEdit {
  const settings = parseSettings(text)

  if (settings === undefined) {
    return { error: UNREADABLE }
  }

  const present = commandOf(settings)

  if (present !== '' && !present.includes(SCRIPT)) {
    return { error: 'agy ma już własny pasek statusu, więc go nie nadpisuję. Usuń go w agy (/statusline delete) i spróbuj ponownie.' }
  }

  return { text: `${JSON.stringify({ ...settings, statusLine: { type: 'command', command, stack_with_default: true } }, null, 2)}\n` }
}

/** The settings without the crab's status line; no text when there is nothing of ours in them. */
export function removeStatusLine(text: string): SettingsEdit {
  const settings = parseSettings(text)

  if (settings === undefined) {
    return { error: UNREADABLE }
  }

  if (!commandOf(settings).includes(SCRIPT)) {
    return {}
  }

  const { statusLine: _ours, ...rest } = settings

  return { text: `${JSON.stringify(rest, null, 2)}\n` }
}

/** The script is TypeScript run by Node itself: 22.18, or 23.6 and up. */
export function canNodeRun(version: string): boolean {
  const [, major = '0', minor = '0'] = /^v?(\d+)\.(\d+)/.exec(version.trim()) ?? []
  const [a, b] = [Number(major), Number(minor)]

  return a > 23 || (a === 23 && b >= 6) || (a === 22 && b >= 18)
}

// ---- crab.json: the crab both sides share ----

/**
 * What the crab outside Claude needs to know: its looks and the limit history its streak is counted from.
 * `changed`: the looks were picked in agy and Claude has not taken them over yet. `lovedAt`: last petted in agy.
 * `say`, `saidAt`: what the crab says about the last `/pet` in agy.
 */
export const crabFile = (data: PetData, marks: { changed?: boolean; lovedAt?: number; say?: string; saidAt?: number } = {}): string => {
  const { limits, skin, best, color, character, test } = data

  return JSON.stringify({ limits, skin, best, color, character, test, ...marks })
}

export type CrabFile = { data: PetData; changed: boolean; lovedAt: number; say: string; saidAt: number }

export function parseCrab(text: string): CrabFile {
  let raw: { changed?: unknown; lovedAt?: unknown; say?: unknown; saidAt?: unknown } | null = null

  try {
    raw = JSON.parse(text)
  } catch {
    // Missing or half-written: a plain crab.
  }

  return {
    data: clean(raw),
    changed: raw?.changed === true,
    lovedAt: isNumber(raw?.lovedAt) ? raw.lovedAt : 0,
    say: typeof raw?.say === 'string' ? raw.say : '',
    saidAt: isNumber(raw?.saidAt) ? raw.saidAt : 0,
  }
}

export const isSameLook = (a: PetData, b: PetData): boolean => a.skin === b.skin && a.color === b.color && characterOf(a) === characterOf(b)

/** `data` wearing what `look` wears. */
export function wearLook(data: PetData, look: PetData): PetData {
  const { color: _color, character: _character, ...rest } = data

  return clean({ ...rest, skin: look.skin, color: look.color, character: look.character })
}

// ---- `/pet` in agy ----

export const agyPlugin = (home: string): string => `${home}/.gemini/config/plugins/claudy`

/**
 * The commands in agy's `/` menu. The menu completes names alone, not the words after them,
 * so what is picked most has a name of its own; `does` is the same thing said as `/pet …`.
 */
export const AGY_COMMANDS: readonly { name: string; does: string; hint: string }[] = [
  { name: 'pet', does: '', hint: 'Krab: seria i lista komend' },
  { name: 'pet-skin', does: 'skin', hint: 'Skiny kraba: lista, a z nazwą zmiana' },
  { name: 'pet-kolor', does: 'kolor', hint: 'Kolory kraba: lista, a z nazwą zmiana' },
  { name: 'pet-klaudia', does: 'postac klaudia', hint: 'Klaudia zamiast kraba' },
  { name: 'pet-krab', does: 'postac krab', hint: 'Krab zamiast Klaudii' },
  { name: 'pet-poglaszcz', does: 'poglaszcz', hint: 'Pogłaszcz kraba' },
]

// A skill gives the command its name; the hook answers it before the model runs, so the model need not know it.
const skillFile = ({ name, hint }: { name: string; hint: string }): string => `---
name: ${name}
description: ${JSON.stringify(hint)}
disable-model-invocation: true
---

# ${name}

Claudy's own hook answers this command before the model is called. If you are reading this, the hook did not run:
say only that Claudy's hook is not working and that \`/pet-agy wlacz\` in Claude Code reinstalls it. Run nothing.
`

/** The plugin that gives agy the `/pet` commands: a skill for each name, and the hook that answers them. */
export const agyPluginFiles = (folder: string): Record<string, string> => ({
  'plugin.json': `${JSON.stringify({ name: 'claudy', repository: 'https://github.com/PiotrekPWP25/Claudy' }, null, 2)}\n`,
  'hooks.json': `${JSON.stringify({ pet: { PreInvocation: [{ type: 'command', command: agyCommand(folder, 'pet.mjs'), timeout: 5 }] } }, null, 2)}\n`,
  ...Object.fromEntries(AGY_COMMANDS.map(c => [`skills/${c.name}/SKILL.md`, skillFile(c)])),
})

const HELP = '/pet skin [nazwa] · /pet kolor [nazwa] · /pet postac krab|klaudia · /pet poglaszcz'

/** Answers `/pet …` typed in agy: the text, and the crab's new looks when they change. */
export function agyPet(data: PetData, input: string, today: string): { text: string; data?: PetData; isPetted?: boolean } {
  const [command = '', ...words] = input.trim().toLowerCase().split(/\s+/)
  const known = AGY_COMMANDS.find(c => c.name === command.replace(/^\/(claudy:)?/, ''))
  const [verb = '', ...rest] = [...(known?.does.split(' ') ?? []), ...words].filter(w => w !== '')
  const word = rest.join(' ')

  if (known === undefined) {
    return { text: `${command} to komenda z Claude Code. W agy działa: ${HELP}` }
  }

  switch (verb) {
    case '': {
      const { streak, freezes } = streakInfo(data, today)
      const name = characterOf(data) === 'klaudia' ? '🎀 Klaudia' : '🦀 Krab'

      return { text: `${name}, skin ${wornSkin(data).name}\n🔥 Seria: ${streak} (rekord ${data.best}) · ❄️ ${freezes}\n${HELP}` }
    }
    case 'skin':
    case 'skiny':
    case 'skins':
    case 'garderoba': {
      const { text, wear } = skinCommand(data, word)

      return wear === undefined ? { text } : { text, data: { ...data, skin: wear } }
    }
    case 'kolor':
    case 'kolory':
    case 'color':
    case 'colour': {
      const { text, set } = colorCommand(data, word)

      return set === undefined ? { text } : { text, data: { ...data, color: set ?? undefined } }
    }
    case 'postac':
    case 'postać':
    case 'character': {
      const who = parseCharacter(word)

      return who === undefined ? { text: 'Postać: /pet postac krab · /pet postac klaudia' } : { text: who === 'klaudia' ? '🎀 Klaudia przejmuje terminal.' : '🦀 Krab wraca.', data: { ...data, character: who } }
    }
    case 'poglaszcz':
    case 'pogłaszcz':
      return { text: characterOf(data) === 'klaudia' ? '🎀 „N-nie głaszcz mnie po głowie!”' : '🦀🥰 Krab mruczy z zadowolenia.', isPetted: true }
    default:
      return { text: `Tego w agy nie ma. ${HELP}\nOkienko, ranking i synchronizacja są w Claude Code.` }
  }
}

/**
 * The hook's answer, for the conversation; the turn ends there. An `errorMessage`, though it is no error:
 * of what a hook may add, agy's terminal (1.6.4) draws only this and `userMessage`, which would go to the model.
 */
export const agyAnswer = (text: string): string =>
  JSON.stringify({ injectSteps: [{ errorMessage: { userMessage: text.replace(/\n/g, '  \n') } }], terminationBehavior: 'terminate' })

/** The same said by the crab: a list stays in the conversation, so the status line keeps its height. */
export const crabSays = (text: string): string => (text.includes('\n') ? '👆 Odpowiedź jest w rozmowie' : text)

// ---- what agy says ----

/** The part of agy's status line input the crab looks at. The rest (the account's email, paths, titles) is not read. */
export type AgyStatus = {
  agent_state?: unknown
  cycle_mode?: unknown
  tool_confirmation_pending?: unknown
  terminal_width?: unknown
  context_window?: { used_percentage?: unknown } | null
  quota?: Record<string, { remaining_fraction?: unknown; disabled?: unknown } | null> | null
}

export function agyDoing(status: AgyStatus): { activity: Activity; reaction: Reaction; text: string } {
  const isPlan = status.cycle_mode === 'plan'

  if (status.tool_confirmation_pending === true) {
    return { activity: 'idle', reaction: 'none', text: '✋ Czeka na Twoją zgodę' }
  }

  switch (status.agent_state) {
    case 'working':
      return isPlan ? { activity: 'planning', reaction: 'none', text: ACTIVITY_TEXT.planning } : { activity: 'thinking', reaction: 'none', text: ACTIVITY_TEXT.thinking }
    case 'tool_use':
      return { activity: 'coding', reaction: 'none', text: '💻 Używa narzędzia…' }
    case 'reviewing':
      return { activity: 'planning', reaction: 'none', text: '📋 Sprawdza…' }
    case 'error':
      return { activity: 'idle', reaction: 'oops', text: '💢 Coś nie wyszło' }
    default:
      return { activity: 'idle', reaction: 'none', text: '💤 Odpoczywa' }
  }
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/** The share left of the tightest limit, 0-100. */
export function quotaLeft(status: AgyStatus): number | undefined {
  const left = Object.values(status.quota ?? {})
    .filter(q => q?.disabled !== true)
    .map(q => q?.remaining_fraction)
    .filter(isNumber)

  return left.length > 0 ? Math.round(Math.min(...left) * 100) : undefined
}

// ---- the picture ----

type Picture = { px: Int32Array; width: number; height: number }

const NONE = -1

const firstRow = ({ px, width }: Picture): number => {
  const at = px.findIndex(c => c !== NONE)

  return at < 0 ? 0 : Math.floor(at / width / 2) * 2
}

function cut({ px, width, height }: Picture, from: number, to = height): Picture {
  return { px: px.slice(from * width, to * width), width, height: to - from }
}

const KLAUDIA_COLUMNS = 40
/** Klaudia is drawn down to here, in her own units: the whole of her would fill the terminal. */
const KLAUDIA_CUT = 6.4

/** The character without the empty rows above; as tall whatever it is doing, so the prompt does not jump. */
export function agyPicture(data: PetData, today: string, activity: Activity, reaction: Reaction, frame: number): Picture {
  const skin = wornSkin(data)
  const feeling = mood(data, today)

  if (characterOf(data) === 'klaudia') {
    const at = klaudiaPlacement(skin, KLAUDIA_COLUMNS, 1)
    const { px, width, height } = klaudiaPixels(skin, feeling, activity, frame, reaction, KLAUDIA_COLUMNS, 1)

    return cut({ px, width, height }, 0, Math.ceil((at.oy + KLAUDIA_CUT * at.scale) / 2) * 2)
  }

  // Thinking has a bubble high above the crab: the text says it instead.
  // The top is the hat's or the eyes' highest frame; a taller whiteboard loses its edge.
  const crab = (doing: Activity, react: Reaction, at = frame): Picture => {
    const px = crabPixels(skin, feeling, doing, at, react)

    return { px, width: WIDTH, height: px.length / WIDTH }
  }
  const top = Math.min(...[0, 1].map(at => firstRow(crab('idle', 'none', at))), firstRow(crab('coding', 'none', 0)))

  return cut(crab(activity === 'thinking' ? 'idle' : activity, reaction), top)
}

const RESET = '\u001b[0m'
const color = (layer: 38 | 48, c: number) => `\u001b[${layer};2;${(c >> 16) & 255};${(c >> 8) & 255};${c & 255}m`

/** Two pixels to a character, as lines of terminal colors. */
export function toAnsi({ px, width, height }: Picture): string[] {
  const lines: string[] = []

  for (let y = 0; y < height; y += 2) {
    // The reset in front keeps the line's leading spaces from being trimmed.
    let line = RESET

    for (let x = 0; x < width; x += 1) {
      const top = px[y * width + x] ?? NONE
      const bottom = px[(y + 1) * width + x] ?? NONE

      if (top === NONE && bottom === NONE) {
        line += `${RESET} `
      } else if (top === NONE) {
        line += `${RESET}${color(38, bottom)}▄`
      } else {
        line += `${RESET}${color(38, top)}${bottom === NONE ? '' : color(48, bottom)}▀`
      }
    }

    lines.push(line + RESET)
  }

  return lines
}

/** How long the hearts stay after `/pet poglaszcz`. */
const LOVE_MS = 8000

/** An answer goes with the first redraw after this; until agy redraws, it stays. */
const SAY_MS = 30_000

/** Breaks lines at spaces to fit `width`. */
function wrap(text: string, width: number): string[] {
  return text.split('\n').flatMap(line => {
    const out: string[] = []
    let row = ''

    for (const word of line.split(' ')) {
      if (row !== '' && row.length + 1 + word.length > width) {
        out.push(row)
        row = word
      } else {
        row = row === '' ? word : `${row} ${word}`
      }
    }

    return row === '' ? out : [...out, row]
  })
}

/** The whole status line: the character with the text beside it, or the text alone in a narrow terminal. */
export function agyLines({ data, lovedAt, say, saidAt }: Omit<CrabFile, 'changed'>, status: AgyStatus, now: number): string[] {
  const today = dayKey(now)
  const { activity, reaction: seen, text } = agyDoing(status)
  const isSaying = say !== '' && now - saidAt < SAY_MS && activity === 'idle' && status.tool_confirmation_pending !== true
  // The answer to `/pet` ends its turn as an error for agy; to the crab it is none.
  const calm = isSaying ? 'none' : seen
  const reaction: Reaction = calm === 'none' && now - lovedAt < LOVE_MS ? 'love' : calm
  const { streak, freezes } = streakInfo(data, today)
  const used = status.context_window?.used_percentage
  const left = quotaLeft(status)
  const picture = agyPicture(data, today, activity, reaction, Math.floor(now / 350))
  const columns = isNumber(status.terminal_width) ? status.terminal_width : 80
  const words = [
    ...(isSaying ? wrap(say, Math.max(26, columns - picture.width - 4)) : [text]),
    `🔥 Seria: ${streak} ${streak === 1 ? 'dzień' : 'dni'}${freezes > 0 ? ` · ❄️ ${freezes}` : ''}`,
    ...(isNumber(used) ? [`Kontekst: ${Math.round(used)}%`] : []),
    ...(left !== undefined ? [`Limit agy: zostało ${left}%`] : []),
  ]

  if (columns < picture.width + 30) {
    return isSaying ? wrap(say, Math.max(20, columns - 2)) : [words.slice(0, 2).join(' · ')]
  }

  const rows = toAnsi(picture)
  const from = Math.max(0, Math.floor((rows.length - words.length) / 2))

  return rows.map((row, i) => (words[i - from] === undefined ? row : `${row}  ${words[i - from]}`))
}
