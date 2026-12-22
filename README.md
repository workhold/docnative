<p align="center"><img src="docs/images/icon.svg" width="80" alt=""></p>

<h1 align="center">DocNative</h1>

<p align="center"><strong>One offline library for writing, spreadsheets, diagrams and slides.</strong></p>
<p align="center">
  <a href="https://github.com/workhold/docnative/releases/latest">Download for desktop</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#editors">Screenshots</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

**English** · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md) · [Français](README.fr.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Русский](README.ru.md)

![DocNative desktop showing an expedition brief, a highlighted passage, an elevation profile and the document tree](docs/images/workspace.png)

Keep a field guide, a gear list and a presentation together. Search for a place name across the entire trip, then jump straight to a paragraph, a spreadsheet cell or a note. DocNative runs on your computer without an account or a server. Its five editors come from [Doca](https://github.com/workhold/doca).

## Download

| Platform | Installer | How to install |
| --- | --- | --- |
| macOS · Apple silicon | [Arm64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.5/DocNative-0.1.5-mac-arm64.dmg) | Drag DocNative to Applications. |
| macOS · Intel | [x64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.5/DocNative-0.1.5-mac-x64.dmg) | Drag DocNative to Applications. |
| Windows · x64 | [Setup EXE](https://github.com/workhold/docnative/releases/download/v0.1.5/DocNative-0.1.5-win-x64.exe) | Run the installer. |
| Linux · x64 | [AppImage](https://github.com/workhold/docnative/releases/download/v0.1.5/DocNative-0.1.5-linux-x86_64.AppImage) | Make the file executable and launch it. |

[Release notes](https://github.com/workhold/docnative/releases/tag/v0.1.5) · [SHA-256 checksums](https://github.com/workhold/docnative/releases/download/v0.1.5/SHA256SUMS.txt)

> Version 0.1.1 starts a new local library. It leaves the 0.1.0 library untouched and does not import it.

The macOS builds use ad hoc signatures and have no Apple notarization. The Windows installer is unsigned. Your OS may show a warning or block launch. Check the download against the published checksum before installing.

## Quick start

1. **Find a place.** Open the sample library and press `⌘ K` or `Ctrl K`. Search for `North Ridge`, choose a result with the arrow keys and press Enter.
2. **Build a tree.** Every item in the tree is an editable document. Use the **+** beside DocNative to create a top-level document. Hover over a document and click **+** to create a child. Drop a row in the middle of another row to nest it, or on an edge to reorder it. Restore deleted branches from **Trash**.
3. **Leave a note.** Select text, a cell or an object and add a note. Open **Notes** in the sidebar to see the whole library. Click a note to return to its source.
4. **Keep a shortlist.** Star a document to put it in **Starred**. Only starred documents appear there.

The interface starts in English. Choose **Settings → Language** to switch all five editors. Your documents and the English sample content keep their original language.

## Editors

The workspace above shows the rich text editor. Open any screenshot below for a full-size view of the desktop app.

<table>
<tr>
<td width="50%"><a href="docs/images/markdown.png"><img src="docs/images/markdown.png" alt="Markdown field guide with live preview"></a><br><b>Markdown</b> · Write next to a live preview.</td>
<td width="50%"><a href="docs/images/spreadsheet.png"><img src="docs/images/spreadsheet.png" alt="Equipment inventory spreadsheet"></a><br><b>Spreadsheet</b> · Track equipment and quantities.</td>
</tr>
<tr>
<td><a href="docs/images/canvas.png"><img src="docs/images/canvas.png" alt="An itinerary laid out on a canvas"></a><br><b>Canvas</b> · Map out a route.</td>
<td><a href="docs/images/slides.png"><img src="docs/images/slides.png" alt="Field report cover slide"></a><br><b>Slides</b> · Present the trip report.</td>
</tr>
</table>

## Import and backup

Click **+** at the top of the sidebar or beside a parent document. Choose **Upload file**, select a document type and choose a local file. You can edit the title before importing. The new document opens automatically.

| Destination | Files |
| --- | --- |
| Rich text | DOCX, Markdown, PDF |
| Markdown | UTF-8 Markdown, PDF |
| Spreadsheet | XLSX |
| Canvas | PNG, JPEG, WebP or SVG as one image layer |
| Slides | PPTX |

Complex Office and PDF layouts may change. External Markdown resources are not downloaded automatically.

Open **Backup and restore** from the tree header or a document menu. Back up the entire tree or select branches. Each selection includes all descendants. The unencrypted `.docnative.gz` file contains documents, local attachments, stars and saved notes. Trash and app settings are excluded. The uncompressed size limit is 1 GiB.

Choose **Load backup** and open the file. Select the entire archive or one document without its descendants. Choose the top level or a parent document. Restoring adds new local copies and leaves existing documents intact.

**Cloud backup.** Click the cloud beside **Download**. Select a folder already synced by Baidu Netdisk, Alipan, OneDrive, Google Drive, Dropbox or iCloud Drive. Check upload status in that app. For direct uploads, use Nutstore, 123 Cloud Drive, Koofr or another WebDAV service with an existing HTTPS folder URL, account and app password. The desktop app uses system credential storage where available. Browser passwords last for the session and the server must allow CORS.

Save a selection and choose manual, hourly, daily or weekly backups. Click the cloud to back up immediately or its arrow to change the rule. The app creates a separate file each time. It runs schedules while open and catches up once after a missed period.

Open **Cloud history** from a document menu to pick a backup time and restore just that document. For a missing document, use **Backup and restore** → **Cloud history** to search by title or UUID. The app checks 12 backups at a time, newest first, in the configured folder. Keep the original filenames. Synced folders reflect the files available on this device. WebDAV needs directory listing and read access.

The document UUID survives renames, moves and the first restore into a different library. If the UUID already exists locally, including in Trash, the restored copy gets a new UUID and independent history. History records backup snapshots. Edits between backups are not synced.

## Search and storage

To try image search, open **Expedition brief** and let OCR finish. Search for `NR-017` to find the survey number printed inside the elevation profile.

- **Text, notes and images.** Filter search results by source. Separate words with spaces to require them in the same result. The desktop app includes English and Simplified Chinese OCR data and works offline from the first launch. For image descriptions, optionally point Settings to an installed local Ollama vision model.
- **Remote vision (optional).** In **Settings → Recognition method**, choose a remote model alone or with local OCR. Select OpenAI compatible or Ollama, then enter the model ID, service URL and optional API key. **Test connection** sends one generated image. Once you confirm and save, DocNative sends images from existing and new documents to that service for indexing. Charges may apply. Local OCR remains the default. Use HTTPS for remote API keys. The browser preview requires CORS and keeps the key in memory only.
- **Local data.** Documents, attachments, stars and notes live in IndexedDB in your desktop profile. The browser preview has a separate library per browser profile and origin. Clearing site data also removes that library and its trash.
- **Entire profile.** Quit DocNative before copying the entire profile, including trash and settings.

| OS | Desktop profile |
| --- | --- |
| macOS | `~/Library/Application Support/DocNative` |
| Windows | `%APPDATA%\DocNative` |
| Linux | `$XDG_CONFIG_HOME/DocNative` or `~/.config/DocNative` |

## Shortcuts

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| Search the library | ⌘ K | Ctrl K |
| Find and replace in the editor | ⌘ F | Ctrl F |
| Save now | ⌘ S | Ctrl S |
| Save a note | ⌘ Enter | Ctrl Enter |
| Toggle sidebar | ⌘ `\` | Ctrl `\` |
| Rename the focused tree item | F2 | F2 |

## Development

Use Node.js 24 and pnpm 11.25.0. Installers include the runtime. These commands are for building from source.

```sh
git clone https://github.com/workhold/docnative.git
cd docnative
pnpm install --frozen-lockfile
pnpm desktop
```

For the [browser preview](http://127.0.0.1:4177), run `pnpm dev`. Its OCR uses macOS Vision and requires Swift command line tools. Packaged desktop builds use bundled Tesseract.js on all three platforms.

Run `pnpm check` and `pnpm test` before submitting a change. Run `pnpm desktop:pack` to build a local installer in `release/`. See [Contributing](CONTRIBUTING.md) for translation, screenshot and release instructions.

## License

[MIT](LICENSE) © 2026 smartdoca. The desktop bundle includes third-party notices for the editor packages, OCR resources and other dependencies.
