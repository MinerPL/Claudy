// `/pet` in the AntiGravity terminal: a PreInvocation hook, run before every model call.
// Anything but a message that starts with /pet (or /claudy:pet) is let through at once, unread further and unsaved.
import fs from 'node:fs'

const PASS = '{}'
// agy's own menu writes a plugin's command with the plugin's name: `/claudy:pet`.
const OURS = /^\s*\/(claudy:)?pet(-(skin|kolor|klaudia|krab|poglaszcz|agy|agenci|znajomi|sync|test))?(\s|$)/i

async function answer() {
  const event = JSON.parse(fs.readFileSync(0, 'utf8'))

  // Only the turn's first call: later ones carry the same message.
  if ((event.invocationNum ?? 0) !== 0 || !OURS.test(event.lastUserInput ?? '')) {
    return PASS
  }

  const { CRAB } = await import('./ts.mjs')
  const { agyAnswer, agyPet, crabFile, crabSays, parseCrab } = await import('../hooks/agy.ts')
  const { dayKey } = await import('../hooks/pet.ts')
  const now = Date.now()
  const crab = parseCrab(fs.existsSync(CRAB) ? fs.readFileSync(CRAB, 'utf8') : '')
  const { text, data, isPetted } = agyPet(crab.data, event.lastUserInput, dayKey(now))

  // In one step, so the status line never reads half a file.
  fs.writeFileSync(
    `${CRAB}.tmp`,
    crabFile(data ?? crab.data, { changed: data !== undefined || crab.changed, lovedAt: isPetted ? now : crab.lovedAt, say: crabSays(text), saidAt: now }),
  )
  fs.renameSync(`${CRAB}.tmp`, CRAB)

  return agyAnswer(text)
}

// A failure here must never stand in the way of the person's work.
process.stdout.write(await answer().catch(() => PASS))
