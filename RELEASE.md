## Five editor updates

- Library search now finds text in slide tables and chart titles and values. Select a result to jump to the matching object. Existing presentations are indexed locally without changing their saved content.
- Rich text uses the editor’s selection model for notes spanning text and media. In tables, you can resize a row or column with a live preview and select the contents of a single cell.
- Spreadsheet search works as soon as you open a workbook, including when Match case is off. Notes account for frozen rows and columns. Canvas text editing and slide shortcuts use the updated editors’ undo and redo handling.
- Markdown checks the saved document format before renaming a closed document.

## Choose a download

| System | File |
| --- | --- |
| macOS · Apple silicon | `DocNative-0.1.6-mac-arm64.dmg` |
| macOS · Intel | `DocNative-0.1.6-mac-x64.dmg` |
| Windows · x64 | `DocNative-0.1.6-win-x64.exe` |
| Linux · x64 | `DocNative-0.1.6-linux-x86_64.AppImage` |

On macOS, drag DocNative into Applications. On Windows, run the installer. On Linux, make the AppImage executable before launching it.

The macOS packages are ad hoc signed and have no Apple notarization. The Windows installer has no publisher signature. Your operating system may warn or block launch. Check the file against `SHA256SUMS.txt` before installing.

Desktop and browser libraries are separate. Documents stay in the current OS user's local application profile. Cloud backup is opt-in and applies to the library where you set it up.

[Start here](https://github.com/workhold/docnative#quick-start) · [Report a problem](https://github.com/workhold/docnative/issues)
