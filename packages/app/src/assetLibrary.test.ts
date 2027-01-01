import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyMap } from "@nodal/core";
import {
  ASSET_STORAGE_KEY,
  DEFAULT_PALETTE_COLORS,
  MAX_LIBRARY_ASSETS,
  MAX_PALETTE_COLORS,
  createMarkAsset,
  createPaletteAsset,
  createTemplateAsset,
  defaultStationSymbol,
  emptyTemplateAsset,
  loadAssetLibrary,
  markAssetsFromMap,
  mergeAssetLibraries,
  normalizeAsset,
  normalizeAssetName,
  normalizePaletteColors,
  paletteAssetFromMap,
  parseImportedAssets,
  saveAssetLibrary,
  serializeLibrary,
  templateAssetFromMap,
  type LibraryAsset,
} from "./assetLibrary.js";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
  } as Storage;
}

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("asset library normalization", () => {
  it("cleans names and palette colors", () => {
    expect(normalizeAssetName("  My   colors  ")).toBe("My colors");
    expect(normalizeAssetName("x".repeat(200))).toHaveLength(100);
    expect(normalizeAssetName(null)).toBe("");
    expect(
      normalizePaletteColors([" #112233 ", "#abcdef", "#112233", "red", 4, "#12345678"]),
    ).toEqual(["#112233", "#abcdef", "#12345678"]);
    const many = Array.from({ length: 30 }, (_, index) => {
      const value = (index + 1) * 0x010203;
      return `#${(value & 0xffffff).toString(16).padStart(6, "0")}`;
    });
    expect(normalizePaletteColors(many)).toHaveLength(MAX_PALETTE_COLORS);
  });

  it("builds default assets with safe fallbacks", () => {
    const palette = createPaletteAsset("  ", []);
    expect(palette.name).toBe("Custom palette");
    expect(palette.colors).toEqual(DEFAULT_PALETTE_COLORS);

    const mark = createMarkAsset("", defaultStationSymbol("Roundel"));
    expect(mark.name).toBe("Custom mark");
    expect(mark.symbol.name).toBe("Custom mark");
    expect(mark.symbol.id).toBe(mark.id);

    const template = emptyTemplateAsset("Print");
    expect(template.name).toBe("Print");
    expect(template.template.name).toBe("Print");
    expect(template.template.linePalette).toEqual(DEFAULT_PALETTE_COLORS);
    expect(template.template.style?.background).toBeTruthy();
  });

  it("normalizes valid marks, palettes, and templates", () => {
    const symbol = defaultStationSymbol("Imported");
    const mark = normalizeAsset(
      { kind: "mark", name: "Unnamed", symbol: { ...symbol, name: "" } },
      { fallbackName: "Fallback" },
    );
    expect(mark?.kind).toBe("mark");
    if (mark?.kind === "mark") {
      expect(mark.name).toBe("Unnamed");
      expect(mark.symbol.id).toBe(mark.id);
      expect(mark.symbol.name).toBe("Unnamed");
    }

    const unnamedMark = normalizeAsset(
      { kind: "mark", symbol: { ...symbol, name: "" } },
      { fallbackName: "Fallback" },
    );
    expect(unnamedMark?.name).toBe("Fallback");

    const palette = normalizeAsset({ kind: "palette", name: "Lines", colors: ["#111111"] });
    expect(palette).toMatchObject({ kind: "palette", name: "Lines", colors: ["#111111"] });

    const template = normalizeAsset({
      kind: "template",
      name: "Display",
      template: { style: { background: "#FAFAFA", fontSize: 18, badKey: 4 } },
    });
    expect(template).toMatchObject({
      kind: "template",
      name: "Display",
      template: { name: "Display", style: { background: "#FAFAFA", fontSize: 18 } },
    });
    if (template?.kind === "template") {
      expect(template.template.style).not.toHaveProperty("badKey");
    }
  });

  it("rejects malformed assets", () => {
    expect(normalizeAsset(null)).toBeNull();
    expect(normalizeAsset({ kind: "other", name: "x" })).toBeNull();
    expect(normalizeAsset({ kind: "palette", name: "P", colors: [] })).toBeNull();
    expect(normalizeAsset({ kind: "palette", name: "P", colors: ["red"] })).toBeNull();
    expect(normalizeAsset({ kind: "palette", name: "P", colors: ["#12"] })).toBeNull();
    expect(
      normalizeAsset({
        kind: "palette",
        name: "P",
        colors: Array.from({ length: MAX_PALETTE_COLORS + 1 }, () => "#111111"),
      }),
    ).toBeNull();
    expect(normalizeAsset({ kind: "mark", name: "M" })).toBeNull();
    const broken = defaultStationSymbol("Broken");
    expect(
      normalizeAsset({ kind: "mark", name: "M", symbol: { ...broken, layers: [{ id: "x" }] } }),
    ).toBeNull();
    expect(
      normalizeAsset({
        kind: "template",
        name: "T",
        template: { style: { background: "red" } },
      }),
    ).toBeNull();
    const oversizedMark = defaultStationSymbol("Big");
    expect(
      normalizeAsset({
        kind: "mark",
        name: "Big",
        symbol: { ...oversizedMark, layers: Array.from({ length: 101 }, () => oversizedMark.layers[0]!) },
      }),
    ).toBeNull();
  });
});

describe("asset import, export, and merge", () => {
  it("parses library files, arrays, and bare assets", () => {
    const palette = createPaletteAsset("Brand", ["#123456", "#654321"]);
    const template = createTemplateAsset("Print", {
      name: "Print",
      style: { background: "#FAFAFA", fontSize: 16 },
      linePalette: ["#111111"],
    });
    const library = parseImportedAssets(serializeLibrary([palette, template]));
    expect(library.map((asset) => asset.kind)).toEqual(["palette", "template"]);
    expect(library[0]?.name).toBe("Brand");
    expect(library[1]?.name).toBe("Print");

    const bare = parseImportedAssets(
      JSON.stringify([
        { name: "Bare palette", colors: ["#ABCDEF"] },
        { name: "Bare template", style: { fontSize: 20 } },
        { ...defaultStationSymbol("Bare mark") },
        { name: "Not an asset" },
      ]),
    );
    expect(bare.map((asset) => asset.kind)).toEqual(["palette", "template", "mark"]);

    const unnamed = parseImportedAssets(JSON.stringify({ style: { fontSize: 22 } }), "File name");
    expect(unnamed[0]?.name).toBe("File name");
    expect(parseImportedAssets("{not json")).toEqual([]);
  });

  it("gives duplicate imported IDs new identifiers", () => {
    const symbol = defaultStationSymbol("Pair");
    const text = JSON.stringify([
      { kind: "mark", id: "same", name: "One", symbol },
      { kind: "mark", id: "same", name: "Two", symbol },
    ]);
    const imported = parseImportedAssets(text);
    expect(imported).toHaveLength(2);
    expect(imported[0]!.id).toBe("same");
    expect(imported[1]!.id).not.toBe("same");
    if (imported[1]?.kind === "mark") {
      expect(imported[1].symbol.id).toBe(imported[1].id);
    }
  });

  it("merges imported assets without overwriting existing IDs", () => {
    const existing = [createPaletteAsset("Keeping", ["#111111"], "shared")];
    const imported = [
      createPaletteAsset("Imported", ["#222222"], "shared"),
      createPaletteAsset("Fresh", ["#333333"], "fresh"),
    ];
    const { assets, added } = mergeAssetLibraries(existing, imported);
    expect(assets).toHaveLength(3);
    expect(added).toHaveLength(2);
    expect(assets[0]!.name).toBe("Keeping");
    expect(added[0]!.id).not.toBe("shared");
    expect(added[1]!.id).toBe("fresh");
  });

  it("caps the library at the maximum number of assets", () => {
    const existing: LibraryAsset[] = Array.from({ length: MAX_LIBRARY_ASSETS - 1 }, (_, index) =>
      createPaletteAsset(`P${index}`, ["#111111"], `id-${index}`),
    );
    const merged = mergeAssetLibraries(existing, [
      createPaletteAsset("Extra 1", ["#222222"], "extra-1"),
      createPaletteAsset("Extra 2", ["#333333"], "extra-2"),
    ]);
    expect(merged.assets).toHaveLength(MAX_LIBRARY_ASSETS);
    expect(merged.added).toHaveLength(1);
    expect(merged.added[0]!.id).toBe("extra-1");
  });
});

describe("asset storage", () => {
  it("round-trips a normalized library and ignores corrupt storage", () => {
    const palette = createPaletteAsset("Brand", ["#123456", "#123456"]);
    const saved = saveAssetLibrary([palette, palette]);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ name: "Brand", colors: ["#123456"] });
    const raw = localStorage.getItem(ASSET_STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!)).toMatchObject({ version: 1 });
    expect(loadAssetLibrary()).toEqual(saved);

    localStorage.setItem(ASSET_STORAGE_KEY, "{oops");
    expect(loadAssetLibrary()).toEqual([]);
    localStorage.setItem(ASSET_STORAGE_KEY, JSON.stringify({ assets: [{ kind: "palette", name: "P", colors: ["nope"] }] }));
    expect(loadAssetLibrary()).toEqual([]);
  });
});

describe("map capture helpers", () => {
  it("captures map marks, line colors, and style", () => {
    const map = emptyMap("Capture");
    map.style.background = "#FAFAFA";
    map.style.stationRadius = 9;
    map.lines["l1"] = {
      id: "l1",
      name: { en: "One" },
      color: "#123456",
      style: "solid",
      width: 10,
      segments: [],
    };
    map.lines["l2"] = {
      id: "l2",
      name: { en: "Two" },
      color: "#654321",
      style: "solid",
      width: 10,
      segments: [],
    };
    const symbol = { ...defaultStationSymbol("Roundel"), id: "m1" };
    map.stationSymbols = { m1: symbol };

    const marks = markAssetsFromMap(map, "Fallback");
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({ id: "m1", name: "Roundel", kind: "mark" });

    const palette = paletteAssetFromMap(map, "Captured colors");
    expect(palette).toMatchObject({
      name: "Captured colors",
      colors: ["#123456", "#654321"],
    });

    const template = templateAssetFromMap(map, "Captured style");
    expect(template.name).toBe("Captured style");
    expect(template.template.style?.background).toBe("#FAFAFA");
    expect(template.template.stationRadius).toBe(9);
    expect(template.template.linePalette).toEqual(["#123456", "#654321"]);

    const empty = emptyMap("Empty");
    expect(paletteAssetFromMap(empty, "None")).toBeNull();
    expect(markAssetsFromMap(empty, "None")).toEqual([]);
  });
});
