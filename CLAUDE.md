# CLAUDE.md

CSL-Mのスタイルを使うための、PandocとQuarto用のフィルター。利用者向けの説明は `README.md` にある。

## コマンド

```sh
npm test    # pandoc が必要。quarto があれば、Quartoでの変換も確かめる
```

`PANDOC=/path/to/pandoc` で、使うPandocを指定できる。

## 仕組み

1. `_extensions/csl-m/csl-m.lua` が、原稿の引用を文書順に集め、JSONで `engine.mjs` に渡す。
2. `engine.mjs` が、同梱のciteproc-jsで整形し、HTMLの断片を返す。
3. Lua側が、断片をPandocの要素に戻して引用と置き換え、`#refs` に目録を入れる。

`engine.mjs` は、Quartoでは付属のDeno（`QUARTO_DENO`）、Pandoc単体ではNode.jsで動く。両方で動く書き方だけを使う。

## 守ること

- **`citeproc.cjs` を編集しない。** 更新するときは、npmの配布物で置き換え、`NOTICE.md` の版も直す。
- **標準出力にはJSONだけを出す。** citeproc-jsは `console.log` に警告を出すため、`engine.mjs` で止めている。
- **失敗を黙って通さない。** 見つからないキーや推測で補った情報は、標準エラー出力で知らせる。
- **CSLスタイルを利用者向けに同梱しない。** `test/fixtures/` のスタイルと期待値は、csl-ja-mixedの生成物なので、ここで編集せずに差し替える。
- **例とテストデータには架空の文献だけを使う。** 手元で試すファイルは `sandbox/` に置く（Gitの対象外）。
- Quartoの `format: typst` は、文書の最上位の `bibliography` を空にする。そのため、専用の `csl-m:` の下に設定を書いてもらう。
- 動作を変えたら `README.md` と `CHANGELOG.md` も直し、`package.json` と `_extension.yml` の版をそろえて上げる。
