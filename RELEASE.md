## Rich text block menus

- The block menu now has an opaque background over the sidebar. Selected controls, destructive actions and insert icons use the editor’s colors in light and dark mode.
- The menu stays within the window when there is little space above or below the block. The handle tooltip stays out of the way while the menu is open.

## Choose a download

| System | File |
| --- | --- |
| macOS · Apple silicon | `DocNative-0.1.4-mac-arm64.dmg` |
| macOS · Intel | `DocNative-0.1.4-mac-x64.dmg` |
| Windows · x64 | `DocNative-0.1.4-win-x64.exe` |
| Linux · x64 | `DocNative-0.1.4-linux-x86_64.AppImage` |

On macOS, drag DocNative into Applications. On Windows, run the installer. On Linux, make the AppImage executable before launching it.

The macOS packages are ad hoc signed and have no Apple notarization. The Windows installer has no publisher signature. Your operating system may warn or block launch. Check the file against `SHA256SUMS.txt` before installing.

Desktop and browser libraries are separate. Documents stay in the current OS user's local application profile. Cloud backup is opt-in and applies to the library where you set it up.

[Start here](https://github.com/workhold/docnative#quick-start) · [Report a problem](https://github.com/workhold/docnative/issues)
