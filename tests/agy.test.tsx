import { expect, test } from 'claude-code/testing'

import { AGY_FILES, addStatusLine, agyCommand, canNodeRun, removeStatusLine } from '../hooks/agy.js'
import { COLORS } from '../hooks/pet.js'

test('agy settings: only our status line is added and removed', async () => {
  const command = agyCommand('C:\\Users\\Jan\\.claudy')
  expect(command).toBe('node C:/Users/Jan/.claudy/agy/statusline.mjs')
  expect(agyCommand('/home/jan k/.claudy')).toBe('node "/home/jan k/.claudy/agy/statusline.mjs"')

  const before = { model: 'x', trustedWorkspaces: ['/a'] }
  const added = addStatusLine(JSON.stringify(before), command).text ?? ''
  expect(JSON.parse(added)).toEqual({ ...before, statusLine: { type: 'command', command, stack_with_default: true } })
  expect(JSON.parse(addStatusLine(added, command).text ?? '')).toEqual(JSON.parse(added))
  expect(JSON.parse(removeStatusLine(added).text ?? '')).toEqual(before)

  const theirs = JSON.stringify({ statusLine: { command: '~/moj.sh' } })
  expect(addStatusLine(theirs, command).text).toBe(undefined)
  expect(removeStatusLine(theirs)).toEqual({})
  expect(addStatusLine('{ // komentarz\n}', command).text).toBe(undefined)
})

test('Node that runs TypeScript by itself', async () => {
  expect(['v22.17.0', 'v23.5.0', 'v20.19.0', ''].map(canNodeRun)).toEqual([false, false, false, false])
  expect(['v22.18.0', 'v23.6.0\n', 'v24.0.0', 'v26.14.0'].map(canNodeRun)).toEqual([true, true, true, true])
})

test('/pet-agy installs the script and the crab, keeps it current, and takes everything back', async ($, on) => {
  const store = new Map<string, unknown>()
  const settings = '/h/.gemini/antigravity-cli/settings.json'
  const files = new Map<string, string>([[settings, '{"model":"x"}']])
  const later = (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout
  const plain = (path: unknown) => String(path).replace(/\\/g, '/').replace(/^[A-Za-z]:(?=\/h\/)/, '')

  on('command.register', () => ({ value: { command: 'pet' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    store.set(e.key, e.value)
    return { value: undefined }
  })
  on('clock.now', () => ({ value: Date.UTC(2026, 11, 10, 12) }))
  on('clock.sleep', () => ({ value: undefined }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000 }, rateLimits: [] } }))
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/h' : undefined }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'v24.1.0\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('fs.exists', (_, e) => ({ value: files.has(plain(e.path)) }))
  on('fs.read', (_, e) => ({ value: files.get(plain(e.path)) ?? `kopia ${plain(e.path).split('/').slice(-2).join('/')}` }))
  on('fs.write', async (_, e) => {
    await new Promise<void>(resolve => later(resolve, 1))
    files.set(plain(e.path), e.text)
    return { value: undefined }
  })
  on('fs.remove', (_, e) => {
    files.delete(plain(e.path))
    return { value: undefined }
  })

  const run = async (command: string, args: string) => (await $.command.run({ command, args } as Parameters<typeof $.command.run>[0])).text

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(await run('pet-agy', '')).toContain('/pet-agy wlacz')
  expect([...files.keys()]).toEqual([settings])

  expect(await run('pet-agy', 'wlacz')).toContain('zamieszkał')
  expect(JSON.parse(files.get(settings)!)).toMatchObject({ model: 'x', statusLine: { command: 'node /h/.claudy/agy/statusline.mjs' } })
  for (const file of AGY_FILES) {
    expect(files.get(`/h/.claudy/${file}`)).toBe(`kopia ${file}`)
  }

  await run('pet', 'postac klaudia')
  await new Promise<void>(resolve => later(resolve, 50))
  expect(JSON.parse(files.get('/h/.claudy/crab.json')!)).toMatchObject({ character: 'klaudia', skin: 'classic' })

  // agy got its own `/pet`: a plugin whose hook runs the copied script.
  expect(files.get('/h/.gemini/config/plugins/claudy/hooks.json')).toContain('node /h/.claudy/agy/pet.mjs')

  // Looks picked in agy come here with the next save; looks picked here win over older ones from agy.
  const crab = '/h/.claudy/crab.json'
  const settled = () => new Promise<void>(resolve => later(resolve, 50))
  const own = () => store.get('pet-v2') as { character?: string; color?: string }
  files.set(crab, JSON.stringify({ limits: {}, best: 0, skin: 'classic', color: COLORS[1]!.id, changed: true }))
  await run('pet', 'poglaszcz')
  await settled()
  expect(own().character).toBe(undefined)
  expect(own().color).toBe(COLORS[1]!.id)
  expect(JSON.parse(files.get(crab)!).changed).toBe(undefined)

  files.set(crab, JSON.stringify({ limits: {}, best: 0, skin: 'classic', changed: true }))
  await run('pet', 'postac klaudia')
  await settled()
  expect(own().character).toBe('klaudia')
  expect(JSON.parse(files.get(crab)!).character).toBe('klaudia')

  // Turned off while a session that just started still copies the files: none may come back.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(await run('pet-agy', 'wylacz')).toContain('wyprowadził')
  await settled()
  expect(JSON.parse(files.get(settings)!)).toEqual({ model: 'x' })
  expect([...files.keys()]).toEqual([settings])
})
