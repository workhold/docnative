<p align="center"><img src="docs/images/icon.svg" width="80" alt=""></p>

<h1 align="center">DocNative</h1>

<p align="center"><strong>在同一個離線文件庫中寫作、製作試算表、繪圖和建立簡報。</strong></p>
<p align="center"><a href="https://github.com/workhold/docnative/releases/latest">下載桌面版</a> · <a href="#start">快速入門</a> · <a href="#screens">桌面版畫面</a> · <a href="#dev">本機開發</a></p>

[English](README.md) · [简体中文](README.zh-CN.md) · **繁體中文** · [日本語](README.ja.md) · [Français](README.fr.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Русский](README.ru.md)

![格式化文字 · 考察計畫與海拔剖面圖](docs/images/workspace.png)

將考察計畫、裝備清單和簡報放在同一個文件樹中。搜尋地名，就能跳到對應的段落、儲存格或註解。DocNative 整合 [Doca](https://github.com/workhold/doca) 的五種編輯器，安裝後即可使用，無須帳號或伺服器。

## 下載桌面版

| 平台 | 安裝檔 | 安裝方式 |
| --- | --- | --- |
| macOS · Apple silicon | [Arm64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.4/DocNative-0.1.4-mac-arm64.dmg) | 將 DocNative 拖到「應用程式」。 |
| macOS · Intel | [x64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.4/DocNative-0.1.4-mac-x64.dmg) | 將 DocNative 拖到「應用程式」。 |
| Windows · x64 | [Setup EXE](https://github.com/workhold/docnative/releases/download/v0.1.4/DocNative-0.1.4-win-x64.exe) | 執行安裝程式。 |
| Linux · x64 | [AppImage](https://github.com/workhold/docnative/releases/download/v0.1.4/DocNative-0.1.4-linux-x86_64.AppImage) | 賦予檔案執行權限後開啟。 |

[v0.1.4](https://github.com/workhold/docnative/releases/tag/v0.1.4) · [SHA256SUMS.txt](https://github.com/workhold/docnative/releases/download/v0.1.4/SHA256SUMS.txt)

> 0.1.1 版啟用新的本機文件庫，保留 0.1.0 的舊文件庫，不匯入舊資料。

macOS 版採用臨時簽章，未經 Apple 公證。Windows 安裝檔未簽署。系統可能顯示警告或阻止啟動，安裝前請比對 SHA-256 校驗值。

<a id="start"></a>

## 快速入門

1. **試試搜尋。** 在範例庫按 `⌘ K` 或 `Ctrl K`，輸入 `North Ridge`，以方向鍵選取結果，再按 Enter 前往。使用 `⌘ F` 或 `Ctrl F` 在文件內尋找及取代。
2. **整理文件。** 樹狀清單中的每一項都是可編輯的文件。按左上角的 **+** 新增最上層文件。將滑鼠移到文件上，按 **+** 新增子文件。拖到另一列中央即可移入該文件，拖到上、下邊緣可調整順序。可從**資源回收筒**還原整個分支。
3. **加入註解。** 選取文字、儲存格或物件後新增註解，按 `⌘ Enter` 或 `Ctrl Enter` 儲存。從側欄的**註解**檢視所有註解，按一下即可回到原處。
4. **收藏常用文件。** 按下文件頂端的星號。**收藏**僅顯示加上星號的文件。

預設介面為英文。在 **Settings → Language（設定 → 介面語言）** 切換語言時，五種編輯器會一併更新，文件和英文範例保留原文。

<a id="screens"></a>

## 桌面版畫面

<table>
<tr>
<td width="50%"><a href="docs/images/markdown.png"><img src="docs/images/markdown.png" alt="Markdown · 並排編輯與預覽"></a><br><b>Markdown · 並排編輯與預覽</b></td>
<td width="50%"><a href="docs/images/spreadsheet.png"><img src="docs/images/spreadsheet.png" alt="試算表 · 追蹤裝備與數量"></a><br><b>試算表 · 追蹤裝備與數量</b></td>
</tr>
<tr>
<td width="50%"><a href="docs/images/canvas.png"><img src="docs/images/canvas.png" alt="畫布 · 規劃沿途停靠點"></a><br><b>畫布 · 規劃沿途停靠點</b></td>
<td width="50%"><a href="docs/images/slides.png"><img src="docs/images/slides.png" alt="簡報 · 展示考察報告"></a><br><b>簡報 · 展示考察報告</b></td>
</tr>
</table>

## 搜尋與本機資料

開啟範例文件 **Expedition brief**，等圖片辨識完成後搜尋 `NR-017`，就能找到海拔剖面圖中的考察編號。

依照內文、圖片或註解篩選結果。以空格分隔的關鍵字須出現在同一筆結果中。桌面版內建英文和簡體中文 OCR 資料，第一次啟動即可離線辨識。也能在設定中指定本機已安裝的 Ollama 視覺模型，產生可供搜尋的圖片描述。

**遠端視覺模型（選用）**。預設使用本機 OCR。在設定中選擇遠端視覺模型，可搭配本機 OCR。選擇 OpenAI 相容介面或 Ollama，填入模型名稱、服務網址及選用的 API 金鑰。測試連線只會送出一張自動產生的範例圖。勾選同意並儲存後，程式會將現有與新增文件中的圖片傳送至指定服務，可能產生費用。遠端金鑰需透過 HTTPS 傳送。網頁版需要服務端允許跨來源請求，金鑰只保留在記憶體中。

**雲端備份**。按一下「下載」旁的雲朵，選擇網盤用戶端的同步資料夾，並在用戶端查看上傳進度。若要直接上傳至堅果雲、123 雲端硬碟、Koofr 或其他 WebDAV 服務，請填入現有資料夾的 HTTPS 位址、帳號及應用程式密碼。可選擇整棵文件樹或指定分支，設定每小時、每天或每週備份。儲存後按雲朵立即備份，按箭頭修改設定。應用程式開啟時會執行排程，錯過的備份會在下次開啟時補做一次。每次都會產生獨立的未加密檔案，可用「載入備份」還原。

從文件選單開啟 **雲端歷程**，選擇備份時間及還原位置。也可以依標題或 UUID 尋找文件，每次查看 12 份備份。請保留原始檔名。「載入備份」可還原全部或單一文件（不含子文件）。重新命名、移動或首次在其他文件庫還原時會保留 UUID。若本機已有相同 UUID，還原的副本會取得新 UUID，並保留原文件。

文件、附件、收藏和註解都存放在本機設定檔的 IndexedDB。瀏覽器預覽版依瀏覽器設定檔與網站位址分開儲存，清除網站資料也會清除該文件庫及資源回收筒。備份前請完全結束程式，再複製下方整個資料夾。

| 平台 | DocNative |
| --- | --- |
| macOS | `~/Library/Application Support/DocNative` |
| Windows | `%APPDATA%\DocNative` |
| Linux | `$XDG_CONFIG_HOME/DocNative` ( `~/.config/DocNative` ) |

## 快速鍵

| 操作 | macOS | Windows / Linux |
| --- | --- | --- |
| 搜尋文件庫 | ⌘ K | Ctrl K |
| 在文件內尋找及取代 | ⌘ F | Ctrl F |
| 立即儲存 | ⌘ S | Ctrl S |
| 儲存註解 | ⌘ Enter | Ctrl Enter |
| 顯示或隱藏側欄 | ⌘ `\` | Ctrl `\` |
| 重新命名目前的樹狀項目 | F2 | F2 |

<a id="dev"></a>

## 本機開發

Node.js 24 · pnpm 11.25.0

```sh
git clone https://github.com/workhold/docnative.git
cd docnative
pnpm install --frozen-lockfile
pnpm desktop
```

使用 `pnpm dev` 開啟 [Web 預覽](http://127.0.0.1:4177)。網頁版 OCR 使用 macOS Vision，需要 Swift 命令列工具。執行 `pnpm check` 和 `pnpm test` 檢查程式碼，以 `pnpm desktop:pack` 將安裝檔輸出至 `release/`。

[CONTRIBUTING.md](CONTRIBUTING.md) · [MIT](LICENSE) © 2026 smartdoca
