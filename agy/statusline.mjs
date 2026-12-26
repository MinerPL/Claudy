// The status line of the AntiGravity terminal: agy sends its state on stdin, this prints the crab.
// It reads one file (crab.json), writes none and uses no network.
import fs from 'node:fs'
import { CRAB } from './ts.mjs'

const { agyLines, parseCrab } = await import('../hooks/agy.ts')

const read = file => {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

let status = {}

try {
  status = JSON.parse(read(0)) ?? {}
} catch {
  // No state: the crab rests.
}

process.stdout.write(`${agyLines(parseCrab(read(CRAB)), status, Date.now()).join('\n')}\n`)
