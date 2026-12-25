<p align="center"><img src="docs/images/icon.svg" width="80" alt=""></p>

<h1 align="center">DocNative</h1>

<p align="center"><strong>Une bibliothèque hors ligne pour vos textes, tableaux, schémas et présentations.</strong></p>
<p align="center"><a href="https://github.com/workhold/docnative/releases/latest">Télécharger l’application</a> · <a href="#start">Prise en main</a> · <a href="#screens">Captures d’écran</a> · <a href="#dev">Développement</a></p>

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md) · **Français** · [한국어](README.ko.md) · [Español](README.es.md) · [Русский](README.ru.md)

![Texte enrichi · Carnet d’expédition et profil altimétrique](docs/images/workspace.png)

Regroupez dans une même arborescence le plan d’une expédition, la liste du matériel et les diapositives du compte rendu. Recherchez un lieu pour accéder au paragraphe, à la cellule ou à la note qui en parle. DocNative intègre les cinq éditeurs de [Doca](https://github.com/workhold/doca) et fonctionne sans compte ni serveur.

## Télécharger l’application

| Système | Fichier | Installation |
| --- | --- | --- |
| macOS · Apple silicon | [Arm64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-mac-arm64.dmg) | Faites glisser DocNative dans Applications. |
| macOS · Intel | [x64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-mac-x64.dmg) | Faites glisser DocNative dans Applications. |
| Windows · x64 | [Setup EXE](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-win-x64.exe) | Lancez le programme d’installation. |
| Linux · x64 | [AppImage](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-linux-x86_64.AppImage) | Rendez le fichier exécutable, puis ouvrez-le. |

[v0.1.6](https://github.com/workhold/docnative/releases/tag/v0.1.6) · [SHA256SUMS.txt](https://github.com/workhold/docnative/releases/download/v0.1.6/SHA256SUMS.txt)

> La version 0.1.1 crée une nouvelle bibliothèque locale. Celle de la version 0.1.0 reste intacte et son contenu n’est pas importé.

Les versions macOS portent une signature ad hoc et ne sont pas notariées par Apple. Le programme d’installation Windows est sans signature. Le système peut afficher un avertissement ou bloquer le lancement. Vérifiez la somme SHA-256 avant l’installation.

<a id="start"></a>

## Prise en main

1. **Retrouvez un lieu.** Dans la bibliothèque d’exemple, appuyez sur `⌘ K` ou `Ctrl K` et cherchez `North Ridge`. Sélectionnez un résultat avec les flèches et validez avec Entrée. Utilisez `⌘ F` ou `Ctrl F` pour rechercher et remplacer dans le document.
2. **Classez vos documents.** Chaque élément de l’arborescence est un document modifiable. Cliquez sur **+** à côté de DocNative pour créer un document au premier niveau. Survolez un document et cliquez sur **+** pour créer un sous-document. Déposez-le au centre d’une autre ligne pour l’y ranger ou sur un bord pour le déplacer dans la liste. La **Corbeille** permet de restaurer une branche entière.
3. **Annotez un passage.** Sélectionnez du texte, une cellule ou un objet, puis ajoutez une note. Enregistrez avec `⌘ Entrée` ou `Ctrl Entrée`. Ouvrez **Notes** dans la barre latérale et cliquez sur une note pour revenir à sa source.
4. **Gardez vos documents à portée de main.** Cliquez sur l’étoile en haut du document. Les **Favoris** affichent uniquement les documents marqués.

L’anglais est la langue par défaut. Choisissez **Settings → Language (Paramètres → Langue)** pour changer la langue des cinq éditeurs. Vos documents et les exemples en anglais conservent leur texte d’origine.

<a id="screens"></a>

## Captures d’écran

<table>
<tr>
<td width="50%"><a href="docs/images/markdown.png"><img src="docs/images/markdown.png" alt="Markdown · Aperçu côte à côte"></a><br><b>Markdown · Aperçu côte à côte</b></td>
<td width="50%"><a href="docs/images/spreadsheet.png"><img src="docs/images/spreadsheet.png" alt="Tableur · Inventaire du matériel"></a><br><b>Tableur · Inventaire du matériel</b></td>
</tr>
<tr>
<td width="50%"><a href="docs/images/canvas.png"><img src="docs/images/canvas.png" alt="Canevas · Étapes du parcours"></a><br><b>Canevas · Étapes du parcours</b></td>
<td width="50%"><a href="docs/images/slides.png"><img src="docs/images/slides.png" alt="Diapositives · Rapport de terrain"></a><br><b>Diapositives · Rapport de terrain</b></td>
</tr>
</table>

## Recherche et stockage local

Ouvrez **Expedition brief**. Une fois la reconnaissance terminée, cherchez `NR-017` pour retrouver le numéro de mission inscrit sur le profil altimétrique.

Filtrez les résultats par texte, image ou note. Les mots séparés par des espaces doivent figurer dans le même résultat. L’application inclut les données de reconnaissance de caractères en anglais et en chinois simplifié. La reconnaissance fonctionne hors ligne dès la première utilisation. Un modèle de vision Ollama installé localement peut aussi produire des descriptions consultables.

**Vision à distance (facultative).** Par défaut, l’OCR reste local. Dans les paramètres, choisissez un modèle distant seul ou avec l’OCR local. Sélectionnez une API compatible OpenAI ou Ollama, puis indiquez le modèle, l’URL et la clé API éventuelle. Le test envoie uniquement une image générée. Une fois votre accord enregistré, les images des documents existants et futurs seront envoyées au service choisi, ce qui peut entraîner des frais. Les clés distantes exigent HTTPS. Dans le navigateur, le service doit autoriser CORS et la clé reste en mémoire uniquement.

**Sauvegarde en ligne.** Cliquez sur le nuage à côté de **Télécharger**. Choisissez un dossier synchronisé et vérifiez l’envoi dans le client de synchronisation. Pour envoyer directement vers Nutstore, 123 Cloud Drive, Koofr ou un autre service WebDAV, indiquez l’URL HTTPS du dossier existant, le compte et le mot de passe d’application. Sélectionnez toute l’arborescence ou certaines branches. Le nuage lance la sauvegarde et la flèche permet de modifier la fréquence horaire, quotidienne ou hebdomadaire. L’application ouverte exécute les sauvegardes et rattrape les échéances manquées une seule fois au prochain lancement. Chaque fichier distinct et non chiffré peut être restauré avec **Charger une sauvegarde**.

Ouvrez **Historique cloud** dans le menu du document pour choisir une date de sauvegarde et une destination. Recherchez par titre ou UUID, par lots de 12 sauvegardes. Gardez les noms de fichiers d’origine. **Charger une sauvegarde** permet de restaurer tout le contenu ou un seul document sans ses enfants. L’UUID reste le même après un déplacement, un changement de titre ou une première restauration dans une autre bibliothèque. Si cet UUID existe déjà, la copie reçoit un nouvel UUID et l’original reste intact.

Les documents, pièces jointes, favoris et notes sont stockés dans IndexedDB dans le profil de l’application. La version Web dispose d’une bibliothèque distincte par profil de navigateur et par origine. Effacer les données du site supprime aussi sa bibliothèque et sa corbeille. Pour créer une sauvegarde, quittez l’application et copiez le dossier complet indiqué ci-dessous.

| Système | DocNative |
| --- | --- |
| macOS | `~/Library/Application Support/DocNative` |
| Windows | `%APPDATA%\DocNative` |
| Linux | `$XDG_CONFIG_HOME/DocNative` ( `~/.config/DocNative` ) |

## Raccourcis clavier

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| Rechercher dans la bibliothèque | ⌘ K | Ctrl K |
| Rechercher et remplacer | ⌘ F | Ctrl F |
| Enregistrer maintenant | ⌘ S | Ctrl S |
| Enregistrer la note | ⌘ Enter | Ctrl Enter |
| Afficher ou masquer la barre latérale | ⌘ `\` | Ctrl `\` |
| Renommer l’élément actif | F2 | F2 |

<a id="dev"></a>

## Développement

Node.js 24 · pnpm 11.25.0

```sh
git clone https://github.com/workhold/docnative.git
cd docnative
pnpm install --frozen-lockfile
pnpm desktop
```

Exécutez `pnpm dev` pour ouvrir [la version Web](http://127.0.0.1:4177). Sa reconnaissance de caractères utilise Vision sous macOS et les outils en ligne de commande Swift. Vérifiez le code avec `pnpm check` et `pnpm test`. La commande `pnpm desktop:pack` crée le programme d’installation dans `release/`.

[CONTRIBUTING.md](CONTRIBUTING.md) · [MIT](LICENSE) © 2026 smartdoca
