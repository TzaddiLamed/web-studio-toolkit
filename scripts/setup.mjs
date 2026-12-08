#!/usr/bin/env node
/**
 * One-time setup (safe to re-run any time, e.g. after pulling changes):
 *   1. creates backend/.venv if it doesn't exist
 *   2. installs Python packages INTO the venv (never globally)
 *   3. installs root + frontend npm packages
 *   4. downloads the Chromium browser used by the end-to-end tests
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const venv = join(root, 'backend', '.venv')
const isWin = process.platform === 'win32'
const venvPython = join(venv, isWin ? 'Scripts/python.exe' : 'bin/python')
const npm = isWin ? 'npm.cmd' : 'npm'
const run = (cmd, args, cwd = root) => {
  console.log(`\n> ${cmd} ${args.join(' ')}`)
  execFileSync(cmd, args, { stdio: 'inherit', cwd, shell: isWin })
}

if (!existsSync(venvPython)) {
  console.log('Creating Python virtual environment in backend/.venv …')
  run(isWin ? 'python' : 'python3', ['-m', 'venv', venv])
}
// The venv's own python == an activated venv: packages go into backend/.venv.
run(venvPython, ['-m', 'pip', 'install', '--upgrade', 'pip'])
run(venvPython, ['-m', 'pip', 'install', '-r', join(root, 'backend', 'requirements-dev.txt')])
run(npm, ['install'])
run(npm, ['install'], join(root, 'frontend'))
run(npm, ['exec', '--', 'playwright', 'install', 'chromium'], join(root, 'frontend'))
console.log('\n✔ Setup complete. Start the app with:  npm run dev\n')
