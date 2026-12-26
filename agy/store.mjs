// Claudy's files for agy, in ~/.claudy. Several agy sessions run at once, so each file is written by one script:
//   pet.json     looks, achievements, the last answer        (pet.mjs, stop.mjs)
//   limits.json  the days' limits and the record             (statusline.mjs)
//   tokens/      each conversation's tokens per day          (stop.mjs)
//   net.json     the friends' group, the sync, their answers (net.mjs)
//   claude.json  what Claude Code here shares                (the mod, after its /pet-agy wlacz)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import './ts.mjs'

const { agyCrab, agyFolder } = await import('../hooks/agy.ts')
const { shiftDay } = await import('../hooks/pet.ts')

export const HOME = os.homedir()
export const FOLDER = agyFolder(HOME)
const TOKEN_DAYS = 30
const DAY = /^\d{4}-\d{2}-\d{2}$/

export const file = name => path.join(FOLDER, name)

export function read(name) {
  try {
    return fs.readFileSync(file(name), 'utf8')
  } catch {
    return ''
  }
}

export function readJson(name) {
  try {
    const json = JSON.parse(read(name))
    return typeof json === 'object' && json !== null ? json : {}
  } catch {
    return {}
  }
}

/** In one step, so no reader sees half a file. */
export function write(name, text) {
  const to = file(name)
  const temporary = `${to}.${process.pid}.tmp`
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.writeFileSync(temporary, text)

  // Windows refuses for a moment while another session reads the file.
  for (let left = 5; ; left -= 1) {
    try {
      fs.renameSync(temporary, to)
      return
    } catch (error) {
      if (left === 0) {
        fs.rmSync(temporary, { force: true })
        throw error
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
    }
  }
}

/** Changes some fields of pet.json. */
export const change = fields => write('pet.json', JSON.stringify({ ...readJson('pet.json'), ...fields }))

/** All conversations' tokens by day; files with nothing recent are removed. */
export function readTokens(today) {
  const oldest = shiftDay(today, TOKEN_DAYS - 1)
  const days = {}
  let names = []

  try {
    names = fs.readdirSync(file('tokens')).filter(n => n.endsWith('.json'))
  } catch {
    // No conversation counted yet.
  }

  for (const name of names) {
    const recent = Object.entries(readJson(`tokens/${name}`)).filter(([day, used]) => DAY.test(day) && day >= oldest && typeof used === 'number')

    if (recent.length === 0) {
      fs.rmSync(file(`tokens/${name}`), { force: true })
    }

    for (const [day, used] of recent) {
      days[day] = { used: (days[day]?.used ?? 0) + used, cache: 0 }
    }
  }

  return days
}

export const crabNow = today =>
  agyCrab({ pet: read('pet.json'), limits: read('limits.json'), claude: read('claude.json'), tokens: readTokens(today), remote: readJson('net.json').remote ?? {} }, today)
