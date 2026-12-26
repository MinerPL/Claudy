import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const repo = path.join(import.meta.dirname, '..')
// agy.ts imports `./x.js`, which only the script's own hook resolves: read the list from the source.
const files = [.../AGY_FILES = \[(.*?)\]/s.exec(fs.readFileSync(path.join(repo, 'hooks/agy.ts'), 'utf8'))[1].matchAll(/'([^']+)'/g)].map(m => m[1])

/** The script as `/pet-agy wlacz` installs it: the copied files alone, in a folder with a space. */
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claudy agy '))
for (const file of files) {
  fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true })
  fs.copyFileSync(path.join(repo, file), path.join(home, file))
}
test.after(() => fs.rmSync(home, { recursive: true, force: true }))

const run = (input, script = 'statusline.mjs') => {
  const r = spawnSync(process.execPath, [path.join(home, 'agy', script)], { input, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return { raw: r.stdout, text: r.stdout.replace(/\x1b\[[0-9;]*m/g, '') }
}
const lines = out => out.text.trimEnd().split('\n').length

test('the copied files alone draw the crab, as tall in every state', () => {
  const heights = ['idle', 'working', 'tool_use', 'reviewing', 'error', 'nowy-stan'].map(agent_state => lines(run(JSON.stringify({ agent_state, terminal_width: 120 }))))
  assert.deepEqual(new Set(heights).size, 1)
  assert.ok(heights[0] <= 9)
})

test('state, context and quota are shown; the e-mail is not', () => {
  const out = run(JSON.stringify({ agent_state: 'tool_use', terminal_width: 120, email: 'ktos@example.com', context_window: { used_percentage: 14.24 }, quota: { a: { remaining_fraction: 0.9 }, b: { remaining_fraction: 0.42 } } }))
  assert.match(out.text, /Używa narzędzia/)
  assert.match(out.text, /Kontekst: 14%/)
  assert.match(out.text, /zostało 42%/)
  assert.doesNotMatch(out.raw, /example\.com/)
})

test('a narrow terminal gets one line, and broken input still a crab', () => {
  assert.equal(lines(run(JSON.stringify({ terminal_width: 50 }))), 1)
  for (const bad of ['', 'nie json', 'null', '{"quota":null,"context_window":null}']) assert.match(run(bad).text, /Odpoczywa/)
})

test('crab.json gives the skin, the color and the character', () => {
  const input = JSON.stringify({ terminal_width: 120 })
  const plain = run(input).raw
  fs.writeFileSync(path.join(home, 'crab.json'), JSON.stringify({ limits: {}, best: 99, skin: 'wizard' }))
  const wizard = run(input)
  assert.notEqual(wizard.raw, plain)
  fs.writeFileSync(path.join(home, 'crab.json'), JSON.stringify({ limits: {}, best: 0, skin: 'classic', character: 'klaudia' }))
  const klaudia = run(input)
  assert.notEqual(klaudia.raw, plain)
  assert.ok(lines(klaudia) <= 14, String(lines(klaudia)))
})

const crab = () => JSON.parse(fs.readFileSync(path.join(home, 'crab.json'), 'utf8'))
const pet = (lastUserInput, invocationNum = 0) => JSON.parse(run(JSON.stringify({ lastUserInput, invocationNum }), 'pet.mjs').raw)
const said = out => out.injectSteps[0].errorMessage.userMessage

test('/pet in agy answers, ends the turn and changes the looks', () => {
  fs.writeFileSync(path.join(home, 'crab.json'), JSON.stringify({ limits: {}, best: 0, skin: 'classic' }))
  const out = pet('/pet')
  assert.equal(out.terminationBehavior, 'terminate')
  assert.match(said(out), /Seria: 0/)
  assert.equal(crab().changed, false)
  // A list is in the conversation; the crab only points there, no taller than before, and is not upset
  // that agy calls the ended turn an error.
  const shown = (agent_state, terminal_width = 120) => run(JSON.stringify({ agent_state, terminal_width }))
  const height = lines(shown('working'))
  assert.match(said(pet('/pet kolor')), /Szary/)
  for (const state of ['idle', 'error']) {
    assert.match(shown(state).text, /w rozmowie/)
    assert.doesNotMatch(shown(state).text, /Szary|nie wyszło/)
    assert.equal(lines(shown(state)), height)
  }
  assert.match(shown('idle', 50).text, /w rozmowie/)
  assert.doesNotMatch(shown('working').text, /w rozmowie/)
  pet('/pet poglaszcz')
  assert.match(shown('idle').text, /mruczy/)
  fs.writeFileSync(path.join(home, 'crab.json'), JSON.stringify({ ...crab(), saidAt: Date.now() - 60_000 }))
  assert.doesNotMatch(shown('idle').text, /mruczy/)
  assert.match(shown('error').text, /nie wyszło/)

  pet('/pet postac klaudia')
  assert.equal(crab().character, 'klaudia')
  assert.equal(crab().changed, true)

  // A skin the record has not unlocked stays locked here too.
  pet('/pet skin wizard')
  assert.equal(crab().skin, 'classic')

  pet('/pet poglaszcz')
  assert.ok(Date.now() - crab().lovedAt < 5000)
  assert.equal(crab().changed, true)
})

test('the name agy puts in its menu works too, and commands of Claude Code are told apart', () => {
  assert.match(said(pet('/claudy:pet')), /Seria/)
  pet('/claudy:pet postac krab')
  assert.equal(crab().character, 'crab')
  assert.match(said(pet('/pet-agy wlacz')), /Claude Code/)
})

test('every command in the agy menu is answered by the hook', () => {
  const source = fs.readFileSync(path.join(repo, 'hooks/agy.ts'), 'utf8')
  const names = [...source.matchAll(/\{ name: '(pet[a-z-]*)', does:/g)].map(m => m[1])
  assert.equal(names.length, 6)
  for (const name of names) assert.doesNotMatch(said(pet(`/claudy:${name}`)), /Tego w agy nie ma|komenda z Claude Code/, name)

  pet('/claudy:pet-kolor niebieski')
  assert.equal(crab().color, 'blue')
  pet('/pet-klaudia')
  assert.equal(crab().character, 'klaudia')
})

test('any other message goes to the model untouched', () => {
  for (const input of ['napraw test', '/pet-inne', '/petycja', '/inny:pet', 'co robi /pet skin?', undefined]) assert.deepEqual(pet(input), {})
  assert.deepEqual(pet('/pet', 1), {})
  assert.equal(run('nie json', 'pet.mjs').raw, '{}')
})
