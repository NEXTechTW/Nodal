import { describe, expect, it } from "vitest";
import { applyTemplate, emptyMap, validateTemplate } from "./index.js";

describe("validateTemplate", () => {
  it("accepts a valid template", () => {
    expect(
      validateTemplate({
        name: "Print",
        description: "Clean sheet",
        style: {
          background: "#FFFFFF",
          labelColor: "#111111",
          gridStep: 40,
          fontSize: 14,
          stationRadius: 8,
          cornerRadius: 0,
          letterSpacing: 0.5,
          fontWeight: 600,
          fontFamily: "Noto Sans, sans-serif",
          labelLanguage: "en",
          fontStyle: "normal",
          textTransform: "none",
        },
        linePalette: ["#E00034", "#0077CC"],
        stationRadius: 10,
      }),
    ).toEqual([]);
  });

  it("rejects bad root, name, palette and station radius", () => {
    expect(validateTemplate(null)).not.toEqual([]);
    expect(validateTemplate([])).not.toEqual([]);
    expect(validateTemplate({ name: "  " })).not.toEqual([]);
    expect(validateTemplate({ name: "T", linePalette: "red" })).not.toEqual([]);
    expect(validateTemplate({ name: "T", linePalette: ["#000000", "blue"] })).not.toEqual([]);
    expect(validateTemplate({ name: "T", stationRadius: 0 })).not.toEqual([]);
    expect(validateTemplate({ name: "T", stationRadius: -4 })).not.toEqual([]);
    expect(validateTemplate({ name: "T", stationRadius: Number.NaN })).not.toEqual([]);
  });

  it("rejects non-positive dimensions, negative corners, and bad style fields", () => {
    const cases: Record<string, unknown>[] = [
      { style: { gridStep: 0 } },
      { style: { gridStep: -10 } },
      { style: { fontSize: 0 } },
      { style: { fontSize: -2 } },
      { style: { stationRadius: 0 } },
      { style: { cornerRadius: -1 } },
      { style: { gridStep: Number.NaN } },
      { style: { fontSize: Number.POSITIVE_INFINITY } },
      { style: { stationRadius: Number.NEGATIVE_INFINITY } },
      { style: { cornerRadius: Number.NaN } },
      { style: { letterSpacing: Number.POSITIVE_INFINITY } },
      { style: { fontWeight: 2000 } },
      { style: { fontFamily: 42 } },
      { style: { labelLanguage: 7 } },
      { style: { fontStyle: "oblique" } },
      { style: { textTransform: "title" } },
      { style: { background: "white" } },
      { style: { labelColor: "red" } },
      { style: [] },
      { style: null },
    ];
    for (const patch of cases) {
      expect(validateTemplate({ name: "T", ...patch }), JSON.stringify(patch)).not.toEqual([]);
    }
  });
});

describe("applyTemplate", () => {
  it("applies style and palette without mutating the source map", () => {
    const map = emptyMap("T");
    map.lines["l1"] = { id: "l1", name: { en: "L1" }, color: "#000000", style: "solid", segments: [] };
    map.lines["l2"] = { id: "l2", name: { en: "L2" }, color: "#111111", style: "solid", segments: [] };
    map.lines["l3"] = { id: "l3", name: { en: "L3" }, color: "#222222", style: "solid", segments: [] };
    const out = applyTemplate(map, {
      name: "Palette",
      style: { fontSize: 20, background: "#FAFAFA" },
      linePalette: ["#E00034", "#0077CC"],
      stationRadius: 11,
    });
    expect(out.style.fontSize).toBe(20);
    expect(out.style.background).toBe("#FAFAFA");
    expect(out.style.stationRadius).toBe(11);
    expect(out.lines["l1"]!.color).toBe("#E00034");
    expect(out.lines["l2"]!.color).toBe("#0077CC");
    expect(out.lines["l3"]!.color).toBe("#E00034");
    expect(map.lines["l1"]!.color).toBe("#000000");
    expect(map.style.fontSize).toBe(14);
  });
});
