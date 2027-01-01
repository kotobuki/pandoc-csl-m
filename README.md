# pandoc-csl-m

*A Pandoc/Quarto filter that renders citations with [CSL-M](https://citeproc-js.readthedocs.io/en/latest/csl-m/index.html) styles, such as styles with multiple `<layout locale="…">` elements, by calling citeproc-js instead of Pandoc's built-in engine. Experimental; tested only with Japanese–Western mixed styles. The documentation is in Japanese.*

和文と欧文を書き分ける引用スタイルを、PandocとQuartoで使うためのフィルターです。[和欧混在スタイル集（csl-ja-mixed）](https://github.com/kotobuki/csl-ja-mixed)のために作りました。**試験版です。** 提出する文書では、出力を必ず確認してください。

このツールは、スタイル集を中心とする4つのツールの1つです。ほかのツールは、[関連ツールの一覧](https://github.com/kotobuki/csl-ja-mixed#関連ツール)で紹介しています。

このREADMEと例に出てくる文献は、すべて架空のものです。

## 何を解決するか

和欧混在スタイル集は、CSL（引用スタイルの標準形式）の非公式な拡張であるCSL-Mを使っています。Pandoc内蔵の引用エンジンはCSL-Mに対応しておらず、次のエラーで止まります。

```
CiteprocParseError: Multiple layout elements present in citation
```

このフィルターは、引用の整形だけをciteproc-js（Zoteroが使う引用エンジン）に任せます。スタイルのファイルは、変更せずに使えます。

> 和文と欧文の並記（アルバ［2018］2021; Doe 2023）
>
> アルバ，マリア　（2018）2021　『架空の庭』山田太郎、佐藤花子：訳、架空書店《架空文庫5》。［Maria Alba. *Il giardino immaginario*. Editore Esempio.］
>
> Doe, Jane. 2023. *An Imaginary Book*. 4th ed. Example Series. Example Press.

## Quartoで使う

追加のソフトは必要ありません。

1. 原稿のフォルダーで、フィルターを導入します。

   ```sh
   quarto add kotobuki/pandoc-csl-m
   ```

2. [和欧混在スタイル集のリリース](https://github.com/kotobuki/csl-ja-mixed/releases/latest)から `.csl` をダウンロードし、原稿と同じフォルダーに置きます。
3. 原稿の冒頭に、次の設定を書きます。

   ```yaml
   ---
   lang: ja
   citeproc: false
   filters: [csl-m]
   csl-m:
     bibliography: references.json
     csl: chicago-author-date-ja-mixed-ja-first.csl
   ---
   ```

4. 通常どおり `quarto render` で変換します。

`bibliography` と `csl` は、最上位ではなく `csl-m:` の下に書いてください。最上位に書くと、Typst形式で変換できません。

## Pandocで使う

[Node.js](https://nodejs.org/) 20以降が必要です。[リリース](https://github.com/kotobuki/pandoc-csl-m/releases/latest)のZIPを展開し、中の `_extensions` フォルダーを原稿と同じ場所に置いて、次のように実行します。

```sh
pandoc 原稿.md -L _extensions/csl-m/csl-m.lua -o 原稿.docx
```

原稿の冒頭の設定は、Quartoと同じ `csl-m:` です。`--citeproc` は付けないでください。

## 文献データを用意する

ZoteroとBetter BibTeXを使っている場合は、**「Better CSL JSON」形式での書き出しを推奨します。** Extra欄の `name-kana` などが、そのまま残ります。入力のしかたは、[和欧混在スタイル集の説明](https://github.com/kotobuki/csl-ja-mixed#入力のルール)を見てください。

`.bib` も使えますが、Pandocが読み込むときに情報の一部が失われるため、次のように推測で補います。

- Extra欄の改行が消えるので、項目名を手がかりに区切り直します。
- カナの著者を表す `jpn` が `ja-JP` に変わることがあるので、著者（いなければ編者）が全員カタカナなら `jpn` とみなします。漢字とカナの著者の共著では、正しく判別できないことがあります。

## 引用の書き方

| 書き方 | 出力の例（著者年方式） |
|---|---|
| `[@aoki2020]` | （青木 2020） |
| `[@aoki2020, 10]` | （青木 2020, 10） |
| `[@aoki2020, chap. 3]` | （青木 2020, 第3章） |
| `[@alba2021; @doe2023]` | （アルバ［2018］2021; Doe 2023） |
| `[-@aoki2020]` | （2020） |
| `@aoki2020 は` | 青木（2020） は |

- 目録は文書の最後に入ります。場所を変えるときは、`::: {#refs}` と `:::` をその場所に書きます。
- 引用しない文献を目録に載せるときは、`nocite` を使います（`nocite: '@*'` で全件）。
- 注方式のスタイルでは、注番号が自動で付きます。欧文の `.` と `,` は注番号の前に、和文の「。」と「、」は後に置きます。欧文の句読点を動かさないときは、`notes-after-punctuation: false` を指定します。

架空の文献データ [`refs.json`](refs.json) を使う例として、Quarto用の [`sample.qmd`](sample.qmd) と、Pandoc用の [`sample.md`](sample.md) があります。スタイルのファイルを同じフォルダーに置くと変換できます。`@tbl-example` のような図表の参照はQuartoの機能なので、Pandoc単体では変換されません。

## 確認した範囲

- 和欧混在スタイル集v0.3.0の5つのスタイルで、目録と引用の出力が、スタイル集の期待値と一致すること
- Quarto 1.12.4でのHTML、Word、Typst（PDF）への変換
- Pandoc 3.15での引用、注、目録の出力

以上を、Linux、macOS、Windowsの自動テストで確かめています。文献はすべて架空のものです。そのうち6件は、Zoteroに取り込み、Better BibTeXの「Better CSL JSON」で書き出したデータでも、出力が変わらないことを確かめました。

## 限界

- HTMLで、引用から目録の項目へのリンクと、引用に重ねたときの書誌の表示は出ません。
- Quartoの `book` と `website`、LaTeX経由のPDFでは確認していません。
- 「編」「ほか」などの用語集（ロケール）は、日本語と英語だけを同梱しています。ほかの言語のスタイルを使うときは、[CSLプロジェクトのロケール](https://github.com/citation-style-language/locales)から該当する `locales-*.xml` を `_extensions/csl-m/` に置いてください。日本語以外のCSL-Mスタイルでは確認していません。
- WindowsのQuartoでは、Windowsの言語設定で表せない文字がフォルダー名にあると変換できません。英語版のWindowsで、日本語を含むフォルダーに置いたときに確認しました。日本語版のWindowsでは確認していません。エラーになるときは、英数字だけのフォルダーに置いてください。
- 文献データは `.json`（CSL JSON）と `.bib` だけに対応します。

## 不具合の報告

[Issues](https://github.com/kotobuki/pandoc-csl-m/issues)に、使ったソフトの版、スタイル名、引用の書き方、該当する文献データ1件（公開できるもの）を添えてください。スタイルの書式についての意見は、[和欧混在スタイル集のDiscussions](https://github.com/kotobuki/csl-ja-mixed/discussions)へお願いします。

## ライセンス

[AGPL-3.0-or-later](LICENSE)です。引用エンジンciteproc-jsを含むため、その条件に合わせました。同梱のロケールとテスト用のデータはCC BY-SA 3.0です。詳しくは [NOTICE.md](NOTICE.md) を見てください。

作成と検証には、AnthropicのClaudeを使用しました。
