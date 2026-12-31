<a id="readme-top"></a>

<!-- 專案徽章 -->
<div align="center">

[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![MIT License][license-shield]][license-url]
[![Discord][discord-shield]][discord-url]

</div>

<!-- 橫幅與標題 -->
<br />
<div align="center">
  <a href="https://github.com/NEXTechTW/Nodal">
    <img src=".github/splash.png" alt="Nodal 橫幅" width="100%" />
  </a>

  <h1 align="center">Nodal</h1>

  <p align="center">
    <strong>免費、開源、打開就能畫的捷運與鐵路路線圖編輯器</strong>
    <br />
    不用學複雜的繪圖軟體——點一下放車站、拖拉連線，就能做出像真實捷運一樣專業的路線圖。
    <br />
    <br />
    <a href="#快速開始"><strong>🚀 立即開始 »</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="docs/TUTORIAL.md">📖 使用教學</a>
    &nbsp;&middot;&nbsp;
    <a href="https://github.com/NEXTechTW/Nodal/issues/new?labels=bug&template=bug_report.md">🐛 回報問題</a>
    &nbsp;&middot;&nbsp;
    <a href="https://github.com/NEXTechTW/Nodal/issues/new?labels=enhancement&template=feature_request.md">💡 功能許願</a>
    &nbsp;&middot;&nbsp;
    <a href="#english">🌐 English</a>
  </p>
</div>

<!-- 目錄 -->
<details>
  <summary><strong>📑 目錄（點此展開）</strong></summary>
  <ol>
    <li><a href="#nodal-是什麼">Nodal 是什麼？</a></li>
    <li><a href="#你能用它做到什麼">你能用它做到什麼？</a></li>
    <li><a href="#快速開始">快速開始（一般使用者）</a></li>
    <li><a href="#三步驟畫出第一張路線圖">三步驟畫出第一張路線圖</a></li>
    <li><a href="#常用快捷鍵">常用快捷鍵</a></li>
    <li><a href="#常見問題-faq">常見問題 FAQ</a></li>
    <li><a href="#開發者資訊">開發者資訊</a></li>
    <li><a href="#參與貢獻與翻譯">參與貢獻與翻譯</a></li>
    <li><a href="#聯絡與社群">聯絡與社群</a></li>
    <li><a href="#授權與致謝">授權與致謝</a></li>
    <li><a href="#english">English Documentation</a></li>
  </ol>
</details>

---

## Nodal 是什麼？

<div align="center">
  <a href="https://github.com/NEXTechTW/Nodal">
    <img src=".github/screen.png" alt="Nodal 編輯器畫面預覽" width="100%" />
  </a>
</div>

**Nodal** 是一款專為「畫地鐵、捷運、輕軌、鐵路與公車路網圖」設計的免費工具，支援 **瀏覽器版** 與 **Windows 桌面版**。

無論你是：
- 🚆 **鐵道迷 / 路線圖愛好者**：想畫自己的夢想捷運網或整理各地路網
- 🏫 **學生 / 報告需求**：想做一張乾淨好看的交通示意圖放進簡報或論文
- 🎨 **設計師 / 創作者**：不想從零拉貝茲曲線，想快速產出可再編輯的向量圖

Nodal 都能幫你省下大量時間，做出線條整齊、轉彎漂亮、站名清楚的專業路線圖。

<p align="right">(<a href="#readme-top">回到頂部</a>)</p>

---

## 你能用它做到什麼？

| 功能 | 說明 |
| :--- | :--- |
| **🧭 自動 45° / 90° 漂亮轉彎** | 拖好車站就能自動變成整齊的水平、垂直與 45° 斜線，轉角平滑圓潤，車站永遠準確壓在線中心。 |
| **↔️ 共線自動錯開** | 多條路線經過同一段時，會自動平行排開，不會疊在一起看不見。 |
| **🏷️ 雙語站名 & 自動避讓** | 同時顯示中文主站名 + 英文副站名，文字可朝 8 個方向擺放，也能一鍵自動避開重疊。 |
| **📍 點路線展開所有站點** | 在左側點一下路線名稱，就能展開這條線的所有車站，快速點選、編輯不怕找不到站。 |
| **🧰 左側工具列整合常用操作** | 畫圖工具、複製選取、開啟對齊、自動避開標籤重疊、網格／對齊／尺規、導覽地圖、標籤與轉乘徽章顯示、行程規劃、地圖檢查與快捷鍵說明都集中在左側，狀態一目了然。 |
| **🗂️ 專案式開始選單** | 啟動時顯示專案中心，可新增地圖、開啟 Lumen City 範例或讀取 JSON 檔；左側整理專案操作與資源連結，右側顯示社群翻譯進度。 |
| **🌐 清單跟隨介面語言** | 左側路線與車站清單、行程規劃與地圖檢查會依介面語言顯示地圖中的對應譯名；地圖畫布與匯出仍依文件自己的標籤語言設定。 |
| **🎨 自由配色與自訂站標** | 內建真實世界捷運色票、實線／虛線／雙軌樣式，也能選圓點、轉乘環、終點方塊，或自己畫車站標誌。 |
| **💾 存檔自由、支援 AARC** | 地圖存在你自己的電腦裡（通用 JSON 檔），隨時能備份或再編輯；舊的 [AARC](https://github.com/Aurouscia/aarc) 地圖也能直接匯入。 |
| **🗺️ 行程預覽與地圖檢查** | 按 **`J`** 或右鍵車站設定起終點，畫布會高亮路線並列出停靠站、轉乘與步行；「外觀」分頁的**地圖檢查**會找出未接路線、未命名、重疊站點與分斷路網，點一下即可跳到問題位置。 |
| **🧩 多站同時編輯** | 按住 **Shift** 點選或拖曳框選多個車站，整組一起拖曳、微調、複製或刪除；「對齊」分頁可將車站排成直線或平均間距，關閉網格對齊時拖曳還會顯示對齊輔助線。 |
| **📤 多種格式匯出** | 一鍵匯出 **SVG**（含會依序描繪的動畫 SVG）、**PNG** 高畫質圖片、或 **PDF** 直接列印。 |
| **🌐 7 種介面語言 & 13 種主題** | 內建繁體中文、簡體中文、英文、日文、韓文、俄文、阿拉伯文，以及深色／淺色等多種主題。 |

<p align="right">(<a href="#readme-top">回到頂部</a>)</p>

---

## 快速開始

### 方式一：Windows 桌面版（推薦一般使用者）

免架設環境，直接打開就能用：
- 執行 `apps/desktop/target/release/nodal-desktop.exe`（可攜式免安裝版）
- 或依 [apps/desktop/README.md](apps/desktop/README.md) 說明自行打包安裝程式

> 💡 桌面版的「外掛與擴充功能管理員」會以**獨立視窗**開啟，不會擋住你正在畫的地圖。

### 方式二：用瀏覽器開啟

若你的電腦已安裝 [Node.js](https://nodejs.org/)（18 以上）與 `pnpm`：

```sh
git clone https://github.com/NEXTechTW/Nodal.git
cd Nodal
pnpm install
pnpm dev
```

啟動後，打開瀏覽器前往 **[http://localhost:5173](http://localhost:5173)** 即可開始！

第一次進入時，你可以：
- 點 **「新地圖」** 從空白畫布開始
- 點 **「開啟範例」** 逛逛內建的示範城市 **Lumen City**
- 點 **「載入 JSON」** 打開以前存的地圖或 `.aarc.json` 檔案

<p align="right">(<a href="#readme-top">回到頂部</a>)</p>

---

## 三步驟畫出第一張路線圖

1. **放車站** — 按下 **`A`**（或點左側「新增車站」圖示），在畫布上點一下就完成一站。
2. **連路線** — 按下 **`C`**，先從左側新增一條路線並選好顏色，再從一站拖拉到另一站，線就會自動畫好並轉彎。
3. **改名字與匯出** — 點選車站或路線，在右側輸入**站名（主要）**與**副站名（次要）**。完成後點右上角 **「匯出」**，就能存成圖片、向量檔或 PDF。

> 想看更完整的圖文教學？請見 **[完整使用教學（docs/TUTORIAL.md）](docs/TUTORIAL.md)**。

<p align="right">(<a href="#readme-top">回到頂部</a>)</p>

---

## 常用快捷鍵

| 按鍵 | 功能 |
| :--- | :--- |
| `V` | 選取工具（點擊、框選、拖曳移動車站） |
| `A` | 新增車站 |
| `C` | 連結車站建立路線 |
| `H` / `空白鍵 + 拖曳` | 移動畫布視角 |
| `M` / `T` | 量測距離 / 新增文字標籤 |
| `L` | 顯示或隱藏所有標籤 |
| `?` | 開啟快捷鍵說明 |
| `Shift + 點擊` | 加入或移除選取的車站 |
| `在空白畫布拖曳` | 框選車站 |
| `方向鍵` / `Shift + 方向鍵` | 微調選取車站（5 / 20 單位） |
| `Ctrl + A` | 選取所有車站 |
| `滑鼠滾輪` | 放大 / 縮小 |
| `F` | 縮放到剛好看見整張地圖 |
| `J` | 開啟行程規劃 |
| `Ctrl + Z` / `Ctrl + Shift + Z` | 復原 / 重做 |
| `Ctrl + D` | 複製選取的車站 |
| `Delete` / `Backspace` | 刪除選取的車站 |
| `Ctrl + '` / `Ctrl + ;` / `Ctrl + R` | 開關網格 / 對齊網格 / 尺規 |

<p align="right">(<a href="#readme-top">回到頂部</a>)</p>

---

## 常見問題 FAQ

<details>
  <summary><strong>Q1. Nodal 完全免費嗎？可以商用嗎？</strong></summary>
  <p>可以！Nodal 採用 MIT 開源授權，完全免費、免註冊、無浮水印，個人與商業專案都能安心使用。</p>
</details>

<details>
  <summary><strong>Q2. 我的地圖會上傳到別人伺服器嗎？</strong></summary>
  <p>不會。你的地圖完全儲存在你的電腦裡，匯出成 JSON 檔即可自行備份或分享。只有開啟 Google 字型或線上擴充功能清單時才會連線讀取公開資源。</p>
</details>

<details>
  <summary><strong>Q3. 我以前用 AARC 畫的地圖可以搬過來嗎？</strong></summary>
  <p>可以！直接讀取 `.aarc.json` 檔案就能匯入原有的車站、路線、轉乘連線與轉折點。</p>
</details>

<details>
  <summary><strong>Q4. 轉彎的圓角弧度可以調整嗎？</strong></summary>
  <p>可以。在右側切換到「外觀」分頁，調整「轉角圓角弧度」滑桿，畫布會即時預覽變化。</p>
</details>

<details>
  <summary><strong>Q5. 怎麼切換介面語言或深色模式？</strong></summary>
  <p>從上方選單的「介面語言」即可即時切換 7 種語言；從「視窗」或右上角主題按鈕可切換 13 種配色主題。</p>
</details>

<p align="right">(<a href="#readme-top">回到頂部</a>)</p>

---

## 開發者資訊

<details>
  <summary><strong>展開專案結構、建置指令與技術棧</strong></summary>

### 技術棧

[![React][React.js]][React-url]
[![TypeScript][TypeScript-badge]][TypeScript-url]
[![Vite][Vite-badge]][Vite-url]
[![Zustand][Zustand-badge]][Zustand-url]
[![Tauri][Tauri-badge]][Tauri-url]
[![Rust][Rust-badge]][Rust-url]
[![Vitest][Vitest-badge]][Vitest-url]
[![Playwright][Playwright-badge]][Playwright-url]

### 專案目錄

```text
Nodal/
├── apps/
│   ├── web/        # 網頁版入口與 Playwright E2E 測試
│   └── desktop/    # Tauri 2 桌面版外殼（Windows / macOS / Linux）
├── packages/
│   ├── core/       # 地圖資料結構、八向路線演算法、復原堆疊、AARC 匯入
│   ├── renderer/   # SVG / PNG / PDF 匯出引擎
│   ├── schema/     # JSON 格式驗證
│   └── app/        # React 編輯器介面、Zustand 狀態管理、多國語系
├── docs/           # 教學、格式規格、架構說明、範本指南
└── examples/       # 範例地圖（lumen-city.json）
```

### 常用指令

```sh
pnpm lint        # 程式碼檢查（ESLint）
pnpm typecheck   # TypeScript 型別檢查
pnpm test        # 執行單元測試（Vitest）
pnpm build       # 建置所有套件與網頁版
```

Windows 桌面版建置：

```sh
pnpm --filter @nodal/web build
cargo build --release --manifest-path apps/desktop/Cargo.toml
```

更多文件：[架構說明](docs/ARCHITECTURE.md) · [JSON 格式規格](docs/FORMAT.md) · [範本指南](docs/TEMPLATES.md) · [外掛構想](docs/PLUGINS.md)

</details>

<p align="right">(<a href="#readme-top">回到頂部</a>)</p>

---

## 參與貢獻與翻譯

歡迎任何人一起讓 Nodal 變得更好！

- **回報問題 / 提建議**：直接開 [GitHub Issue](https://github.com/NEXTechTW/Nodal/issues)
- **貢獻程式碼**：請先閱讀 [CONTRIBUTING.md](CONTRIBUTING.md) 與 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)，提出 Pull Request 前請確認通過 `pnpm lint && pnpm test && pnpm build`
- **協助翻譯**：前往 [Crowdin 專案](https://crowdin.com/project/nodal)（來源字串位於 `packages/app/src/locales/en.json`）

<p align="right">(<a href="#readme-top">回到頂部</a>)</p>

---

## 聯絡與社群

- **GitHub**：[NEXTechTW/Nodal](https://github.com/NEXTechTW/Nodal)
- **Discord 社群**：[加入 Nodal Discord 伺服器](https://discord.gg/cndyq8J5pa)
- **翻譯協作**：[crowdin.com/project/nodal](https://crowdin.com/project/nodal)

---

## 授權與致謝

本專案採用 **[MIT License](LICENSE)** 開源授權。

特別感謝：
- [AARC](https://github.com/Aurouscia/aarc) — 啟發開放式軌道地圖格式互通
- [Crowdin](https://crowdin.com) — 協助管理多國語系翻譯
- [Best-README-Template](https://github.com/othneildrew/Best-README-Template) — README 排版靈感
- [Google Fonts](https://fonts.google.com) 與 Noto Sans（SIL OFL）— 提供清晰易讀的字型

<p align="right">(<a href="#readme-top">回到頂部</a>)</p>

---

<a id="english"></a>

# English

<div align="center">
  <strong>A free, open-source transit &amp; metro map editor for the browser and Windows desktop.</strong>
  <br />
  No steep learning curve—click to place stations, drag to connect lines, and export crisp vector maps.
  <br />
  <br />
  <a href="#quick-start-english"><strong>🚀 Quick Start »</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="docs/TUTORIAL.md">📖 Tutorial</a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/NEXTechTW/Nodal/issues/new?labels=bug&template=bug_report.md">🐛 Report Bug</a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/NEXTechTW/Nodal/issues/new?labels=enhancement&template=feature_request.md">💡 Request Feature</a>
  &nbsp;&middot;&nbsp;
  <a href="#readme-top">🇹🇼 繁體中文</a>
</div>

## What is Nodal?

**Nodal** makes it easy for anyone—transit fans, students, and designers—to draw clean schematic maps for subways, light rail, commuter trains, and buses. It runs in your browser or as a lightweight native **Windows** app built with Tauri 2.

### Highlights

- **Clean 45° / 90° Routing & Smooth Corners** — Automatic octilinear routing with crisp vector Bézier curves keeps every station centered right on its line.
- **Automatic Parallel Offsets** — Lines sharing the same corridor separate neatly side-by-side so nothing overlaps.
- **Bilingual Labels & Auto-Avoidance** — Show two languages at once (e.g. Chinese + English), pick from 8 label anchors, nudge manually, or auto-resolve overlaps.
- **Expandable Line Station List** — Click any line in the left panel to expand and jump straight to every station along that route.
- **All-in-One Tool Dock**: The left dock groups drawing tools, quick actions, view toggles, journey planning, map check, and keyboard shortcuts, with pressed states and tooltips that show shortcut keys.
- **Project-Style Start Menu**: The start window is a project hub with a top bar, project and resource navigation, template cards for a new map, the Lumen City sample, and saved JSON files, plus the community translation panel.
- **Lists Follow the Interface Language**: Line and station names in the editor lists, journey planner, and map check use the selected interface language when the map provides a matching translation, while the canvas and exports keep the map's own label language setting.
- **Custom Station Marks & Styling** — Normal stops, interchange rings, terminus squares, or your own custom SVG station mark.
- **Save Anywhere & AARC Import** — Maps save as plain local JSON files (no account, no cloud lock-in), and legacy [AARC](https://github.com/Aurouscia/aarc) maps open directly.
- **Journey Preview & Map Check** — Press **`J`** or right-click a station to preview a route on the canvas with stops, transfers, and walks. Map check in the Appearance tab finds unconnected stations, unnamed stops, overlaps, and split networks, and jumps straight to each one.
- **Multi-Station Editing:** Shift-click or drag a marquee to select several stations, then drag, nudge, duplicate, or delete them together as one undo step. The Align tab lines stations up or spaces them evenly, and smart guides snap a dragged group to nearby stations when grid snap is off.
- **Publication-Ready Exports** — Export **SVG** (static or animated draw-in that respects reduced-motion settings), **PNG** (2× image), or **PDF** (print view).
- **7 UI Languages & 13 Themes** — Includes Traditional/Simplified Chinese, English, Japanese, Korean, Russian, and Arabic, plus an external Addon Manager window on desktop.

<a id="quick-start-english"></a>

## Quick Start

### Windows Desktop App

Run `apps/desktop/target/release/nodal-desktop.exe` (portable), or see [apps/desktop/README.md](apps/desktop/README.md) to build an installer.

### Web App (Local)

Prerequisites: **Node.js 18+** and **pnpm 9+**.

```sh
git clone https://github.com/NEXTechTW/Nodal.git
cd Nodal
pnpm install
pnpm dev
```

Open **[http://localhost:5173](http://localhost:5173)**, then choose **New map**, **Open example** (*Lumen City*), or **Load JSON**.

## Draw Your First Map in 3 Steps

1. **Place stations** — Press **`A`** and click anywhere on the canvas.
2. **Connect lines** — Press **`C`**, add a line in the left panel, then drag from one station to another.
3. **Rename & export** — Select a station to edit its primary/secondary names on the right, then click **Export** for SVG, PNG, or PDF.

## Essential Shortcuts

| Key | Action |
| :--- | :--- |
| `V` | Select, marquee, and move stations |
| `A` | Add station |
| `C` | Connect stations |
| `H` / `Space + Drag` | Pan canvas |
| `M` / `T` | Measure distance / add a text label |
| `L` | Show or hide all labels |
| `?` | Open keyboard shortcuts |
| `Shift + Click` | Add or remove a station from the selection |
| `Drag on empty canvas` | Marquee select stations |
| `Arrow Keys` / `Shift + Arrow Keys` | Nudge selected stations by 5 / 20 |
| `Ctrl + A` | Select all stations |
| `Scroll Wheel` | Zoom to cursor |
| `F` | Fit all in view |
| `J` | Journey planner |
| `Ctrl + Z` / `Ctrl + Shift + Z` | Undo / Redo |
| `Ctrl + D` | Duplicate selected stations |
| `Delete` / `Backspace` | Delete selected stations |
| `Ctrl + '` / `Ctrl + ;` / `Ctrl + R` | Toggle grid / snap / rulers |

## FAQ

- **Is Nodal free?** Yes — MIT licensed, no accounts, no watermarks, free for personal and commercial use.
- **Where are my maps saved?** Directly on your computer as plain JSON files. Nothing is uploaded unless you share it yourself.
- **Can I import AARC maps?** Yes — `.aarc.json` files open directly.

## Contributing & Community

- **Issues & Feature Requests:** [GitHub Issues](https://github.com/NEXTechTW/Nodal/issues)
- **Pull Requests:** See [CONTRIBUTING.md](CONTRIBUTING.md) and run `pnpm lint && pnpm test && pnpm build`
- **Translations:** Help translate on [Crowdin](https://crowdin.com/project/nodal)
- **Discord:** [Join our Discord server](https://discord.gg/cndyq8J5pa)
- **License:** [MIT](LICENSE)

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
