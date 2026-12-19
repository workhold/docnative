import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(path, 'utf8');
const { version } = JSON.parse(read('package.json'));
const languages = readdirSync('src/locales').filter(name => name.endsWith('.json')).map(name => name.slice(0, -5));
const guides = languages.map(code => code === 'en' ? 'README.md' : 'README.' + (code === 'zh' ? 'zh-CN' : code) + '.md');
const screenshots = ['workspace', 'spreadsheet', 'canvas', 'slides', 'markdown'];

test('Each translated README links to the other guides and all desktop screenshots', () => {
  for (const file of guides) {
    const source = read(file);
    for (const guide of guides) {
      if (guide !== file) assert.ok(source.includes('](' + guide + ')'), file + ' → ' + guide);
    }
    for (const name of screenshots) {
      assert.ok(source.includes('docs/images/' + name + '.png'), file + ' → ' + name);
    }
    for (const [, target] of source.matchAll(/(?:\]\(|(?:href|src)=")([^")]+)/g)) {
      if (!target.startsWith('https:') && !target.startsWith('http:') && !target.startsWith('#')) {
        assert.ok(existsSync(target), file + ' → ' + target);
      }
    }
  }
});

test('All desktop downloads match the current release and checksum list', () => {
  const downloads = ['mac-arm64.dmg', 'mac-x64.dmg', 'win-x64.exe', 'linux-x86_64.AppImage']
    .map(name => 'DocNative-' + version + '-' + name);
  downloads.push('SHA256SUMS.txt');
  for (const name of downloads) {
    assert.ok(read('RELEASE.md').includes(name), name);
    const url = 'https://github.com/workhold/docnative/releases/download/v' + version + '/' + name;
    for (const guide of guides) assert.ok(read(guide).includes('](' + url + ')'), guide + ' → ' + name);
  }
});
