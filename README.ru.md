<p align="center"><img src="docs/images/icon.svg" width="80" alt=""></p>

<h1 align="center">DocNative</h1>

<p align="center"><strong>Локальная библиотека для текстов, таблиц, схем и презентаций.</strong></p>
<p align="center"><a href="https://github.com/workhold/docnative/releases/latest">Скачать приложение</a> · <a href="#start">Быстрый старт</a> · <a href="#screens">Снимки экрана</a> · <a href="#dev">Разработка</a></p>

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md) · [Français](README.fr.md) · [한국어](README.ko.md) · [Español](README.es.md) · **Русский**

![Форматированный текст · План экспедиции и профиль высот](docs/images/workspace.png)

Соберите план экспедиции, список снаряжения и презентацию в одном дереве документов. Найдите название места и перейдите прямо к нужному абзацу, ячейке или заметке. DocNative объединяет пять редакторов [Doca](https://github.com/workhold/doca) и работает без учётной записи и сервера.

## Скачать приложение

| Система | Файл | Установка |
| --- | --- | --- |
| macOS · Apple silicon | [Arm64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.0/DocNative-0.1.0-mac-arm64.dmg) | Перетащите DocNative в папку «Программы». |
| macOS · Intel | [x64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.0/DocNative-0.1.0-mac-x64.dmg) | Перетащите DocNative в папку «Программы». |
| Windows · x64 | [Setup EXE](https://github.com/workhold/docnative/releases/download/v0.1.0/DocNative-0.1.0-win-x64.exe) | Запустите установщик. |
| Linux · x64 | [AppImage](https://github.com/workhold/docnative/releases/download/v0.1.0/DocNative-0.1.0-linux-x86_64.AppImage) | Разрешите выполнение файла и запустите его. |

[v0.1.0](https://github.com/workhold/docnative/releases/tag/v0.1.0) · [SHA256SUMS.txt](https://github.com/workhold/docnative/releases/download/v0.1.0/SHA256SUMS.txt)

В сборках для macOS используется локальная подпись ad hoc. Они не прошли нотариальную проверку Apple. Установщик для Windows не подписан. Система может показать предупреждение или заблокировать запуск. Перед установкой сверьте контрольную сумму SHA-256.

<a id="start"></a>

## Быстрый старт

1. **Найдите место.** В демонстрационной библиотеке нажмите `⌘ K` или `Ctrl K` и введите `North Ridge`. Выберите результат стрелками и нажмите Enter. Для поиска и замены в документе используйте `⌘ F` или `Ctrl F`.
2. **Упорядочите документы.** Наведите указатель на документ и нажмите **+**, чтобы создать вложенный документ. Перетащите его в середину другой строки для вложения или на край для изменения порядка. Удалённую ветку можно целиком восстановить из корзины.
3. **Оставьте заметку.** Выделите текст, ячейку или объект, добавьте заметку и сохраните её с помощью `⌘ Enter` или `Ctrl Enter`. Откройте раздел **Заметки** на боковой панели и нажмите на заметку, чтобы вернуться к исходному фрагменту.
4. **Сохраните важное.** Нажмите звёздочку в верхней части документа. В разделе **Избранное** появятся только отмеченные документы без родительских папок.

По умолчанию интерфейс на английском языке. Выберите **Settings → Language (Настройки → Язык)**, чтобы сменить язык всех пяти редакторов. Текст ваших документов и англоязычных примеров останется прежним.

<a id="screens"></a>

## Снимки экрана

<table>
<tr>
<td width="50%"><a href="docs/images/markdown.png"><img src="docs/images/markdown.png" alt="Markdown · Предпросмотр рядом с текстом"></a><br><b>Markdown · Предпросмотр рядом с текстом</b></td>
<td width="50%"><a href="docs/images/spreadsheet.png"><img src="docs/images/spreadsheet.png" alt="Таблица · Учёт снаряжения"></a><br><b>Таблица · Учёт снаряжения</b></td>
</tr>
<tr>
<td width="50%"><a href="docs/images/canvas.png"><img src="docs/images/canvas.png" alt="Холст · План маршрута"></a><br><b>Холст · План маршрута</b></td>
<td width="50%"><a href="docs/images/slides.png"><img src="docs/images/slides.png" alt="Слайды · Отчёт об экспедиции"></a><br><b>Слайды · Отчёт об экспедиции</b></td>
</tr>
</table>

## Поиск и хранение данных

Откройте **Expedition brief**. Когда распознавание завершится, введите `NR-017`, чтобы найти номер экспедиции на графике высот.

Фильтруйте результаты по тексту, изображениям и заметкам. Слова, разделённые пробелами, должны встречаться в одном результате. В приложение входят данные OCR для английского и упрощённого китайского. Распознавание работает без сети с первого запуска. Для поиска по описаниям изображений можно подключить установленную на компьютере модель Ollama с поддержкой изображений.

Документы, вложения, избранное и заметки хранятся в IndexedDB в локальном профиле приложения. Веб-версия использует отдельную библиотеку для каждого профиля браузера и адреса сайта. При очистке данных сайта удаляются и библиотека, и корзина. Автоматической синхронизации, облачного резервного копирования и автоматического переноса из браузера нет. Для резервного копирования закройте приложение и скопируйте всю папку профиля.

| Система | DocNative |
| --- | --- |
| macOS | `~/Library/Application Support/DocNative` |
| Windows | `%APPDATA%\DocNative` |
| Linux | `$XDG_CONFIG_HOME/DocNative` ( `~/.config/DocNative` ) |

## Сочетания клавиш

| Действие | macOS | Windows / Linux |
| --- | --- | --- |
| Поиск по библиотеке | ⌘ K | Ctrl K |
| Поиск и замена в документе | ⌘ F | Ctrl F |
| Сохранить сейчас | ⌘ S | Ctrl S |
| Сохранить заметку | ⌘ Enter | Ctrl Enter |
| Показать или скрыть боковую панель | ⌘ `\` | Ctrl `\` |
| Переименовать выбранный элемент | F2 | F2 |

<a id="dev"></a>

## Разработка

Node.js 24 · pnpm 11.25.0

```sh
git clone https://github.com/workhold/docnative.git
cd docnative
pnpm install --frozen-lockfile
pnpm desktop
```

Команда `pnpm dev` запускает [веб-версию](http://127.0.0.1:4177). Для распознавания текста в ней нужны macOS Vision и инструменты командной строки Swift. Выполните `pnpm check` и `pnpm test` для проверки кода. Команда `pnpm desktop:pack` создаёт установщик в папке `release/`.

[CONTRIBUTING.md](CONTRIBUTING.md) · [MIT](LICENSE) © 2026 smartdoca
