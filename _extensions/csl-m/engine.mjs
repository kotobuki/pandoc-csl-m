// 標準入力のJSON { style, items, files, clusters, nocite } を citeproc-js で整形し、JSONを標準出力に返す。Node.js と Deno の両方で動く
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { Buffer } from 'node:buffer'
import process from 'node:process'
const CSL = createRequire(import.meta.url)('./citeproc.cjs')
console.log = () => {} // 標準出力はJSONだけに使う
const chunks = []
for await (const c of process.stdin) chunks.push(Buffer.from(c))
const input = JSON.parse(Buffer.concat(chunks).toString('utf8'))

// .bib 経由では「その他」欄の改行が失われるので、項目名の前で改行し直す
const KEYS = 'name-kana|name-full|name-latin|name-apa|supervisor|editor-role|original-[a-z-]+|Original [A-Z][A-Za-z ]*?|editorial-director|Editorial Director'
const STANDARD = /^(original-(author|date|publisher|publisher-place|title)|editorial-director|annote|genre|status|translator)$/
const KATAKANA = /^[\u30a0-\u30ff\uff0c\s・=＝-]+$/
function prepare(it, fromBib) {
  if (it.note) {
    if (fromBib) it.note = it.note.replace(new RegExp(`\\s+(?=(?:${KEYS}):)`, 'g'), '\n')
    it.note = it.note.replace(/^([A-Za-z -]+)(:\s*.+)/gm, (line, key, value) => {
      const name = key.toLowerCase().replace(/ /g, '-')
      return STANDARD.test(name) ? name + value : line
    })
  }
  if (fromBib && /^ja/.test(it.language || '')) {
    const names = it.author || it.editor || []
    it.language = names.length && names.every((n) => KATAKANA.test(n.family || n.literal || '')) ? 'jpn' : 'ja'
  }
  if (/^article-/.test(it.type) && it.page && it.URL) { delete it.URL; delete it.accessed } // Zoteroの初期設定に合わせる
  return it
}
const warnings = []
const byId = new Map()
for (const it of input.bibItems) byId.set(String(it.id), prepare(it, true))
if (input.bibItems.length) warnings.push('.bib から読み込みました。言語とExtra欄の一部を推測で補っています。Better CSL JSONでの書き出しを推奨します')
for (const f of input.files) for (const it of JSON.parse(readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))) byId.set(String(it.id), prepare(it, false))

const LABELS = {
  p: 'page', pp: 'page', ch: 'chapter', chap: 'chapter', chaps: 'chapter', sec: 'section', secs: 'section', fig: 'figure', figs: 'figure',
  pt: 'part', pts: 'part', vol: 'volume', vols: 'volume', n: 'note', nn: 'note', no: 'issue', nos: 'issue', l: 'line', ll: 'line',
  col: 'column', cols: 'column', para: 'paragraph', paras: 'paragraph', bk: 'book', fol: 'folio', op: 'opus', v: 'verse', vv: 'verse',
}
function locator(rest) {
  let s = rest.replace(/^\s*,\s*/, '').trim()
  if (!s) return {}
  const braced = s.match(/^\{([^}]*)\}(.*)$/s)
  const body = braced ? braced[1].trim() : s
  const m = body.match(/^([A-Za-z]+)\.\s*(.+)$/s)
  const label = m && LABELS[m[1]]
  if (label || braced) return { label: label || 'page', locator: label ? m[2] : body, suffix: braced ? braced[2] : '' }
  const n = s.match(/^(\d[\d–-]*(?:\s*,\s*\d[\d–-]*)*)(.*)$/s)
  return n ? { label: 'page', locator: n[1], suffix: n[2] } : { suffix: rest }
}
const xml = readFileSync(input.style, 'utf8')
const note = /<style[^>]*\bclass="note"/.test(xml)
// locales-*.xml を足せば、ほかの言語にも対応する。なければ英語を使う
const LOCALES = readdirSync(new URL('.', import.meta.url)).filter((f) => /^locales-.*\.xml$/.test(f))
const locale = (l) => {
  const file = LOCALES.find((f) => f === `locales-${l}.xml`) || LOCALES.find((f) => f.startsWith(`locales-${l.slice(0, 2)}`)) || 'locales-en-US.xml'
  return readFileSync(new URL(file, import.meta.url), 'utf8')
}
const make = () => {
  const e = new CSL.Engine({ retrieveLocale: locale, retrieveItem: (id) => structuredClone(byId.get(id)) }, xml, 'en-US', false)
  e.opt.development_extensions.wrap_url_and_doi = true
  e.opt.development_extensions.parse_names = false
  return e
}
const missing = new Set()
const nocite = input.nocite.includes('*') ? [...byId.keys()] : input.nocite.filter((id) => byId.has(id) || (missing.add(id), false))
const list = []
input.clusters.forEach((c, i) => {
  const bad = c.filter((x) => !byId.has(x.id))
  bad.forEach((x) => missing.add(x.id))
  if (bad.length) return
  list.push({ citationID: `c${i}`, properties: { noteIndex: note ? i + 1 : 0 }, citationItems: c.map((x) => {
    const it = { id: x.id, ...locator(x.suffix) }
    if (!it.suffix) delete it.suffix
    if (x.prefix) it.prefix = /[\u3000-\u9fff\uff00-\uffef]$/.test(x.prefix) ? x.prefix : `${x.prefix} `
    if (x.mode === 'SuppressAuthor' || (x.mode === 'AuthorInText' && !note)) it['suppress-author'] = true
    return it
  }) })
})
const engine = make()
const texts = new Array(input.clusters.length).fill(null)
let entries = []
if (list.length || nocite.length) {
  const cited = [...new Set(list.flatMap((c) => c.citationItems.map((i) => i.id)))]
  engine.updateItems([...new Set([...cited, ...nocite])])
  if (list.length) for (const [id, , t] of engine.rebuildProcessorState(structuredClone(list), 'html', nocite)) texts[+id.slice(1)] = t
  const bib = engine.makeBibliography()
  if (bib) entries = bib[1].map((html, i) => ({ id: String(bib[0].entry_ids[i][0]), html }))
}
// 文中に著者名を出す引用（@key）。著者名だけを別に作る。注方式のスタイルは氏名全体を返すので、姓だけを自前で組む
function shortNames(it) {
  const names = [it.author, it.editor, it.translator].find((x) => x?.length)
  if (!names) return it.title || ''
  const family = names.map((n) => [n['non-dropping-particle'], n.family || n.literal].filter(Boolean).join(' '))
  const ja = /^(ja|jpn)/.test(it.language || '')
  if (family.length > 2) return family[0] + (ja ? 'ほか' : ' et al.')
  return family.join(ja ? '、' : ' and ')
}
const authors = input.clusters.map((c, i) => {
  if (c[0].mode !== 'AuthorInText' || !texts[i]) return null
  if (note) return shortNames(byId.get(c[0].id))
  return engine.makeCitationCluster([{ id: c[0].id, 'author-only': true }]).replace(/<[^>]+>/g, '')
})
process.stdout.write(JSON.stringify({ note, texts, authors, entries, missing: [...missing], warnings }))
