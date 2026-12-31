# ライセンスと出典

## プログラム

Copyright (C) 2026-2027 Shigeru Kobayashi

AGPL-3.0-or-later。全文は [`LICENSE`](LICENSE) にあります。

## 同梱しているソフトウェア

- `_extensions/csl-m/citeproc.cjs`：[citeproc-js](https://github.com/Juris-M/citeproc-js) 2.5.0（Copyright (c) 2009-2019 Frank Bennett）。npmの `citeproc` に含まれる `citeproc_commonjs.js` の無改変の写しです。CPAL 1.0以降またはAGPL 3.0以降のうち、ここではAGPLを選んでいます。元の表示は `_extensions/csl-m/LICENSE-citeproc-js.txt` にあります

## 同梱しているデータ（CC BY-SA 3.0）

https://creativecommons.org/licenses/by-sa/3.0/

- `_extensions/csl-m/locales-*.xml`：[CSLプロジェクトのロケール](https://github.com/citation-style-language/locales)（無改変）。作成者は各ファイルにあります
- `test/fixtures/`：[和欧混在スタイル集](https://github.com/kotobuki/csl-ja-mixed) v0.3.0のスタイル、テスト用の文献、期待値（テスト専用）。スタイルは、CSLプロジェクトのスタイルを Shigeru Kobayashi が改変した非公式版です。元の作成者は各ファイルにあります
- `refs.json` と `test/fixtures/better-csl-json.json`：上のテスト用の文献から抜き出し、キーを変えたもの
