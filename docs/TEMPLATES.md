# Upload your own template

A template is one small JSON file that restyles the whole map. Stations and segments never move.

## Format

```json
{
  "name": "Taoyuan style",
  "description": "Thick lines, big labels, white grid.",
  "style": {
    "background": "#FFFFFF",
    "gridStep": 40,
    "cornerRadius": 36,
    "fontSize": 14,
    "stationRadius": 8,
    "fontFamily": "Noto Sans, sans-serif",
    "labelColor": "#000000",
    "fontWeight": 500
  },
  "linePalette": ["#62A130", "#774499", "#FFA500", "#00FFFF"],
  "stationRadius": 8
}
```

- `name` (required): shown in the toast.
- `style`: any field from `MapStyle` in `packages/core/src/types.ts`. Omit what you do not want to change.
- `linePalette`: colours are cycled across your lines in order. Omit to keep existing colours.
- `stationRadius`: shortcut for the common case.

## With the editor

Design it here, no file needed:

1. Open the **Map** tab.
2. Tune background, fonts, station size, corner radius, and line colours with the controls.
3. Click **Export style as template…** to save it, or **Upload template…** to apply someone else's.

Uploading does the same thing in reverse: the map recolours instantly. Undo (Ctrl+Z) reverts it.

## Asset Manager

The **Asset Manager** button in the toolbar (also under **Window**) keeps a library of station marks, line palettes, and map templates. The library is stored on this device.

- **New template** starts from the default map style.
- **Save map style** captures the current map style and line colours as a template. **Save line colors** and **Save map marks** capture the other asset kinds.
- **Apply to map** updates styles and line colours, or applies a mark to the selected station. Stations and segments stay in place, and Undo reverts the edit.
- **Import** adds assets from a `nodal-assets.json` file or a single template file. **Export all** saves the whole library, and **Export** in the detail pane saves one asset.

On the desktop app, the Asset Manager opens in its own window. Changes there are shared with the editor window.

## What people build first

- Station symbols: tune `stationRadius` + `cornerRadius` so general stations (`R03`), interchanges with badges (`BL12 / R10`), and termini (`BL01`) read at a glance. Thick lines + bilingual labels is the usual starting point.
- Print templates: white background, `labelColor: "#000000"`, high weight.
- Dark boards: dark background, light `labelColor`, saturated palette.

Validate yours with the same field names as `packages/schema`. Typos are reported with the field that failed.
