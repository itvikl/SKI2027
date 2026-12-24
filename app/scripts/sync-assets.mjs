// Copies the static assets that still live at the repo root (images, route data) into public/,
// so the new app serves them from the same URLs as the old site. Runs before dev and build.
import {cpSync, existsSync, mkdirSync} from 'node:fs'
import {dirname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..', '..')
const pub = resolve(here, '..', 'public')
mkdirSync(pub, {recursive: true})
for (const dir of ['img', 'data', 'vid']) {
  if (existsSync(resolve(root, dir))) cpSync(resolve(root, dir), resolve(pub, dir), {recursive: true})
}
console.log('assets synced')
