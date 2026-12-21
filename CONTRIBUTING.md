# Contributing to DocNative

Start a [discussion in an issue](https://github.com/workhold/docnative/issues) for a proposed change or a reproducible bug. Include your OS, architecture, DocNative version, interface language, editor type and the shortest steps that reproduce the problem. Use invented data. Please keep personal documents, application profiles, tokens and local model responses out of issues and pull requests.

## Run a clean checkout

Use Node.js 24 and pnpm 11.25.0, as in the [desktop workflow](.github/workflows/desktop.yml).

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
```

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the Vite development server at http://127.0.0.1:4177. |
| `pnpm preview` | Serve the last web build on the same port. Stop the dev server first. |
| `pnpm desktop` | Build the renderer and run the desktop application. |
| `pnpm screenshots` | Render the five sample documents with Electron in a temporary profile and refresh `docs/images/`. |
| `pnpm desktop:pack` | Create an installer for the host platform in `release/`. |

The normal desktop command opens the local DocNative profile. Back it up before testing a database change. Use a separate browser profile or port for destructive web tests. The automated tests use an in-memory IndexedDB.

## Where to make changes

- [Library and persistence](src/db.ts) handles the document tree, trash, local assets and editor checkpoints. Preserve existing records and cover migrations with tests.
- [Editors](src/editors/) integrate the five [Doca packages](https://github.com/workhold/doca). Check save, reopen, search, note creation and navigation after an editor change. Test a document with an attachment.
- [Image recognition](src/recognition.ts) runs local OCR by default. The [vision client](src/vision-api.ts) supports optional remote processing. Test against a loopback stub and keep service keys out of logs, search data and backups. The [desktop staging script](scripts/stage-desktop.mjs) ships the worker, WebAssembly and language data.
- [Desktop](desktop/) contains the sandboxed window, close handshake, protocol and installer settings. The packaged app loads static files through its own protocol. It does not need Vite.

## Translate the app

English is the source language. Update [the English catalog](src/locales/en.json) and the other [locale files](src/locales/) in the same change. Keep interpolation names such as `{name}` intact. Use `t()` for visible messages and accessibility labels, and subscribe with `useLocale()` in independently rendered components. Keep document titles and user content separate from translated UI strings.

Run `pnpm test` to verify keys and placeholders. Switch languages with an editor open, check narrow layouts and confirm that the selection and saved content survive reopening. Keep the README language links and names consistent with [Doca](https://github.com/workhold/doca).

## Maintainer release checklist

1. Update the version in `package.json`, the installer links in each README and the notes in [RELEASE.md](RELEASE.md).
2. Run the checks above. Review each screenshot at full size. Use a clean profile to test the packaged app offline.
3. Run **Desktop installers** from Actions on the intended commit. The workflow tests and packages both macOS architectures, Windows x64 and Linux x64. It creates a draft with the four installers and `SHA256SUMS.txt`.
4. Verify the draft target, asset names, checksums and signing disclosures. Publish the draft only after review. Use a new version for subsequent changes to distributed binaries.
