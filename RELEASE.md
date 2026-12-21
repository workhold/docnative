## Cloud backups, file imports and image search

- Click the cloud beside **Download** to back up your entire document tree or selected branches. Choose a synced folder or upload directly to Nutstore, 123 Cloud Drive, Koofr or another WebDAV service. For synced folders, check the upload status in your drive app.
- Back up on demand, hourly, daily or weekly. DocNative runs scheduled backups while open and catches up once after a missed period.
- Restore a `.docnative.gz` file as new copies under the location you choose. Backups are unencrypted and include documents, local attachments, stars and saved notes. Trash and app settings are excluded.
- Import Office files, Markdown, PDFs and images from the new document dialog. Rich text and Markdown titles now follow the first line.
- Use local OCR by default or opt in to image descriptions from an OpenAI-compatible or Ollama service. Enabling a remote service sends existing and new document images to that service.

## Choose a download

| System | File |
| --- | --- |
| macOS · Apple silicon | `DocNative-0.1.3-mac-arm64.dmg` |
| macOS · Intel | `DocNative-0.1.3-mac-x64.dmg` |
| Windows · x64 | `DocNative-0.1.3-win-x64.exe` |
| Linux · x64 | `DocNative-0.1.3-linux-x86_64.AppImage` |

On macOS, drag DocNative into Applications. On Windows, run the installer. On Linux, make the AppImage executable before launching it.

The macOS packages are ad hoc signed and have no Apple notarization. The Windows installer has no publisher signature. Your operating system may warn or block launch. Check the file against `SHA256SUMS.txt` before installing.

Desktop and browser libraries are separate. Documents stay in the current OS user's local application profile. Cloud backup is opt-in and applies to the library where you set it up.

[Start here](https://github.com/workhold/docnative#quick-start) · [Report a problem](https://github.com/workhold/docnative/issues)
