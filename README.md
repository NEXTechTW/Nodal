![Nodal banner](.github/splash.png)

# Nodal

A browser-based editor for drawing schematic transit maps. You place stations, drag to connect them into lines, adjust labels, and export the result.

Maps are saved as JSON, so a map can live in git next to your code. Import also accepts [AARC](https://github.com/Aurouscia/aarc) files.

MIT licensed. The same editor also runs as a desktop app built with Tauri 2.

![Demo](docs/demo.gif)

- **English** (this section)
- [繁體中文](#繁體中文)

## Run it locally (web)

You need Node.js and pnpm (Corepack will pick up the pinned pnpm version):

```sh
pnpm install
pnpm dev
```

Open http://localhost:5173, choose **New map** or **Open sample** (Lumen City, a made-up city with three lines), and start drawing.

## Run the desktop app

The editor code lives in `apps/web`. `apps/desktop` is a thin Tauri 2 shell around it. You also need Rust 1.77 or newer.

Dev mode (web editor in one terminal, desktop window in another):

```sh
pnpm --filter @nodal/web dev
cd apps/desktop
cargo tauri dev
```

Build installers:

```sh
cargo install tauri-cli --version "^2"
cd apps/desktop
cargo tauri build
```

Bundles land in `apps/desktop/target/release/bundle/`: the MSI and NSIS installers on Windows, and `target/release/nodal-desktop.exe`, which also works as a portable build. See `apps/desktop/README.md` for details.

## What it does

- Add, move, duplicate, and delete stations. Drag from one station to another to connect them.
- Lines draw straight between stations (explicit waypoints are kept), corners are rounded, and stretches shared by several lines sit side by side on their own tracks.
- Station marks: normal stop, interchange ring, terminus square, plus custom marks you compose from shapes or import as SVG and reuse on any station.
- Labels have 8 anchor directions, a quick nudge pad, manual offsets, and an auto-arrange pass that moves colliding labels. Names can be bilingual, for example English over Traditional Chinese.
- Full undo and redo. Every edit goes through the command stack, so undo is exact.
- Save and load JSON (schema v1, see `docs/FORMAT.md`). AARC files import directly.
- Export SVG, PNG, or PDF. The export uses the same geometry as the canvas.
- Map style controls: background, grid step, corner radius, station size, font, size, weight, color, and letter spacing. Style templates can be exported and reapplied.
- The UI comes in 7 languages (English, Traditional Chinese, Simplified Chinese, Arabic, Japanese, Korean, Russian) and 13 themes. Translations are managed on Crowdin (see the panel in the app).
- Add-ons load from GitHub when you open the add-on manager, for example the theme pack at [xft0729/nodal-addon-theme](https://github.com/xft0729/nodal-addon-theme).
- Grid, snap, rulers, and a navigator are there when you want them.

Shortcuts: `V` select, `A` add station, `C` connect, `H` pan, `Delete` deletes the selection, `Ctrl+Z` / `Ctrl+Shift+Z` undo and redo, `Esc` clears the selection. Hold `Space` and drag to pan, scroll to zoom.

## How it is put together

```text
packages/
  core/       types, geometry, commands and undo stack, validation, AARC import. No React in here.
  renderer/   turns a map into an SVG string, PNG, or PDF.
  app/        the editor UI (React + Zustand), panels, themes, locales.
  schema/     the JSON schema for the map file format.
apps/
  web/        the site you run locally (Vite).
  desktop/    the Tauri 2 shell.
examples/     lumen-city.json, the sample map.
docs/         notes. Start with docs/TUTORIAL.md to draw something, or docs/ARCHITECTURE.md for how rendering works.
```

The screen is a view over a `MetroMap` JSON object. The canvas and the SVG export share the same geometry code, so a drawing bug only has to be fixed in one place.

## Development

```sh
pnpm install
pnpm lint        # eslint in every package
pnpm typecheck   # tsc --noEmit
pnpm test        # vitest
pnpm build       # build every package and the web app
pnpm --filter @nodal/web test:e2e   # Playwright smoke tests
cargo check --manifest-path apps/desktop/Cargo.toml
```

CI runs the same checks on every push and pull request. Please run `pnpm lint` and `pnpm test` before pushing, and use Conventional Commits. Details are in `CONTRIBUTING.md` and `PROJECT.md`.

## License

MIT. See `LICENSE`.

---

## 繁體中文

# Nodal

Nodal 是一個瀏覽器裡的鐵路路線圖編輯器。你放車站、把車站連成路線、調整標籤，然後匯出成品。

地圖存成 JSON，所以可以跟程式碼一起放進 git 版控。匯入也支援 [AARC](https://github.com/Aurouscia/aarc) 檔案。

採用 MIT 授權。同一個編輯器也提供 Tauri 2 打包的桌面版應用程式。

- [English](#nodal)
- **繁體中文**（本節）

### 在本機跑網頁版

需要 Node.js 和 pnpm（Corepack 會自動使用專案鎖定的 pnpm 版本）：

```sh
pnpm install
pnpm dev
```

打開 http://localhost:5173，選 **New map**（新地圖）或 **Open sample**（開啟範例，Lumen City 是一座虛構城市，有三條路線），就可以開始畫。

### 跑桌面版

編輯器的程式碼在 `apps/web`。`apps/desktop` 只是包一層 Tauri 2 視窗外殼，另外需要 Rust 1.77 或更新版本。

開發模式（一個終端跑網頁編輯器，另一個開桌面視窗）：

```sh
pnpm --filter @nodal/web dev
cd apps/desktop
cargo tauri dev
```

打包安裝程式：

```sh
cargo install tauri-cli --version "^2"
cd apps/desktop
cargo tauri build
```

成品在 `apps/desktop/target/release/bundle/`：Windows 有 MSI 與 NSIS 安裝程式，`target/release/nodal-desktop.exe` 本身也能當免安裝版使用。細節見 `apps/desktop/README.md`。

### 功能

- 新增、移動、複製、刪除車站。用拖拉的方式把車站連起來。
- 路線在車站之間畫直線（明確設定的折點會保留），彎角自動圓角，多條路線共用的路段會各自錯開在自己的軌道上。
- 車站標誌：普通站、轉乘站圓環、端點站方塊，也可以自己用形狀組合或匯入 SVG 做自訂標誌，重複套用在任何車站。
- 標籤有 8 個方位錨點、快速微調按鈕、手動偏移，標籤互相碰撞時也能自動重新排列。站名可以雙語顯示，例如英文在上、繁體中文在下。
- 完整的復原/重做。每個編輯都走 command stack，復原結果精確。
- 存取 JSON（schema v1，見 `docs/FORMAT.md`）。AARC 檔案可以直接匯入。
- 匯出 SVG、PNG 或 PDF。匯出使用和畫布相同的幾何計算。
- 地圖樣式控制：背景、網格間距、圓角半徑、車站大小、字型、字體大小、粗細、顏色、字距。樣式範本可以匯出再套用。
- 介面有 7 種語言（英文、繁體中文、簡體中文、阿拉伯文、日文、韓文、俄文）和 13 種主題。翻譯在 Crowdin 上管理（見應用程式內的面板）。
- 附加元件在打開附加元件管理員時從 GitHub 載入，例如 [xft0729/nodal-addon-theme](https://github.com/xft0729/nodal-addon-theme) 的主題包。
- 需要時有網格、吸附、標尺與導覽小地圖。

快捷鍵：`V` 選取、`A` 新增車站、`C` 連線、`H` 平移、`Delete` 刪除選取項目、`Ctrl+Z` / `Ctrl+Shift+Z` 復原與重做、`Esc` 清除選取。按住 `Space` 拖拉可平移，滾輪可縮放。

### 程式結構

```text
packages/
  core/       型別、幾何、commands 與復原堆疊、驗證、AARC 匯入。不含 React。
  renderer/   把地圖轉成 SVG 字串、PNG 或 PDF。
  app/        編輯器介面（React + Zustand）、面板、主題、多語系。
  schema/     地圖檔案格式的 JSON schema。
apps/
  web/        本機要跑的網站（Vite）。
  desktop/    Tauri 2 外殼。
examples/     lumen-city.json，範例地圖。
docs/         說明文件。想畫圖先看 docs/TUTORIAL.md，想了解渲染方式看 docs/ARCHITECTURE.md。
```

畫面只是 `MetroMap` JSON 物件的檢視。畫布和 SVG 匯出共用同一套幾何程式，畫圖 bug 只需要修一個地方。

### 開發

```sh
pnpm install
pnpm lint        # 每個套件的 eslint
pnpm typecheck   # tsc --noEmit
pnpm test        # vitest
pnpm build       # 建置全部套件與網頁應用
pnpm --filter @nodal/web test:e2e   # Playwright 煙霧測試
cargo check --manifest-path apps/desktop/Cargo.toml
```

CI 會在每次 push 與 pull request 跑同一組檢查。push 前請跑 `pnpm lint` 和 `pnpm test`，並使用 Conventional Commits 格式。細節見 `CONTRIBUTING.md` 與 `PROJECT.md`。

### 授權

MIT，見 `LICENSE`。
