![Nodal banner](.github/splash.png)

# Nodal

Nodal is a free editor for drawing metro and train line maps in your browser.
You click to add stations, drag to connect them, and real lines appear.

![Demo](.github/screen.png)

- **English** (this section)
- [繁體中文](#繁體中文)

## Try it

On your own computer, run these two commands:

```sh
pnpm install
pnpm dev
```

Then open http://localhost:5173 in your browser.

You can also start from scratch with **New map**, or open the sample city with **Open sample** to see how it works.

Want a desktop app instead? Instructions are in [apps/desktop/README.md](apps/desktop/README.md). It runs on Windows as an installer or a portable app with nothing to install.

## How to draw a map

1. Press `A` (or pick the add-station tool) and click on the canvas to add a station.
2. Press `C`, then drag from one station to another. That draws a line between them.
3. Click a station to rename it in the panel on the right. Labels can show two languages, for example English and Chinese.
4. When two lines share the same stretch, they move apart a little so you can see both. If station names overlap, use **Fix label overlaps**.
5. Export from the top bar: SVG for editing elsewhere, PNG as a picture, or PDF for printing.

More help is in the [tutorial](docs/TUTORIAL.md).

Keys to know: `V` select, `A` add station, `C` connect, `H` move the view, `Delete` remove the selected station, `Ctrl+Z` undo. Scroll to zoom, hold `Space` and drag to look around.

## Things you can do

- Move stations by dragging. Lines keep the shape you drew, with rounded corners.
- Mark a station as a normal stop, a transfer station (ring), or the end of a line (square). You can also design your own station mark.
- Put each station name in any of 8 directions, nudge it by hand, or let the editor move names out of each other's way.
- Change line colors, widths, and styles (solid, dashed, double).
- Change the look of the whole map: background, grid, text size, font, and station size.
- Undo and redo, as much as you need.
- Save your map as a file, and open it again later. The file is plain JSON, so you can store it in git. Old [AARC](https://github.com/Aurouscia/aarc) map files can be opened too.
- Pick from 7 interface languages and 13 themes. Add-ons can add more themes.

## For developers

```sh
pnpm install
pnpm lint
pnpm test
pnpm build
```

The code is in `packages/` (core logic, renderer, editor UI, file format) and `apps/` (the web site and the desktop shell). Details are in `CONTRIBUTING.md` and `PROJECT.md`.

## License

MIT. See `LICENSE`.

---

## 繁體中文

# Nodal

Nodal 是一個免費的編輯器，讓你在瀏覽器裡畫捷運和火車路線圖。
你點一下放車站，拖拉就能把車站連起來，路線圖就完成了。

- [English](#nodal)
- **繁體中文**（本節）

### 試用方法

在自己的電腦上，執行這兩個指令：

```sh
pnpm install
pnpm dev
```

然後在瀏覽器打開 http://localhost:5173。

你可以選 **New map**（新地圖）從零開始，也可以選 **Open sample**（開啟範例）先看看範例城市怎麼畫。

想要桌面版應用程式？說明在 [apps/desktop/README.md](apps/desktop/README.md)。Windows 版有安裝程式，也有一打開就能用的免安裝版。

### 畫一張地圖

1. 按 `A`（或選新增車站的工具），在畫布上點一下，就放了一個車站。
2. 按 `C`，然後從一個車站拖拉到另一個車站，兩站之間就會連成一條路線。
3. 點選車站，在右邊面板改名字。標籤可以同時顯示兩種語言，例如英文和中文。
4. 兩條路線走同一個路段時，會自動稍微錯開，你還是看得到兩條線。站名重疊時，可以用「Fix label overlaps」自動整理。
5. 在頂部列匯出：SVG 可以拿去其他軟體編輯，PNG 是圖片，PDF 適合列印。

更多說明見[教學](docs/TUTORIAL.md)。

常用快捷鍵：`V` 選取、`A` 新增車站、`C` 連線、`H` 移動畫面、`Delete` 刪除選取的車站、`Ctrl+Z` 復原。滾輪可以縮放，按住 `Space` 再拖拉可以移動畫面。

### 可以做的事

- 用拖拉移動車站。路線會照你畫的形狀走，彎角是圓的。
- 車站可以設成普通站、轉乘站（圓環）或路線終點（方塊）。也可以自己設計車站標誌。
- 站名可以朝 8 個方向放，也能用手動微調移動，或是讓編輯器自動幫你避開重疊。
- 改路線的顏色、寬度和樣式（實線、虛線、雙線）。
- 改整張地圖的樣子：背景、網格、文字大小、字型、車站大小都可以調。
- 復原和重做，次數不限。
- 把地圖存成檔案，之後再打開。檔案是普通的 JSON，你可以放進 git 保管。舊的 [AARC](https://github.com/Aurouscia/aarc) 地圖檔案也可以直接打開。
- 介面有 7 種語言和 13 種主題可以選。附加元件可以再增加更多主題。

### 給開發者

```sh
pnpm install
pnpm lint
pnpm test
pnpm build
```

程式碼在 `packages/`（核心邏輯、匯出工具、編輯介面、檔案格式）和 `apps/`（網站和桌面版外殼）。細節見 `CONTRIBUTING.md` 與 `PROJECT.md`。

### 授權

MIT，見 `LICENSE`。
