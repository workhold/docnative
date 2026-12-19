const { devDependencies } = require('../package.json');

module.exports = {
  appId: 'org.workhold.docnative',
  productName: 'DocNative',
  directories: { app: '.desktop/app', output: 'release', buildResources: '.desktop/icons' },
  electronVersion: devDependencies.electron,
  ...(process.env.DOCNATIVE_ELECTRON_DIST ? { electronDist: process.env.DOCNATIVE_ELECTRON_DIST } : {}),
  // Vite has bundled every renderer dependency. The sandbox bridge needs only Electron.
  beforeBuild: async () => false,
  asar: true,
  artifactName: 'DocNative-${version}-${os}-${arch}.${ext}',
  icon: 'icon.png',
  files: ['dist/**/*', 'desktop/*.cjs', 'package.json', 'LICENSE'],
  extraResources: [
    { from: 'LICENSE', to: 'DocNative-LICENSE.txt' },
    { from: '.desktop/app/dist/THIRD-PARTY-NOTICES.md', to: 'THIRD-PARTY-NOTICES.md' },
  ],
  mac: { target: 'dmg', identity: '-', hardenedRuntime: false, notarize: false, category: 'public.app-category.productivity' },
  dmg: { sign: false },
  win: { target: 'nsis' },
  nsis: { oneClick: false, allowToChangeInstallationDirectory: true, deleteAppDataOnUninstall: false },
  linux: { target: 'AppImage', category: 'Office' },
};
