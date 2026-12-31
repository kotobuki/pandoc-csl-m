import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

// fs.cpSync は、Windowsで日本語を含むパスを正しく扱えない版がある
export function copy(from, to) {
  if (!statSync(from).isDirectory()) return copyFileSync(from, to)
  mkdirSync(to, { recursive: true })
  for (const f of readdirSync(from)) copy(path.join(from, f), path.join(to, f))
}
