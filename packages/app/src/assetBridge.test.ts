import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyMap, type MetroMap } from "@nodal/core";
import { t } from "./i18n.js";
import {
  ASSET_REQUEST_KEY,
  ASSET_RESPONSE_KEY,
  executeAssetAction,
  installAssetRequestListener,
  requestAssetAction,
} from "./assetBridge.js";
import {
  ASSET_STORAGE_KEY,
  createMarkAsset,
  defaultStationSymbol,
  loadAssetLibrary,
  saveAssetLibrary,
} from "./assetLibrary.js";
import { useEditor } from "./store/useEditor.js";

function fixture(): MetroMap {
  const map = emptyMap("Assets");
  map.stations["s1"] = {
    id: "s1",
    name: { en: "Alpha" },
    position: { x: 0, y: 0 },
    kind: "normal",
    labelAnchor: "N",
  };
  map.stations["s2"] = {
    id: "s2",
    name: { en: "Beta" },
    position: { x: 200, y: 0 },
    kind: "normal",
    labelAnchor: "N",
  };
  map.lines["l1"] = {
    id: "l1",
    name: { en: "One" },
    color: "#111111",
    style: "solid",
    width: 10,
    segments: [],
  };
  map.lines["l2"] = {
    id: "l2",
    name: { en: "Two" },
    color: "#222222",
    style: "solid",
    width: 10,
    segments: [],
  };
  return map;
}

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

type Listener = (event: unknown) => void;
interface MockWindow {
  addEventListener(type: string, listener: Listener): void;
  removeEventListener(type: string, listener: Listener): void;
  dispatchEvent(event: Event): boolean;
  dispatch(type: string, event: unknown): void;
}

function mockWindow(): MockWindow {
  const listeners = new Map<string, Set<Listener>>();
  return {
    addEventListener(type, listener) {
      const set = listeners.get(type) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    dispatchEvent(event) {
      for (const listener of [...(listeners.get(event.type) ?? [])]) listener(event);
      return true;
    },
    dispatch(type, event) {
      for (const listener of [...(listeners.get(type) ?? [])]) listener(event);
    },
  };
}

function crossWindowStorage(windows: MockWindow[]): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      const oldValue = map.get(key) ?? null;
      const next = String(value);
      map.set(key, next);
      if (oldValue === next) return;
      for (const win of windows) {
        win.dispatch("storage", { key, oldValue, newValue: next });
      }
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
  useEditor.getState().loadMap(fixture());
  useEditor.getState().setUiLang("en");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("executeAssetAction", () => {
  it("applies a mark to the selected station and keeps shared symbols intact", () => {
    useEditor.getState().selectStation("s1");
    const symbol = defaultStationSymbol("Roundel");
    const first = executeAssetAction({ type: "apply-mark", symbol });
    expect(first).toEqual({ ok: true, code: "AssetApplied" });
    let state = useEditor.getState();
    expect(state.map.stationSymbols?.[symbol.id]).toEqual(symbol);
    expect(state.map.stations["s1"]!.symbolId).toBe(symbol.id);
    expect(state.toast).toBe(t("en", "AssetApplied"));

    const changed = { ...symbol, layers: [{ ...symbol.layers[0]!, fill: "#ff0000" }] };
    const second = executeAssetAction({ type: "apply-mark", symbol: changed });
    expect(second.ok).toBe(true);
    state = useEditor.getState();
    const appliedId = state.map.stations["s1"]!.symbolId!;
    expect(appliedId).not.toBe(symbol.id);
    expect(state.map.stationSymbols?.[symbol.id]).toEqual(symbol);
    expect(state.map.stationSymbols?.[appliedId]?.layers[0]?.fill).toBe("#ff0000");
  });

  it("rejects invalid marks", () => {
    const base = defaultStationSymbol("Broken");
    const broken = {
      ...base,
      layers: [{ ...base.layers[0]!, strokeWidth: -1 }],
    };
    expect(executeAssetAction({ type: "apply-mark", symbol: broken })).toEqual({
      ok: false,
      code: "AssetActionFailed",
    });
  });

  it("applies a palette cyclically as one undoable step", () => {
    const result = executeAssetAction({
      type: "apply-palette",
      name: "Brand",
      colors: ["#123456", "#654321", "#abcdef"],
    });
    expect(result).toEqual({ ok: true, code: "AssetApplied" });
    let lines = useEditor.getState().map.lines;
    expect(lines["l1"]!.color).toBe("#123456");
    expect(lines["l2"]!.color).toBe("#654321");
    expect(useEditor.getState().toast).toBe(t("en", "AssetApplied"));

    useEditor.getState().undo();
    lines = useEditor.getState().map.lines;
    expect(lines["l1"]!.color).toBe("#111111");
    expect(lines["l2"]!.color).toBe("#222222");

    expect(executeAssetAction({ type: "apply-palette", name: "Bad", colors: ["red"] })).toEqual({
      ok: false,
      code: "AssetActionFailed",
    });

    useEditor.getState().loadMap(emptyMap("Blank"));
    const noLines = executeAssetAction({
      type: "apply-palette",
      name: "Brand",
      colors: ["#123456"],
    });
    expect(noLines).toEqual({ ok: false, code: "AssetNoLinesOnMap" });
    expect(useEditor.getState().toast).toBe(t("en", "AssetNoLinesOnMap"));
  });

  it("applies a template and rejects invalid templates", () => {
    const template = {
      name: "Print",
      style: { background: "#FAFAFA", stationRadius: 12 },
      linePalette: ["#123456"],
      stationRadius: 9,
    };
    expect(executeAssetAction({ type: "apply-template", template })).toEqual({
      ok: true,
      code: "AssetApplied",
    });
    const map = useEditor.getState().map;
    expect(map.style.background).toBe("#FAFAFA");
    expect(map.style.stationRadius).toBe(9);
    expect(map.lines["l1"]!.color).toBe("#123456");
    expect(map.lines["l2"]!.color).toBe("#123456");

    expect(
      executeAssetAction({
        type: "apply-template",
        template: { name: "Bad", style: { background: "nope" } },
      }),
    ).toEqual({ ok: false, code: "AssetActionFailed" });
  });

  it("captures marks, line colors, and map style into the shared library", () => {
    const mark = { ...defaultStationSymbol("Roundel"), id: "m1" };
    useEditor.getState().loadMap({ ...fixture(), stationSymbols: { m1: mark } });

    const marks = executeAssetAction({ type: "capture-map", target: "mark" });
    expect(marks).toEqual({ ok: true, code: "AssetMarksSaved", assetIds: ["m1"] });

    let library = loadAssetLibrary();
    expect(library.map((asset) => asset.id)).toContain("m1");
    expect(library.find((asset) => asset.id === "m1")).toMatchObject({
      kind: "mark",
      name: "Roundel",
    });

    const palette = executeAssetAction({ type: "capture-map", target: "palette" });
    expect(palette.ok).toBe(true);
    expect(palette.code).toBe("AssetPaletteSaved");
    expect(palette.assetIds).toHaveLength(1);
    library = loadAssetLibrary();
    expect(library.find((asset) => asset.kind === "palette")).toMatchObject({
      name: "Map colors",
      colors: ["#111111", "#222222"],
    });

    const template = executeAssetAction({
      type: "capture-map",
      target: "template",
      name: "My style",
    });
    expect(template).toMatchObject({ ok: true, code: "AssetTemplateSaved" });
    library = loadAssetLibrary();
    expect(library.find((asset) => asset.kind === "template")).toMatchObject({
      name: "My style",
      template: { linePalette: ["#111111", "#222222"] },
    });

    useEditor.getState().loadMap(emptyMap("Empty"));
    expect(executeAssetAction({ type: "capture-map", target: "mark" })).toEqual({
      ok: false,
      code: "AssetNoMarksOnMap",
    });
    expect(executeAssetAction({ type: "capture-map", target: "palette" })).toEqual({
      ok: false,
      code: "AssetNoLinesOnMap",
    });
  });

  it("overwrites captured marks with the same identifier instead of duplicating them", () => {
    saveAssetLibrary([createMarkAsset("Old name", defaultStationSymbol("Old"), "m1")]);
    const mark = { ...defaultStationSymbol("Roundel"), id: "m1" };
    useEditor.getState().loadMap({ ...fixture(), stationSymbols: { m1: mark } });
    const result = executeAssetAction({ type: "capture-map", target: "mark" });
    expect(result.ok).toBe(true);
    const library = loadAssetLibrary();
    expect(library.filter((asset) => asset.id === "m1")).toHaveLength(1);
    expect(library.find((asset) => asset.id === "m1")?.name).toBe("Roundel");
  });
});

describe("cross-window asset bridge", () => {
  it("runs a request from the standalone window in the editor window", async () => {
    const editorWindow = mockWindow();
    const assetWindow = mockWindow();
    const storage = crossWindowStorage([editorWindow, assetWindow]);
    vi.stubGlobal("localStorage", storage);

    vi.stubGlobal("window", editorWindow);
    const uninstall = installAssetRequestListener();

    vi.stubGlobal("window", assetWindow);
    const result = await requestAssetAction({
      type: "apply-palette",
      name: "Bridge",
      colors: ["#ABCDEF"],
    });
    expect(result).toEqual({ ok: true, code: "AssetApplied" });
    expect(useEditor.getState().map.lines["l1"]!.color).toBe("#ABCDEF");

    expect(JSON.parse(storage.getItem(ASSET_REQUEST_KEY) ?? "{}")).toMatchObject({
      action: { type: "apply-palette", colors: ["#ABCDEF"] },
    });
    expect(JSON.parse(storage.getItem(ASSET_RESPONSE_KEY) ?? "{}")).toMatchObject({
      ok: true,
      code: "AssetApplied",
    });
    expect(storage.getItem(ASSET_STORAGE_KEY)).toBeNull();

    vi.stubGlobal("window", editorWindow);
    uninstall();
  });

  it("times out with a clear error when no editor window answers", async () => {
    vi.useFakeTimers();
    const assetWindow = mockWindow();
    vi.stubGlobal("localStorage", crossWindowStorage([assetWindow]));
    vi.stubGlobal("window", assetWindow);

    const pending = requestAssetAction(
      { type: "apply-palette", name: "Bridge", colors: ["#ABCDEF"] },
      100,
    );
    await vi.advanceTimersByTimeAsync(100);
    await expect(pending).resolves.toEqual({ ok: false, code: "AssetNoEditor" });
  });

  it("captures used map assets through the bridge", async () => {
    const editorWindow = mockWindow();
    const assetWindow = mockWindow();
    const storage = crossWindowStorage([editorWindow, assetWindow]);
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("window", editorWindow);
    const uninstall = installAssetRequestListener();

    vi.stubGlobal("window", assetWindow);
    const result = await requestAssetAction({ type: "capture-map", target: "palette" });
    expect(result.ok).toBe(true);
    expect(result.code).toBe("AssetPaletteSaved");
    expect(result.assetIds).toHaveLength(1);
    expect(loadAssetLibrary()).toHaveLength(1);

    vi.stubGlobal("window", editorWindow);
    uninstall();
  });
});
