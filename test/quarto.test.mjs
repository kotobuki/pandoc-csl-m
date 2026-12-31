// Quartoでの変換。形式ごとに別のフォルダーで、同時に実行する
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { copy } from './copy.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const PANDOC = process.env.PANDOC || 'pandoc'
const shell = process.platform === 'win32'
const skip = spawnSync('quarto', ['--version'], { shell }).status !== 0 && 'quartoがない'
const run = (args, cwd) => new Promise((resolve, reject) => {
  const p = spawn('quarto', args, { cwd, shell })
  let log = ''
  p.stdout.on('data', (d) => { log += d })
  p.stderr.on('data', (d) => { log += d })
  p.on('error', reject)
  p.on('close', (code) => resolve({ code, log }))
})
test('Quarto', { skip, concurrency: true }, async (t) => {
  await Promise.all(['html', 'docx', 'typst'].map((to) => t.test(`例文を${to}に変換する`, async () => {
    // Windowsの言語設定で表せない文字がパスにあると、Quarto自体がLuaの拡張を読み込めない
    const dir = mkdtempSync(path.join(tmpdir(), shell ? 'csl-m ' : 'csl-m 日本語 '))
    try {
      for (const f of ['_extensions', 'refs.json', 'sample.qmd']) copy(path.join(root, f), path.join(dir, f))
      copy(path.join(root, 'test/fixtures/styles'), dir)
      const { code, log } = await run(['render', 'sample.qmd', '--to', to, ...(to === 'typst' ? ['-M', 'keep-typ:true'] : [])], dir)
      assert.equal(code, 0, log)
      const file = path.join(dir, `sample.${to === 'typst' ? 'typ' : to}`)
      const text = to === 'typst' ? readFileSync(file, 'utf8') : execFileSync(PANDOC, [file, '-t', 'plain', '--wrap=none'], { encoding: 'utf8' })
      assert.match(text, /（青木 2020, 10）/)
      assert.match(text, /アルバ，マリア/)
      if (to !== 'typst') assert.match(text, /表\s*1/) // Typstでは図表番号をTypst側が付ける
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })))
})
