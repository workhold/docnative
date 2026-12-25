<p align="center"><img src="docs/images/icon.svg" width="80" alt=""></p>

<h1 align="center">DocNative</h1>

<p align="center"><strong>文章、表計算、図、スライドを一つのオフラインライブラリに。</strong></p>
<p align="center"><a href="https://github.com/workhold/docnative/releases/latest">デスクトップ版をダウンロード</a> · <a href="#start">クイックスタート</a> · <a href="#screens">画面例</a> · <a href="#dev">開発</a></p>

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-Hant.md) · **日本語** · [Français](README.fr.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Русский](README.ru.md)

![リッチテキスト · 調査計画と標高図](docs/images/workspace.png)

調査計画、装備リスト、発表用のスライドを同じツリーにまとめられます。地名を検索すると、該当する段落、セル、注釈に直接移動できます。DocNative は [Doca](https://github.com/workhold/doca) の 5 種類のエディターを搭載し、アカウントやサーバーなしで使えます。

## デスクトップ版をダウンロード

| 環境 | ファイル | インストール方法 |
| --- | --- | --- |
| macOS · Apple silicon | [Arm64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-mac-arm64.dmg) | DocNative を「アプリケーション」にドラッグします。 |
| macOS · Intel | [x64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-mac-x64.dmg) | DocNative を「アプリケーション」にドラッグします。 |
| Windows · x64 | [Setup EXE](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-win-x64.exe) | インストーラーを実行します。 |
| Linux · x64 | [AppImage](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-linux-x86_64.AppImage) | 実行権限を付けて起動します。 |

[v0.1.6](https://github.com/workhold/docnative/releases/tag/v0.1.6) · [SHA256SUMS.txt](https://github.com/workhold/docnative/releases/download/v0.1.6/SHA256SUMS.txt)

> バージョン 0.1.1 は新しいローカルライブラリを使用します。0.1.0 のライブラリは変更されず、データは引き継がれません。

macOS 版はアドホック署名を使用し、Apple の公証は受けていません。Windows 版は未署名です。OS が警告を表示したり起動をブロックしたりする場合があります。インストール前に SHA-256 の値を確認してください。

<a id="start"></a>

## クイックスタート

1. **場所を検索する。** サンプルで `⌘ K` または `Ctrl K` を押し、`North Ridge` を検索します。矢印キーで候補を選び、Enter で移動します。文書内の検索と置換には `⌘ F` または `Ctrl F` を使います。
2. **文書を整理する。** ツリーの各項目は編集可能な文書です。左上の **+** で最上位の文書を作成します。文書にポインターを合わせ、**+** で子文書を作成します。別の行の中央にドロップするとその配下に移動し、上下の端にドロップすると並べ替えられます。削除した階層は**ゴミ箱**からまとめて復元できます。
3. **注釈を付ける。** テキスト、セル、オブジェクトを選び、注釈を書いて `⌘ Enter` または `Ctrl Enter` で保存します。サイドバーの**注釈**から項目を選ぶと元の位置に戻れます。
4. **よく使う文書を登録する。** 文書上部の星をクリックします。**お気に入り**には登録した文書だけが表示されます。

初期設定は英語です。**Settings → Language（設定 → 言語）** で 5 種類のエディターを一括で切り替えられます。作成した文書や英語のサンプルはそのまま残ります。

<a id="screens"></a>

## 画面例

<table>
<tr>
<td width="50%"><a href="docs/images/markdown.png"><img src="docs/images/markdown.png" alt="Markdown · プレビューと並べて編集"></a><br><b>Markdown · プレビューと並べて編集</b></td>
<td width="50%"><a href="docs/images/spreadsheet.png"><img src="docs/images/spreadsheet.png" alt="表計算 · 装備と数量の管理"></a><br><b>表計算 · 装備と数量の管理</b></td>
</tr>
<tr>
<td width="50%"><a href="docs/images/canvas.png"><img src="docs/images/canvas.png" alt="キャンバス · ルートの計画"></a><br><b>キャンバス · ルートの計画</b></td>
<td width="50%"><a href="docs/images/slides.png"><img src="docs/images/slides.png" alt="スライド · 調査報告"></a><br><b>スライド · 調査報告</b></td>
</tr>
</table>

## 検索とデータの保存

サンプルの **Expedition brief** を開き、画像認識の完了後に `NR-017` を検索すると、標高図に記載された調査番号が見つかります。

本文、画像、注釈で検索結果を絞り込めます。スペースで区切った語はすべて同じ結果に含まれる必要があります。デスクトップ版には英語と簡体字中国語の OCR データが付属し、初回からオフラインで使えます。ローカルに導入済みの Ollama 画像認識モデルで検索用の説明文も作成できます。

**リモート画像認識（任意）**。既定ではローカル OCR を使います。設定でリモートモデルを選び、OpenAI 互換 API または Ollama の URL、モデル名、必要に応じて API キーを入力します。ローカル OCR と併用できます。接続テストでは生成したサンプル画像だけを送信します。同意して保存すると、既存および新規文書の画像を指定したサービスに送信します。料金が発生する場合があります。リモートの API キーには HTTPS が必要です。ブラウザー版は CORS の許可が必要で、キーをメモリにのみ保持します。

**クラウドバックアップ**。「ダウンロード」の横の雲をクリックし、同期フォルダーを選びます。アップロード状況は同期アプリで確認できます。Nutstore、123 Cloud Drive、Koofr などの WebDAV に直接送る場合は、既存フォルダーの HTTPS URL、アカウント、アプリパスワードを入力します。対象は文書ツリー全体または選択した枝で、毎時・毎日・毎週の設定ができます。保存後は雲で即時実行、矢印で設定変更ができます。起動中に実行し、未実行分は次回起動時に一度だけ補います。毎回作成される暗号化されていないファイルは「バックアップを読込」で復元できます。

文書メニューの **クラウド履歴** でバックアップ日時と復元先を選びます。タイトルまたは UUID でも検索でき、最新のものから 12 件ずつ確認できます。ファイル名は変更しないでください。「バックアップを読込」では全体または子文書を含めずに 1 件だけ復元できます。名前変更、移動、別のライブラリでの初回復元でも UUID は維持されます。同じ UUID がすでにある場合、元の文書はそのまま残り、コピーには新しい UUID が付きます。

文書、添付ファイル、お気に入り、注釈は端末のプロファイル内の IndexedDB に保存されます。ブラウザー版はプロファイルとオリジンごとに別のライブラリを使います。サイトデータを消去するとゴミ箱も含めて削除されます。バックアップするにはアプリを終了し、下記のフォルダー全体をコピーしてください。

| 環境 | DocNative |
| --- | --- |
| macOS | `~/Library/Application Support/DocNative` |
| Windows | `%APPDATA%\DocNative` |
| Linux | `$XDG_CONFIG_HOME/DocNative` ( `~/.config/DocNative` ) |

## ショートカット

| 操作 | macOS | Windows / Linux |
| --- | --- | --- |
| ライブラリを検索 | ⌘ K | Ctrl K |
| 文書内の検索と置換 | ⌘ F | Ctrl F |
| 今すぐ保存 | ⌘ S | Ctrl S |
| 注釈を保存 | ⌘ Enter | Ctrl Enter |
| サイドバーの切り替え | ⌘ `\` | Ctrl `\` |
| フォーカス中の項目名を変更 | F2 | F2 |

<a id="dev"></a>

## 開発

Node.js 24 · pnpm 11.25.0

```sh
git clone https://github.com/workhold/docnative.git
cd docnative
pnpm install --frozen-lockfile
pnpm desktop
```

`pnpm dev` で [Web 版](http://127.0.0.1:4177) を起動します。Web 版の OCR は macOS Vision と Swift コマンドラインツールを使用します。`pnpm check` と `pnpm test` で検証し、`pnpm desktop:pack` で `release/` にインストーラーを作成します。

[CONTRIBUTING.md](CONTRIBUTING.md) · [MIT](LICENSE) © 2026 smartdoca
