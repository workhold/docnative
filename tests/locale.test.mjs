import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runnerImport } from 'vite';

const { module: i18n } = await runnerImport('./src/i18n.ts', { configFile: false });
const catalog = lang => JSON.parse(readFileSync(new URL('../src/locales/' + lang + '.json', import.meta.url), 'utf8'));
const tokens = value => value.match(/\{\w+\}/g)?.sort() ?? [];

test('All eight locales cover English keys and placeholders', () => {
  const reference = catalog('en');
  assert.equal(Object.keys(i18n.localeNames).length, 8);
  for (const lang of Object.keys(i18n.localeNames)) {
    const messages = catalog(lang);
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(reference).sort());
    for (const [key, value] of Object.entries(messages)) {
      assert.match(key, /^[a-z][a-z0-9.]+$/);
      assert.ok(value.trim(), lang + ' ' + key);
      assert.deepEqual(tokens(value), tokens(reference[key]), lang + ' ' + key);
    }
  }
});

test('English default, regional language tags, plural forms and literal user text', () => {
  assert.equal(i18n.getLocale(), 'en');
  assert.equal(i18n.matchLocale('zh_HK'), 'zh-Hant');
  assert.equal(i18n.matchLocale('fr-CA'), 'fr');
  assert.equal(i18n.matchLocale('unknown'), 'en');
  assert.equal(i18n.t('search.match', { count: 1 }), '1 match');
  assert.equal(i18n.t('search.match', { count: 2 }), '2 matches');
  i18n.setLocale('ja');
  assert.equal(i18n.t('nav.new'), '新しい文書');
  assert.ok(i18n.t('nav.actions', { name: 'A {name} $& 中文' }).includes('A {name} $& 中文'));
});
