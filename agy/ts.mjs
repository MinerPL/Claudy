// The mod's files import each other as `./x.js`; here Node runs the `.ts` itself.
import { registerHooks } from 'node:module'
import path from 'node:path'

registerHooks({
  resolve: (name, context, next) => next(/^\.\/\w+\.js$/.test(name) && context.parentURL?.endsWith('.ts') ? name.replace(/js$/, 'ts') : name, context),
})

/** Written by the mod and by `/pet` in agy. */
export const CRAB = path.join(import.meta.dirname, '..', 'crab.json')
