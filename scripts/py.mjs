#!/usr/bin/env node
/**
 * Runs Python from the project's virtual environment (backend/.venv) so npm
 * scripts work without you having to activate it first.
 *
 * Using the venv's own python executable is exactly what "activating" does
 * under the hood, so packages always come from / install into the venv.
 *
 * Usage: node scripts/py.mjs -m pytest backend
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const candidates = [
  join(root, 'backend', '.venv', 'Scripts', 'python.exe'), // Windows
  join(root, 'backend', '.venv', 'bin', 'python'), // macOS / Linux
]
const python = candidates.find(existsSync)

if (!python) {
  console.error(
    '\n✖ Python virtual environment not found at backend/.venv\n' +
      '  Run the one-time setup first:  npm run setup\n' +
      '  (see README.md → "First-time setup")\n',
  )
  process.exit(1)
}

const child = spawn(python, process.argv.slice(2), { stdio: 'inherit', cwd: root })
child.on('exit', (code) => process.exit(code ?? 1))
