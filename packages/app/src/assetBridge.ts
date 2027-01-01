/**
 * Applies Asset Manager actions to the editor store. In the desktop app the
 * Asset Manager is a separate native window, so requests and results travel
 * through localStorage keys and storage events.
 */
import {
  createId,
  validateStationSymbol,
  validateTemplate,
  type StationTemplate,
  type StationSymbol,
} from "@nodal/core";
import { t } from "./i18n.js";
import {
  isHexColor,
  loadAssetLibrary,
  markAssetsFromMap,
  paletteAssetFromMap,
  saveAssetLibrary,
  templateAssetFromMap,
  type LibraryAsset,
} from "./assetLibrary.js";
import { useEditor } from "./store/useEditor.js";

export const ASSET_REQUEST_KEY = "nodal:asset-request";
export const ASSET_RESPONSE_KEY = "nodal:asset-response";

export type AssetAction =
  | { type: "apply-mark"; symbol: StationSymbol }
  | { type: "apply-palette"; name: string; colors: string[] }
  | { type: "apply-template"; template: StationTemplate }
  | { type: "capture-map"; target: "mark" | "palette" | "template"; name?: string };

export interface AssetActionResult {
  ok: boolean;
  code: string;
  assetIds?: string[];
}

function upsertAssets(assets: LibraryAsset[]): string[] {
  const merged = new Map(loadAssetLibrary().map((asset) => [asset.id, asset]));
  for (const asset of assets) merged.set(asset.id, asset);
  saveAssetLibrary([...merged.values()]);
  return assets.map((asset) => asset.id);
}

/** Run an asset action in the editor window that owns the current map. */
export function executeAssetAction(action: AssetAction): AssetActionResult {
  try {
    switch (action.type) {
      case "apply-mark": {
        if (validateStationSymbol(action.symbol).length > 0) {
          return { ok: false, code: "AssetActionFailed" };
        }
        const state = useEditor.getState();
        const symbol = structuredClone(action.symbol);
        const existing = state.map.stationSymbols?.[symbol.id];
        if (existing && JSON.stringify(existing) !== JSON.stringify(symbol)) {
          symbol.id = createId();
        }
        state.saveStationSymbol(symbol, state.selectedStationId ?? undefined);
        state.setToast(t(state.uiLang, "AssetApplied"));
        return { ok: true, code: "AssetApplied" };
      }
      case "apply-palette": {
        const colors = action.colors.filter(isHexColor);
        if (colors.length === 0) return { ok: false, code: "AssetActionFailed" };
        const state = useEditor.getState();
        if (Object.keys(state.map.lines).length === 0) {
          state.setToast(t(state.uiLang, "AssetNoLinesOnMap"));
          return { ok: false, code: "AssetNoLinesOnMap" };
        }
        state.applyLinePalette(action.name, colors);
        state.setToast(t(state.uiLang, "AssetApplied"));
        return { ok: true, code: "AssetApplied" };
      }
      case "apply-template": {
        if (validateTemplate(action.template).length > 0) {
          return { ok: false, code: "AssetActionFailed" };
        }
        const state = useEditor.getState();
        state.applyTemplate(structuredClone(action.template));
        state.setToast(t(state.uiLang, "AssetApplied"));
        return { ok: true, code: "AssetApplied" };
      }
      case "capture-map": {
        const state = useEditor.getState();
        const language = state.uiLang;
        if (action.target === "mark") {
          const assets = markAssetsFromMap(state.map, t(language, "NewMarkName"));
          if (assets.length === 0) return { ok: false, code: "AssetNoMarksOnMap" };
          const assetIds = upsertAssets(assets);
          return { ok: true, code: "AssetMarksSaved", assetIds };
        }
        if (action.target === "palette") {
          const name = action.name?.trim() || t(language, "SavedPaletteName");
          const asset = paletteAssetFromMap(state.map, name);
          if (!asset) return { ok: false, code: "AssetNoLinesOnMap" };
          const assetIds = upsertAssets([asset]);
          return { ok: true, code: "AssetPaletteSaved", assetIds };
        }
        const name = action.name?.trim() || t(language, "SavedTemplateName");
        const asset = templateAssetFromMap(state.map, name);
        const assetIds = upsertAssets([asset]);
        return { ok: true, code: "AssetTemplateSaved", assetIds };
      }
      default:
        return { ok: false, code: "AssetActionFailed" };
    }
  } catch {
    return { ok: false, code: "AssetActionFailed" };
  }
}

/** Installed in the editor window to serve requests from the standalone window. */
export function installAssetRequestListener(): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key !== ASSET_REQUEST_KEY || !event.newValue) return;
    let request: { id?: unknown; action?: unknown };
    try {
      request = JSON.parse(event.newValue) as { id?: unknown; action?: unknown };
    } catch {
      return;
    }
    if (typeof request.id !== "string" || !request.id) return;
    if (typeof request.action !== "object" || request.action === null) return;
    const result = executeAssetAction(request.action as AssetAction);
    try {
      localStorage.setItem(
        ASSET_RESPONSE_KEY,
        JSON.stringify({ id: request.id, ...result, at: Date.now() }),
      );
    } catch {
      /* ignore */
    }
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

/** Ask the open editor window to run an action. Resolves with a no-editor error on timeout. */
export function requestAssetAction(
  action: AssetAction,
  timeoutMs = 1500,
): Promise<AssetActionResult> {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return Promise.resolve({ ok: false, code: "AssetActionFailed" });
  }
  return new Promise((resolve) => {
    const id = createId();
    let settled = false;
    const cleanup = () => {
      window.removeEventListener("storage", onStorage);
      clearTimeout(timer);
    };
    const finish = (result: AssetActionResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== ASSET_RESPONSE_KEY || !event.newValue) return;
      try {
        const response = JSON.parse(event.newValue) as {
          id?: unknown;
          ok?: unknown;
          code?: unknown;
          assetIds?: unknown;
        };
        if (response.id !== id) return;
        const result: AssetActionResult = {
          ok: response.ok === true,
          code: typeof response.code === "string" ? response.code : "AssetActionFailed",
        };
        if (Array.isArray(response.assetIds)) {
          const assetIds = response.assetIds.filter(
            (value): value is string => typeof value === "string",
          );
          if (assetIds.length) result.assetIds = assetIds;
        }
        finish(result);
      } catch {
        /* ignore malformed responses */
      }
    };
    window.addEventListener("storage", onStorage);
    const timer = setTimeout(() => finish({ ok: false, code: "AssetNoEditor" }), timeoutMs);
    try {
      localStorage.setItem(ASSET_REQUEST_KEY, JSON.stringify({ id, action, at: Date.now() }));
    } catch {
      finish({ ok: false, code: "AssetActionFailed" });
    }
  });
}
