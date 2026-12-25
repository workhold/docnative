<p align="center"><img src="docs/images/icon.svg" width="80" alt=""></p>

<h1 align="center">DocNative</h1>

<p align="center"><strong>글, 스프레드시트, 다이어그램, 슬라이드를 한곳에 담는 오프라인 문서함입니다.</strong></p>
<p align="center"><a href="https://github.com/workhold/docnative/releases/latest">데스크톱 버전 다운로드</a> · <a href="#start">빠른 시작</a> · <a href="#screens">화면 둘러보기</a> · <a href="#dev">개발</a></p>

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md) · [Français](README.fr.md) · **한국어** · [Español](README.es.md) · [Русский](README.ru.md)

![서식 있는 텍스트 · 탐사 계획과 고도 그래프](docs/images/workspace.png)

탐사 계획서, 장비 목록, 발표 자료를 하나의 문서 트리에 모아 보세요. 지명을 검색하면 관련 문단, 셀, 주석으로 바로 이동할 수 있습니다. DocNative는 [Doca](https://github.com/workhold/doca) 편집기 다섯 가지를 제공하며 계정이나 서버 없이 실행됩니다.

## 데스크톱 버전 다운로드

| 운영 체제 | 설치 파일 | 설치 방법 |
| --- | --- | --- |
| macOS · Apple silicon | [Arm64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-mac-arm64.dmg) | DocNative를 응용 프로그램 폴더로 드래그합니다. |
| macOS · Intel | [x64 DMG](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-mac-x64.dmg) | DocNative를 응용 프로그램 폴더로 드래그합니다. |
| Windows · x64 | [Setup EXE](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-win-x64.exe) | 설치 프로그램을 실행합니다. |
| Linux · x64 | [AppImage](https://github.com/workhold/docnative/releases/download/v0.1.6/DocNative-0.1.6-linux-x86_64.AppImage) | 실행 권한을 부여한 후 파일을 엽니다. |

[v0.1.6](https://github.com/workhold/docnative/releases/tag/v0.1.6) · [SHA256SUMS.txt](https://github.com/workhold/docnative/releases/download/v0.1.6/SHA256SUMS.txt)

> 0.1.1은 새 로컬 문서함을 사용합니다. 0.1.0 문서함은 그대로 두고 데이터를 가져오지 않습니다.

macOS 버전은 임시 서명을 사용하며 Apple 공증을 받지 않았습니다. Windows 설치 파일은 서명되지 않았습니다. 운영 체제에서 경고를 표시하거나 실행을 차단할 수 있습니다. 설치 전에 SHA-256 체크섬을 확인하세요.

<a id="start"></a>

## 빠른 시작

1. **장소 찾기.** 예제 문서함에서 `⌘ K` 또는 `Ctrl K`를 눌러 `North Ridge`를 검색합니다. 방향키로 결과를 선택하고 Enter를 누릅니다. 문서 안에서 찾기 및 바꾸기는 `⌘ F` 또는 `Ctrl F`를 사용합니다.
2. **문서 정리하기.** 모든 항목은 편집할 수 있는 문서입니다. 왼쪽 위의 **+** 를 누르면 최상위 문서가 생깁니다. 문서에 마우스를 올리고 **+** 를 누르면 하위 문서가 생깁니다. 다른 행 가운데로 끌어 놓으면 그 문서 아래로 이동하고 위아래 가장자리에 놓으면 순서가 바뀝니다. 삭제한 문서와 하위 문서는 **휴지통**에서 함께 복원할 수 있습니다.
3. **주석 남기기.** 텍스트, 셀, 개체를 선택한 뒤 주석을 작성하고 `⌘ Enter` 또는 `Ctrl Enter`로 저장합니다. 사이드바의 **주석**에서 항목을 누르면 원래 위치로 돌아갑니다.
4. **즐겨찾기 추가하기.** 문서 상단의 별을 누릅니다. **즐겨찾기**에는 표시한 문서만 나타납니다.

기본 언어는 영어입니다. **Settings → Language(설정 → 언어)** 에서 편집기 다섯 가지의 언어를 한 번에 변경할 수 있습니다. 작성한 문서와 영어 예제의 내용은 그대로 유지됩니다.

<a id="screens"></a>

## 화면 둘러보기

<table>
<tr>
<td width="50%"><a href="docs/images/markdown.png"><img src="docs/images/markdown.png" alt="Markdown · 실시간 미리 보기"></a><br><b>Markdown · 실시간 미리 보기</b></td>
<td width="50%"><a href="docs/images/spreadsheet.png"><img src="docs/images/spreadsheet.png" alt="스프레드시트 · 장비와 수량 관리"></a><br><b>스프레드시트 · 장비와 수량 관리</b></td>
</tr>
<tr>
<td width="50%"><a href="docs/images/canvas.png"><img src="docs/images/canvas.png" alt="캔버스 · 이동 경로 계획"></a><br><b>캔버스 · 이동 경로 계획</b></td>
<td width="50%"><a href="docs/images/slides.png"><img src="docs/images/slides.png" alt="슬라이드 · 탐사 결과 발표"></a><br><b>슬라이드 · 탐사 결과 발표</b></td>
</tr>
</table>

## 검색과 데이터 저장

예제 문서 **Expedition brief** 를 열고 이미지 인식이 끝나면 `NR-017`을 검색하세요. 고도 그래프 안에 적힌 탐사 번호를 찾을 수 있습니다.

본문, 이미지, 주석으로 결과를 필터링할 수 있습니다. 공백으로 구분한 검색어가 한 결과에 모두 포함되어야 합니다. 데스크톱 앱에는 영어 및 중국어 간체 OCR 데이터가 포함되어 처음부터 오프라인으로 사용할 수 있습니다. 컴퓨터에 설치한 Ollama 비전 모델을 지정하면 검색 가능한 이미지 설명도 생성할 수 있습니다.

**원격 비전 모델(선택 사항)**. 기본값은 로컬 OCR입니다. 설정에서 원격 모델을 단독으로 사용하거나 로컬 OCR과 함께 선택하세요. OpenAI 호환 API 또는 Ollama를 선택하고 모델 이름, 서비스 URL과 필요한 경우 API 키를 입력하세요. 연결 테스트는 자동 생성한 예시 이미지만 전송합니다. 동의 후 저장하면 기존 문서와 새 문서의 이미지가 지정한 서비스로 전송되며 요금이 발생할 수 있습니다. 원격 API 키에는 HTTPS가 필요합니다. 브라우저 버전은 CORS 허용이 필요하며 키를 메모리에만 보관합니다.

**클라우드 백업**. **다운로드** 옆의 구름을 클릭하고 동기화 폴더를 선택하세요. 업로드 상태는 해당 앱에서 확인할 수 있습니다. Nutstore, 123 Cloud Drive, Koofr 또는 다른 WebDAV 서비스로 직접 업로드하려면 기존 폴더의 HTTPS 주소, 계정과 앱 비밀번호를 입력하세요. 전체 문서 트리나 선택한 분기를 매시간, 매일 또는 매주 백업할 수 있습니다. 저장한 뒤 구름을 클릭하면 바로 백업하고 화살표로 설정을 변경합니다. 앱을 열어 둔 동안 실행하며 놓친 백업은 다음 실행 시 한 번 수행합니다. 매번 별도의 암호화되지 않은 파일이 생성되며 **백업 불러오기**로 복원할 수 있습니다.

문서 메뉴에서 **클라우드 기록**을 열고 백업 시점과 복원 위치를 선택하세요. 제목이나 UUID로 검색할 수 있으며 최신 백업부터 12개씩 표시됩니다. 원래 파일 이름을 유지하세요. **백업 불러오기**에서 전체 또는 하위 문서를 제외한 한 문서만 복원할 수 있습니다. 이름이나 위치를 바꾸거나 다른 라이브러리에 처음 복원해도 UUID는 유지됩니다. 같은 UUID가 이미 있으면 원본을 그대로 두고 복사본에 새 UUID를 부여합니다.

문서, 첨부 파일, 즐겨찾기, 주석은 로컬 프로필의 IndexedDB에 저장됩니다. 브라우저 미리 보기는 프로필과 사이트 주소별로 별도의 문서함을 사용합니다. 사이트 데이터를 지우면 해당 문서함과 휴지통도 삭제됩니다. 백업하려면 앱을 완전히 종료한 다음 아래 폴더 전체를 복사하세요.

| 운영 체제 | DocNative |
| --- | --- |
| macOS | `~/Library/Application Support/DocNative` |
| Windows | `%APPDATA%\DocNative` |
| Linux | `$XDG_CONFIG_HOME/DocNative` ( `~/.config/DocNative` ) |

## 키보드 단축키

| 작업 | macOS | Windows / Linux |
| --- | --- | --- |
| 문서함 검색 | ⌘ K | Ctrl K |
| 문서에서 찾기 및 바꾸기 | ⌘ F | Ctrl F |
| 지금 저장 | ⌘ S | Ctrl S |
| 주석 저장 | ⌘ Enter | Ctrl Enter |
| 사이드바 전환 | ⌘ `\` | Ctrl `\` |
| 선택한 항목 이름 변경 | F2 | F2 |

<a id="dev"></a>

## 개발

Node.js 24 · pnpm 11.25.0

```sh
git clone https://github.com/workhold/docnative.git
cd docnative
pnpm install --frozen-lockfile
pnpm desktop
```

`pnpm dev`로 [웹 미리 보기](http://127.0.0.1:4177)를 실행합니다. 웹 OCR에는 macOS Vision과 Swift 명령줄 도구가 필요합니다. `pnpm check`와 `pnpm test`로 검사하고 `pnpm desktop:pack`으로 `release/` 폴더에 설치 파일을 만듭니다.

[CONTRIBUTING.md](CONTRIBUTING.md) · [MIT](LICENSE) © 2026 smartdoca
