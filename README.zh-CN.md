<p align="center"><img src="docs/images/icon.svg" width="80" alt=""></p>

<h1 align="center">DocNative</h1>

<p align="center"><strong>在一个离线文档库里写作、做表格、画图和制作演示文稿。</strong></p>
<p align="center"><a href="https://github.com/workhold/docnative/releases/latest">下载桌面版</a> · <a href="#start">快速上手</a> · <a href="#screens">桌面截图</a> · <a href="#dev">本地开发</a></p>

[English](README.md) · **简体中文** · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md) · [Français](README.fr.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Русский](README.ru.md)

![富文本 · 考察计划和海拔剖面图](docs/images/workspace.png)

把考察计划、装备清单和汇报幻灯片放在同一棵文档树下。搜索一个地名，就能跳到对应段落、单元格或批注。DocNative 集成了 [Doca](https://github.com/workhold/doca) 的五种编辑器，安装后直接使用，无需账号或服务器。

## 下载桌面版

| 平台 | 安装包 | 安装方法 |
| --- | --- | --- |
| macOS · Apple silicon | [Arm64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.2/DocNative-0.1.2-mac-arm64.dmg) | 将 DocNative 拖到“应用程序”。 |
| macOS · Intel | [x64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.2/DocNative-0.1.2-mac-x64.dmg) | 将 DocNative 拖到“应用程序”。 |
| Windows · x64 | [Setup EXE](https://github.com/workhold/docnative/releases/download/v0.1.2/DocNative-0.1.2-win-x64.exe) | 运行安装程序。 |
| Linux · x64 | [AppImage](https://github.com/workhold/docnative/releases/download/v0.1.2/DocNative-0.1.2-linux-x86_64.AppImage) | 为文件添加可执行权限后打开。 |

[v0.1.2](https://github.com/workhold/docnative/releases/tag/v0.1.2) · [SHA256SUMS.txt](https://github.com/workhold/docnative/releases/download/v0.1.2/SHA256SUMS.txt)

> 0.1.1 版启用新的本地文档库，保留 0.1.0 的旧库，不导入旧数据。

macOS 版使用临时签名，未经 Apple 公证。Windows 安装包未签名。系统可能会警告或阻止启动，请在安装前比对 SHA-256 校验值。

<a id="start"></a>

## 快速上手

1. **试试搜索。** 在示例库中按 `⌘ K` 或 `Ctrl K`，输入 `North Ridge`，用方向键选中结果，按回车跳转。文档内查找和替换用 `⌘ F` 或 `Ctrl F`。
2. **组织文档。** 树上的每一项都是可编辑的文档。点左上角的 **+** 新建顶级文档。悬停在文档上，点击 **+** 新建子文档。拖到另一行中间可放入该文档，拖到上、下边缘可排序。误删后可在**回收站**恢复整个分支。
3. **留下批注。** 选中文字、单元格或对象后添加批注，按 `⌘ Enter` 或 `Ctrl Enter` 保存。在左侧**批注**查看全库批注，点卡片可回到原位置。
4. **收藏常用文档。** 点击文档顶部的星标。**收藏**只展示收藏的文档。

默认界面为英文。在 **Settings → Language（设置 → 界面语言）** 中切换，五种编辑器会一起更新。你写的内容和英文示例会保留原文。

<a id="screens"></a>

## 桌面截图

<table>
<tr>
<td width="50%"><a href="docs/images/markdown.png"><img src="docs/images/markdown.png" alt="Markdown · 在预览旁编辑野外手册"></a><br><b>Markdown · 在预览旁编辑野外手册</b></td>
<td width="50%"><a href="docs/images/spreadsheet.png"><img src="docs/images/spreadsheet.png" alt="电子表格 · 追踪装备和数量"></a><br><b>电子表格 · 追踪装备和数量</b></td>
</tr>
<tr>
<td width="50%"><a href="docs/images/canvas.png"><img src="docs/images/canvas.png" alt="画布 · 规划沿途停靠点"></a><br><b>画布 · 规划沿途停靠点</b></td>
<td width="50%"><a href="docs/images/slides.png"><img src="docs/images/slides.png" alt="演示文稿 · 展示考察报告"></a><br><b>演示文稿 · 展示考察报告</b></td>
</tr>
</table>

## 搜索与本地数据

打开示例文档 **Expedition brief**，等图片识别完成后搜索 `NR-017`，就能找到海拔剖面图中印着的考察编号。

可以按正文、图片、批注筛选结果。用空格分隔的关键词需要出现在同一条结果中。桌面版自带简体中文和英文 OCR 数据，首次运行即可离线识别。还可在设置中选择本机已安装的 Ollama 视觉模型，为图片生成可检索的描述。

文档、附件、收藏和批注保存在本机应用配置目录的 IndexedDB 中。浏览器预览版按浏览器配置和站点地址单独存储，清除站点数据会删除对应的库和回收站。桌面版没有自动同步、云备份或浏览器数据迁移。备份时请先完全退出应用，再复制下方整个目录。

| 平台 | DocNative |
| --- | --- |
| macOS | `~/Library/Application Support/DocNative` |
| Windows | `%APPDATA%\DocNative` |
| Linux | `$XDG_CONFIG_HOME/DocNative` ( `~/.config/DocNative` ) |

## 快捷键

| 操作 | macOS | Windows / Linux |
| --- | --- | --- |
| 搜索文档库 | ⌘ K | Ctrl K |
| 在文档内查找和替换 | ⌘ F | Ctrl F |
| 立即保存 | ⌘ S | Ctrl S |
| 保存批注 | ⌘ Enter | Ctrl Enter |
| 切换侧栏 | ⌘ `\` | Ctrl `\` |
| 重命名聚焦的树节点 | F2 | F2 |

<a id="dev"></a>

## 本地开发

Node.js 24 · pnpm 11.25.0

```sh
git clone https://github.com/workhold/docnative.git
cd docnative
pnpm install --frozen-lockfile
pnpm desktop
```

运行 `pnpm dev` 打开 [Web 预览](http://127.0.0.1:4177)。Web 版 OCR 使用 macOS Vision，需要 Swift 命令行工具。运行 `pnpm check` 和 `pnpm test` 检查代码，`pnpm desktop:pack` 将安装包输出到 `release/`。

[CONTRIBUTING.md](CONTRIBUTING.md) · [MIT](LICENSE) © 2026 smartdoca
