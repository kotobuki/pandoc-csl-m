import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { copy } from './copy.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const fx = path.join(root, 'test', 'fixtures')
const json = (f) => JSON.parse(readFileSync(f, 'utf8'))
const style = (n) => path.join(fx, 'styles', `${n}.csl`)
const LUA = path.join('_extensions', 'csl-m', 'csl-m.lua')
const PANDOC = process.env.PANDOC || 'pandoc'
const AD = 'chicago-author-date-ja-mixed-ja-first', NB = 'chicago-notes-bibliography-ja-mixed-ja-first'
const has = (cmd) => !spawnSync(cmd, ['--version']).error

const dir = mkdtempSync(path.join(tmpdir(), 'csl-m 日本語 '))
process.on('exit', () => rmSync(dir, { recursive: true, force: true }))
copy(path.join(root, '_extensions'), path.join(dir, '_extensions'))
for (const f of ['refs.json', 'sample.md']) copy(path.join(root, f), path.join(dir, f))
copy(path.join(fx, 'styles'), dir)
writeFileSync(path.join(dir, 'refs.bib'), `@book{alba, langid={japanese}, author={アルバ, マリア}, title={架空の庭}, date={2021}, note={name-kana: アルバ || マリア
Original Title: Il giardino immaginario
Original Date: 2018}}
@book{aoki, langid={japanese}, author={青木, 花子}, title={架空の本}, date={2020}, note={name-kana: あおき || はなこ}}`)

// スタイル集の期待値（Zoteroと同じエンジンで確認済み）と、全件を照合する
const engine = (input) => JSON.parse(execFileSync(process.execPath, [path.join(root, '_extensions/csl-m/engine.mjs')], { input: JSON.stringify({ bibItems: [], clusters: [], nocite: [], ...input }), encoding: 'utf8' }))
const { readme, edge } = json(path.join(fx, 'items.json'))
const all = path.join(dir, 'all.json')
writeFileSync(all, JSON.stringify([...readme, ...edge]))
const clean = (h) => h.replace(/<\/?i>/g, '*').replace(/<[^>]*>/g, '').replace(/&#38;/g, '&').trim()
for (const f of readdirSync(path.join(fx, 'expected'))) {
  const name = f.replace('.json', '')
  test(`${name}: 目録がスタイル集の期待値と一致する`, () => {
    const want = json(path.join(fx, 'expected', f))
    const got = engine({ style: style(name), files: [all], nocite: ['*'] })
    assert.deepEqual(got.entries.map((e) => e.id), want.order)
    assert.deepEqual(got.entries.map((e) => clean(e.html)), want.bibliography)
  })
  test(`${name}: 引用がスタイル集の期待値と一致する`, () => {
    const c = json(path.join(fx, 'citations.json'))
    const short = { page: 'p.', chapter: 'chap.', section: 'sec.', figure: 'fig.', part: 'pt.' }
    const clusters = [...c.readme, ...c.edge].map((k) => k.map((i) => {
      if (i.label) assert.ok(short[i.label], i.label)
      return { id: i.id, prefix: '', suffix: i.locator ? `, {${short[i.label || 'page']} ${i.locator}}` : '', mode: i['suppress-author'] ? 'SuppressAuthor' : 'NormalCitation' }
    }))
    assert.deepEqual(engine({ style: style(name), files: [all], clusters }).texts.map(clean), json(path.join(fx, 'expected', f)).citations)
  })
}

// Zoteroに refs.json を取り込み、Better CSL JSON で書き出したもの。項目の持ち方が変わっても、出力は同じになる
test('Zoteroから書き出したデータでも、出力が変わらない', () => {
  const exported = path.join(fx, 'better-csl-json.json')
  const title = new Map(json(exported).map((i) => [i.title.toLowerCase(), i.id]))
  const ids = json(path.join(root, 'refs.json')).map((i) => [i.id, title.get(i.title.toLowerCase())])
  assert.ok(ids.every(([, id]) => id))
  for (const f of readdirSync(path.join(fx, 'styles'))) {
    const [a, b] = ['refs.json', exported].map((file, n) => {
      const r = engine({ style: path.join(fx, 'styles', f), files: [path.resolve(root, file)], nocite: ['*'], clusters: [...ids, ...ids].map((p) => [{ id: p[n], prefix: '', suffix: ', 10', mode: 'NormalCitation' }]) })
      return [...r.texts, ...r.entries.map((e) => e.html)].map(clean)
    })
    assert.deepEqual(b, a, f)
  }
})

const pandoc = (text, meta = {}) => {
  const args = ['-f', 'markdown', '-t', 'plain', '--wrap=none', '-L', LUA]
  for (const [k, v] of Object.entries({ bibliography: 'refs.json', csl: `${AD}.csl`, ...meta })) args.push('-M', `${k}=${v}`)
  const env = { ...process.env }
  delete env.QUARTO_DENO
  const r = spawnSync(PANDOC, args, { cwd: dir, input: text, encoding: 'utf8', env })
  return { out: r.stdout.replaceAll('\r\n', '\n'), err: r.stderr, code: r.status }
}
const skipP = !has(PANDOC) && 'pandocがない'
test('Pandoc: 本文中の引用、引用箇所、脚注の中の引用', { skip: skipP }, () => {
  const { out } = pandoc('和文[@aoki2020, 10]と並記[@alba2021; @doe2023]。@aoki2020 は例。著者なし[-@doe2023, chap. 3]。脚注^[注[@roe2017, 720]。]。')
  assert.match(out, /和文（青木 2020, 10）と並記（アルバ［2018］2021; Doe 2023）。青木（2020） は例。著者なし（2023, chap\. 3）。脚注\[1\]。/)
  assert.match(out, /\[1\] 注（Roe 2017, 720）。/)
  assert.match(out, /青木花子　2020[\s\S]*Doe, Jane\. 2023/)
  assert.doesNotMatch(out, /山田太郎　2024/) // 引用していない文献は載せない
})
test('Pandoc: 注方式の注番号の位置と、文中の著者名', { skip: skipP }, () => {
  const { out } = pandoc('和文 [@aoki2020]。欧文 [@doe2023]. @aoki2020 は例。@kato2024, too.', { csl: `${NB}.csl` })
  assert.match(out, /^和文\[1\]。欧文\.\[2\] 青木\[3\] は例。加藤、佐藤,\[4\] too\./)
})
test('Pandoc: 注方式で句読点を動かさない設定', { skip: skipP }, () => {
  assert.match(pandoc('---\nnotes-after-punctuation: false\n---\n\n欧文 [@doe2023].', { csl: `${NB}.csl` }).out, /^欧文\[1\]\./)
})
test('Pandoc: 目録の位置とnocite', { skip: skipP }, () => {
  const { out } = pandoc('---\nnocite: "@doe2023"\n---\n\n前\n\n::: {#refs}\n:::\n\n後')
  assert.match(out, /^前\n\nDoe, Jane[^\n]*\n\n後/)
})
test('Pandoc: .bib の情報を補い、警告する', { skip: skipP }, () => {
  const { out, err } = pandoc('[@alba; @aoki]', { bibliography: 'refs.bib' })
  assert.match(out, /アルバ，マリア　（2018）2021/)
  assert.match(out, /Il giardino immaginario/)
  assert.match(err, /Better CSL JSON/)
})
test('Pandoc: 文献データにないキーを知らせる', { skip: skipP }, () => {
  const { out, err } = pandoc('[@nai] と [@doe2023]')
  assert.match(err, /文献データにないキー: nai/)
  assert.match(out, /@nai/)
  assert.match(out, /（Doe 2023）/)
})
test('Pandoc: 設定が足りないときと、対応していない形式は止まる', { skip: skipP }, () => {
  assert.notEqual(pandoc('[@a]', { bibliography: '' }).code, 0)
  assert.match(pandoc('[@a]', { bibliography: 'x.yaml' }).err, /対応していない形式/)
})
test('Pandoc: sample.md を警告なしで変換する', { skip: skipP }, () => {
  const { out, err } = pandoc(readFileSync(path.join(dir, 'sample.md'), 'utf8'))
  assert.equal(err, '')
  assert.match(out, /（青木 2020, 10）[\s\S]*アルバ，マリア/)
})
