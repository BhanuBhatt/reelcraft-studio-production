import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repo = resolve(root, '..')
const lib = resolve(root, 'lib')

rmSync(lib, { recursive: true, force: true })
mkdirSync(resolve(lib, 'server'), { recursive: true })
mkdirSync(resolve(lib, 'public', 'preview'), { recursive: true })

// Keep the exact relative path so server/director-api.mjs imports ../public/preview/creative.js unchanged.
cpSync(resolve(repo, 'server', 'director-api.mjs'), resolve(lib, 'server', 'director-api.mjs'))
cpSync(resolve(repo, 'public', 'preview', 'creative.js'), resolve(lib, 'public', 'preview', 'creative.js'))

console.log('Staged shared director-api.mjs and creative.js into azure-director/lib/')
