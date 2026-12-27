<a id="readme-top"></a>

<!-- PROJECT SHIELDS -->
[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![MIT License][license-shield]][license-url]
[![Discord][discord-shield]][discord-url]

<!-- PROJECT LOGO -->
<br />
<div align="center">
  <a href="https://github.com/NEXTechTW/Nodal">
    <img src=".github/splash.png" alt="Nodal banner" width="100%" />
  </a>

  <h3 align="center">Nodal</h3>

  <p align="center">
    An open-source schematic transit map editor for the browser and desktop.
    <br />
    Click to place stations, drag to connect lines, and export crisp vector maps.
    <br />
    <a href="docs/TUTORIAL.md"><strong>Explore the docs »</strong></a>
    <br />
    <br />
    <a href="#usage">View Demo</a>
    &middot;
    <a href="https://github.com/NEXTechTW/Nodal/issues/new?labels=bug&template=bug_report.md">Report Bug</a>
    &middot;
    <a href="https://github.com/NEXTechTW/Nodal/issues/new?labels=enhancement&template=feature_request.md">Request Feature</a>
    &middot;
    <a href="#繁體中文">繁體中文</a>
  </p>
</div>

<!-- TABLE OF CONTENTS -->
<details>
  <summary>Table of Contents</summary>
  <ol>
    <li>
      <a href="#about-the-project">About The Project</a>
      <ul>
        <li><a href="#key-features">Key Features</a></li>
        <li><a href="#built-with">Built With</a></li>
      </ul>
    </li>
    <li>
      <a href="#getting-started">Getting Started</a>
      <ul>
        <li><a href="#prerequisites">Prerequisites</a></li>
        <li><a href="#installation">Installation</a></li>
        <li><a href="#desktop-app-windows">Desktop App (Windows)</a></li>
      </ul>
    </li>
    <li><a href="#usage">Usage</a></li>
    <li><a href="#project-structure">Project Structure</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#contact">Contact</a></li>
    <li><a href="#acknowledgments">Acknowledgments</a></li>
    <li><a href="#繁體中文">繁體中文</a></li>
  </ol>
</details>

<!-- ABOUT THE PROJECT -->
## About The Project

[![Nodal Screenshot](.github/screen.png)](https://github.com/NEXTechTW/Nodal)

**Nodal** is a free, open-source editor for drawing metro, rail, and transit schematic maps right in your browser—or as a lightweight native Windows desktop app powered by Tauri 2.

Maps are stored as plain, version-controllable JSON (`schema v1`), so you can keep your transit networks in Git, share templates, and export publication-ready **SVG**, **PNG**, or **PDF** files with zero lock-in.

### Key Features

- **Octilinear Routing & Smooth Vector Curves** — Straight horizontal/vertical/45° segments with automatic 45° doglegs, 90° L-bends, and crisp native SVG quadratic Bézier corners that keep every station centered on its line.
- **Parallel Line Offsets** — Lines sharing the same track automatically separate side-by-side so multi-line corridors stay readable.
- **Interactive Line Station List** — Click any line in the left panel to expand and jump to every station along that route, with mini rail indicators for normal stops, interchanges, and termini.
- **Custom Station Marks** — Choose normal stops, interchange rings, or terminus squares—or author custom SVG station marks inside the built-in Station Mark Editor.
- **Bilingual Labels & Overlap Avoidance** — Display dual-language labels (e.g. Traditional Chinese + English), place names in any of 8 anchor directions, nudge manually, or auto-resolve collisions.
- **Full Styling & Undo/Redo** — Customize colors, widths, line styles (solid, dashed, double), fonts, backgrounds, grids, corner radius, and unlimited undo/redo history.
- **Import / Export & AARC Support** — Save/load plain JSON maps, import legacy [AARC](https://github.com/Aurouscia/aarc) map files, apply reusable JSON templates, and export to **SVG**, **PNG**, and **PDF**.
- **i18n, Themes & Addon Window** — Ships with **7 interface languages** (synced via Crowdin), **13 built-in themes**, and an **Addons & Extensions Manager** (opens as a dedicated external window in the desktop build).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

### Built With

* [![React][React.js]][React-url]
* [![TypeScript][TypeScript-badge]][TypeScript-url]
* [![Vite][Vite-badge]][Vite-url]
* [![Zustand][Zustand-badge]][Zustand-url]
* [![Tauri][Tauri-badge]][Tauri-url]
* [![Rust][Rust-badge]][Rust-url]
* [![Vitest][Vitest-badge]][Vitest-url]
* [![Playwright][Playwright-badge]][Playwright-url]

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- GETTING STARTED -->
## Getting Started

Run Nodal locally in the browser or build the native desktop shell.

### Prerequisites

- **Node.js** 18+
- **pnpm** 9+
  ```sh
  npm install -g pnpm@9
  ```
- *(Optional, for desktop builds)* **Rust** 1.77+ and the Tauri CLI — see [apps/desktop/README.md](apps/desktop/README.md).

### Installation

1. Clone the repository
   ```sh
   git clone https://github.com/NEXTechTW/Nodal.git
   cd Nodal
   ```
2. Install workspace dependencies
   ```sh
   pnpm install
   ```
3. Start the development server
   ```sh
   pnpm dev
   ```
4. Open [http://localhost:5173](http://localhost:5173) in your browser.

### Desktop App (Windows)

Build the portable Tauri executable directly from `apps/desktop`:

```sh
pnpm --filter @nodal/web build
cargo build --release --manifest-path apps/desktop/Cargo.toml
```

The executable is written to `apps/desktop/target/release/nodal-desktop.exe`. Full installer instructions (NSIS/MSI) are available in [apps/desktop/README.md](apps/desktop/README.md).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- USAGE EXAMPLES -->
## Usage

1. Start from scratch with **New map**, open the sample network (**Lumen City**), or load a saved `.json` / `.aarc.json` file.
2. Press **`A`** (Add Station) and click on the canvas to place stations.
3. Press **`C`** (Connect) and drag from one station to another to draw a line.
4. Click a station or line to edit names, colors, symbols, widths, and label placement in the right inspector panel.
5. Click any line in the left panel to expand and inspect every station along that route.
6. Export from the top toolbar: **SVG** (vector), **PNG** (2× image), or **PDF** (print view).

### Essential Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `V` | Select tool |
| `A` | Add station tool |
| `C` | Connect stations tool |
| `H` | Pan hand tool |
| `Space + Drag` | Temporary pan |
| `Scroll Wheel` | Zoom to cursor |
| `F` | Fit all in view |
| `Ctrl + Z` / `Ctrl + Shift + Z` | Undo / Redo |
| `Ctrl + D` | Duplicate selected station |
| `Delete` / `Backspace` | Delete selected station |
| `Ctrl + '` / `Ctrl + ;` / `Ctrl + R` | Toggle grid / snap / rulers |

_For more guides and specs, check the [Tutorial](docs/TUTORIAL.md), [Architecture](docs/ARCHITECTURE.md), [JSON Format Spec](docs/FORMAT.md), and [Templates Guide](docs/TEMPLATES.md)._

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- PROJECT STRUCTURE -->
## Project Structure

```text
Nodal/
├── apps/
│   ├── web/        # Vite web app entry & Playwright E2E tests
│   └── desktop/    # Tauri 2 native desktop shell (Windows/macOS/Linux)
├── packages/
│   ├── core/       # Data model, geometry, octilinear routing, commands, AARC importer
│   ├── renderer/   # SVG / PNG / PDF exporter
│   ├── schema/     # JSON schema validation
│   └── app/        # React editor UI, Zustand store, i18n locales, styles
├── docs/           # Tutorial, format spec, architecture, templates
└── examples/       # Sample map files (lumen-city.json)
```

Useful developer commands:

```sh
pnpm lint        # ESLint across all workspace packages
pnpm typecheck   # TypeScript type checks
pnpm test        # Vitest unit tests
pnpm build       # Production build for all packages & web app
```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- ROADMAP -->
## Roadmap

- [x] Octilinear 0° / 45° / 90° auto-routing with smooth native SVG Bézier corners
- [x] Automatic parallel track offsets for shared corridors
- [x] Custom station mark editor & SVG artwork library
- [x] Bilingual station labels & overlap auto-resolution
- [x] Expandable per-line station list in the Lines panel
- [x] 7 UI languages synced via Crowdin
- [x] Native Windows desktop build (Tauri 2) with external Addon Manager window
- [ ] Expanded plugin API (importers, exporters, checks, undoable commands) — see [docs/PLUGINS.md](docs/PLUGINS.md)
- [ ] Pre-built NSIS/MSI release installers on GitHub Releases
- [ ] Additional sample networks & community map templates

See the [open issues](https://github.com/NEXTechTW/Nodal/issues) for a full list of proposed features and known issues.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- CONTRIBUTING -->
## Contributing

Contributions are what make the open-source community such an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before opening a pull request.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/amazing-feature`)
3. Commit your Changes (`git commit -m 'feat: add amazing feature'`)
4. Run checks (`pnpm lint && pnpm test && pnpm build`)
5. Push to the Branch (`git push origin feature/amazing-feature`)
6. Open a Pull Request

### Help Translate

Translations are managed via [Crowdin](https://crowdin.com/project/nodal). Source strings live in `packages/app/src/locales/en.json` and sync automatically using `crowdin.yml`.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- LICENSE -->
## License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for more information.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- CONTACT -->
## Contact

- **GitHub:** [NEXTechTW/Nodal](https://github.com/NEXTechTW/Nodal)
- **Discord:** [Join the Nodal community](https://discord.gg/cndyq8J5pa)
- **Crowdin:** [crowdin.com/project/nodal](https://crowdin.com/project/nodal)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- ACKNOWLEDGMENTS -->
## Acknowledgments

* [AARC](https://github.com/Aurouscia/aarc) for inspiring open transit map interchange compatibility
* [Best-README-Template](https://github.com/othneildrew/Best-README-Template) for the README layout
* [Crowdin](https://crowdin.com) for localization hosting
* [Img Shields](https://shields.io) for README badges
* [Google Fonts](https://fonts.google.com) & Noto Sans (SIL OFL) for signage typography

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## 繁體中文

**Nodal** 是一個免費開源的捷運／鐵路路線圖編輯器，可直接於瀏覽器使用，也提供基於 Tauri 2 的 Windows 桌面版應用程式。

### 快速開始

```sh
git clone https://github.com/NEXTechTW/Nodal.git
cd Nodal
pnpm install
pnpm dev
```

打開瀏覽器前往 [http://localhost:5173](http://localhost:5173) 即可開始繪製。

### 桌面版（Windows）

```sh
pnpm --filter @nodal/web build
cargo build --release --manifest-path apps/desktop/Cargo.toml
```

產出的執行檔位於 `apps/desktop/target/release/nodal-desktop.exe`。詳細安裝檔說明請參考 [apps/desktop/README.md](apps/desktop/README.md)。

### 主要功能

- **八向自動轉彎與平滑貝茲圓角**：支援 0° / 45° / 90° 自動路線幾何與平滑向量轉角，站點精準對齊路線中心。
- **共線自動分流**：多條路線行經同一區間時會自動平行錯開。
- **路線站點展開清單**：點擊左側路線即可展開並快速跳轉該線所有站點。
- **自訂車站標記**：內建一般站、轉乘環、終點方塊與 SVG 車站標誌編輯器。
- **雙語標籤與自動避讓**：支援主副站名雙語顯示（如中文 + 英文）、8 方向錨點與自動防重疊排版。
- **多國語系與主題**：支援 7 種介面語言（Crowdin 同步）、13 種主題與獨立擴充套件視窗。
- **匯入與匯出**：純 JSON 儲存（方便 Git 版控）、支援匯入 [AARC](https://github.com/Aurouscia/aarc) 地圖檔，並可匯出 **SVG**、**PNG**、**PDF**。

### 常用開發指令

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

### 授權

採用 **MIT 授權條款**，詳見 [LICENSE](LICENSE)。

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- MARKDOWN LINKS & IMAGES -->
[contributors-shield]: https://img.shields.io/github/contributors/NEXTechTW/Nodal.svg?style=for-the-badge
[contributors-url]: https://github.com/NEXTechTW/Nodal/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/NEXTechTW/Nodal.svg?style=for-the-badge
[forks-url]: https://github.com/NEXTechTW/Nodal/network/members
[stars-shield]: https://img.shields.io/github/stars/NEXTechTW/Nodal.svg?style=for-the-badge
[stars-url]: https://github.com/NEXTechTW/Nodal/stargazers
[issues-shield]: https://img.shields.io/github/issues/NEXTechTW/Nodal.svg?style=for-the-badge
[issues-url]: https://github.com/NEXTechTW/Nodal/issues
[license-shield]: https://img.shields.io/github/license/NEXTechTW/Nodal.svg?style=for-the-badge
[license-url]: https://github.com/NEXTechTW/Nodal/blob/main/LICENSE
[discord-shield]: https://img.shields.io/badge/Discord-Join%20Server-5865F2.svg?style=for-the-badge&logo=discord&logoColor=white
[discord-url]: https://discord.gg/cndyq8J5pa

[React.js]: https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB
[React-url]: https://react.dev/
[TypeScript-badge]: https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white
[TypeScript-url]: https://www.typescriptlang.org/
[Vite-badge]: https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white
[Vite-url]: https://vite.dev/
[Zustand-badge]: https://img.shields.io/badge/Zustand-443E38?style=for-the-badge&logo=react&logoColor=white
[Zustand-url]: https://zustand-demo.pmnd.rs/
[Tauri-badge]: https://img.shields.io/badge/Tauri%202-24C8D8?style=for-the-badge&logo=tauri&logoColor=white
[Tauri-url]: https://v2.tauri.app/
[Rust-badge]: https://img.shields.io/badge/Rust-000000?style=for-the-badge&logo=rust&logoColor=white
[Rust-url]: https://www.rust-lang.org/
[Vitest-badge]: https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white
[Vitest-url]: https://vitest.dev/
[Playwright-badge]: https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge&logo=playwright&logoColor=white
[Playwright-url]: https://playwright.dev/
