<p align="center"><img src="docs/images/icon.svg" width="80" alt=""></p>

<h1 align="center">DocNative</h1>

<p align="center"><strong>Una biblioteca sin conexión para textos, hojas de cálculo, diagramas y presentaciones.</strong></p>
<p align="center"><a href="https://github.com/workhold/docnative/releases/latest">Descargar la aplicación</a> · <a href="#start">Primeros pasos</a> · <a href="#screens">Capturas de pantalla</a> · <a href="#dev">Desarrollo</a></p>

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md) · [Français](README.fr.md) · [한국어](README.ko.md) · **Español** · [Русский](README.ru.md)

![Texto enriquecido · Plan de la expedición y perfil de elevación](docs/images/workspace.png)

Organiza el plan de una expedición, el inventario y la presentación en un mismo árbol de documentos. Busca un lugar para abrir el párrafo, la celda o la nota que lo menciona. DocNative integra los cinco editores de [Doca](https://github.com/workhold/doca) y funciona sin cuenta ni servidor.

## Descargar la aplicación

| Sistema | Archivo | Instalación |
| --- | --- | --- |
| macOS · Apple silicon | [Arm64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-mac-arm64.dmg) | Arrastra DocNative a Aplicaciones. |
| macOS · Intel | [x64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-mac-x64.dmg) | Arrastra DocNative a Aplicaciones. |
| Windows · x64 | [Setup EXE](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-win-x64.exe) | Ejecuta el instalador. |
| Linux · x64 | [AppImage](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-linux-x86_64.AppImage) | Dale permiso de ejecución al archivo y ábrelo. |

[v0.1.6](https://github.com/workhold/docnative/releases/tag/v0.1.6) · [SHA256SUMS.txt](https://github.com/workhold/docnative/releases/download/v0.1.6/SHA256SUMS.txt)

> La versión 0.1.1 crea una biblioteca local nueva. La biblioteca de la versión 0.1.0 se conserva y sus datos no se importan.

Las versiones para macOS llevan una firma ad hoc y carecen de notarización de Apple. El instalador para Windows no está firmado. El sistema puede mostrar una advertencia o bloquear el inicio. Comprueba la suma SHA-256 antes de instalar.

<a id="start"></a>

## Primeros pasos

1. **Busca un lugar.** En la biblioteca de ejemplo, pulsa `⌘ K` o `Ctrl K` y busca `North Ridge`. Selecciona un resultado con las flechas y pulsa Intro. Para buscar y reemplazar en el documento, usa `⌘ F` o `Ctrl F`.
2. **Organiza el árbol.** Cada elemento del árbol es un documento editable. Pulsa **+** junto a DocNative para crear un documento de primer nivel. Pasa el puntero sobre un documento y pulsa **+** para crear un subdocumento. Suéltalo en el centro de otra fila para anidarlo o en el borde para cambiar el orden. Puedes restaurar una rama completa desde la **Papelera**.
3. **Añade una nota.** Selecciona texto, una celda o un objeto y escribe una nota. Guárdala con `⌘ Intro` o `Ctrl Intro`. Abre **Notas** en la barra lateral y pulsa una nota para volver al punto de origen.
4. **Marca los documentos habituales.** Pulsa la estrella de la parte superior. **Favoritos** muestra solo los documentos marcados.

La interfaz se abre en inglés. Elige **Settings → Language (Configuración → Idioma)** para cambiar el idioma de los cinco editores. Tus documentos y los ejemplos en inglés conservan su texto original.

<a id="screens"></a>

## Capturas de pantalla

<table>
<tr>
<td width="50%"><a href="docs/images/markdown.png"><img src="docs/images/markdown.png" alt="Markdown · Vista previa en paralelo"></a><br><b>Markdown · Vista previa en paralelo</b></td>
<td width="50%"><a href="docs/images/spreadsheet.png"><img src="docs/images/spreadsheet.png" alt="Hoja de cálculo · Inventario de equipo"></a><br><b>Hoja de cálculo · Inventario de equipo</b></td>
</tr>
<tr>
<td width="50%"><a href="docs/images/canvas.png"><img src="docs/images/canvas.png" alt="Lienzo · Paradas del recorrido"></a><br><b>Lienzo · Paradas del recorrido</b></td>
<td width="50%"><a href="docs/images/slides.png"><img src="docs/images/slides.png" alt="Diapositivas · Informe de campo"></a><br><b>Diapositivas · Informe de campo</b></td>
</tr>
</table>

## Búsqueda y almacenamiento local

Abre **Expedition brief**. Una vez que termine el reconocimiento, busca `NR-017` para encontrar el número de la expedición impreso en el perfil de elevación.

Filtra por texto, imágenes o notas. Las palabras separadas por espacios deben aparecer en un mismo resultado. La aplicación incluye datos de OCR en inglés y chino simplificado para reconocer texto sin conexión desde el primer uso. También puedes configurar un modelo de visión de Ollama instalado en tu equipo para generar descripciones que se puedan buscar.

**Visión remota (opcional).** El OCR local es la opción predeterminada. En los ajustes, elige un modelo remoto solo o junto con el OCR local. Selecciona una API compatible con OpenAI u Ollama e introduce el modelo, la URL y la clave de API si se requiere. La prueba envía solo una imagen generada. Al confirmar y guardar, las imágenes de documentos existentes y nuevos se enviarán al servicio elegido, lo que puede generar cargos. Las claves remotas requieren HTTPS. La versión web necesita que el servicio permita CORS y solo guarda la clave en memoria.

**Copias en la nube.** Pulsa la nube junto a **Descargar**. Elige una carpeta sincronizada y comprueba la subida en la aplicación del servicio. Para subir directamente a Nutstore, 123 Cloud Drive, Koofr u otro servicio WebDAV, introduce la URL HTTPS de una carpeta existente, la cuenta y la contraseña de aplicación. Elige el árbol completo o algunas ramas. Pulsa la nube para crear una copia al instante o la flecha para programarla cada hora, día o semana. La aplicación ejecuta las tareas mientras está abierta y al volver a abrirla recupera las pendientes con una sola copia. Cada archivo se guarda por separado sin cifrar y se restaura con **Cargar copia**.

Abre **Historial en la nube** en el menú del documento para elegir una fecha de copia y un destino. Busca por título o UUID en grupos de 12 copias, desde la más reciente. Conserva los nombres de archivo originales. **Cargar copia** permite restaurar todo o un solo documento sin sus descendientes. El UUID se conserva al cambiar el título, mover el documento o restaurarlo por primera vez en otra biblioteca. Si ese UUID ya existe, la copia recibe uno nuevo y el original permanece intacto.

Los documentos, adjuntos, favoritos y notas se guardan en IndexedDB en el perfil local de la aplicación. La versión web usa una biblioteca independiente por perfil del navegador y origen. Al borrar los datos del sitio también se eliminan esa biblioteca y su papelera. Para hacer una copia de seguridad, cierra la aplicación y copia la carpeta completa que se indica a continuación.

| Sistema | DocNative |
| --- | --- |
| macOS | `~/Library/Application Support/DocNative` |
| Windows | `%APPDATA%\DocNative` |
| Linux | `$XDG_CONFIG_HOME/DocNative` ( `~/.config/DocNative` ) |

## Atajos de teclado

| Acción | macOS | Windows / Linux |
| --- | --- | --- |
| Buscar en la biblioteca | ⌘ K | Ctrl K |
| Buscar y reemplazar | ⌘ F | Ctrl F |
| Guardar ahora | ⌘ S | Ctrl S |
| Guardar la nota | ⌘ Enter | Ctrl Enter |
| Mostrar u ocultar la barra lateral | ⌘ `\` | Ctrl `\` |
| Cambiar el nombre del elemento activo | F2 | F2 |

<a id="dev"></a>

## Desarrollo

Node.js 24 · pnpm 11.25.0

```sh
git clone https://github.com/workhold/docnative.git
cd docnative
pnpm install --frozen-lockfile
pnpm desktop
```

Ejecuta `pnpm dev` para abrir la [versión web](http://127.0.0.1:4177). El OCR web usa Vision de macOS y las herramientas de línea de comandos de Swift. Comprueba el código con `pnpm check` y `pnpm test`. Ejecuta `pnpm desktop:pack` para crear el instalador en `release/`.

[CONTRIBUTING.md](CONTRIBUTING.md) · [MIT](LICENSE) © 2026 smartdoca
