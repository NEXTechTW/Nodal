/**
 * Cross-map asset library. Assets live in localStorage so the main editor
 * and the standalone desktop Asset Manager window share one collection.
 */
import {
  createId,
  emptyMap,
  validateStationSymbol,
  validateTemplate,
  type MetroMap,
  type StationSymbol,
  type StationTemplate,
} from "@nodal/core";
import { TRANSIT_PALETTE } from "./palette.js";

export const ASSET_STORAGE_KEY = "nodal:assets";
export const ASSET_CHANGED_EVENT = "nodal:assets-changed";
export const MAX_LIBRARY_ASSETS = 200;
export const MAX_PALETTE_COLORS = 24;
export const MAX_ASSET_NAME_LENGTH = 100;

export type AssetKind = "mark" | "palette" | "template";

interface BaseAsset {
  id: string;
  name: string;
  updatedAt: number;
}

export interface MarkAsset extends BaseAsset {
  kind: "mark";
  symbol: StationSymbol;
}

export interface PaletteAsset extends BaseAsset {
  kind: "palette";
  colors: string[];
}

export interface TemplateAsset extends BaseAsset {
  kind: "template";
  template: StationTemplate;
}

export type LibraryAsset = MarkAsset | PaletteAsset | TemplateAsset;

export const DEFAULT_PALETTE_COLORS: string[] = TRANSIT_PALETTE.slice(0, 8).map((p) => p.color);

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const STYLE_KEYS = [
  "background",
  "gridStep",
  "cornerRadius",
  "labelLanguage",
  "fontSize",
  "stationRadius",
  "fontFamily",
  "labelColor",
  "fontWeight",
  "fontStyle",
  "textTransform",
  "letterSpacing",
] as const;

type NormalizeOptions = { fallbackName?: string };
type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_COLOR_RE.test(value);
}

export function normalizeAssetName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_ASSET_NAME_LENGTH);
}

function normalizeId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, 120) : null;
}

export function normalizePaletteColors(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const colors: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const color = entry.trim();
    if (!HEX_COLOR_RE.test(color) || colors.includes(color)) continue;
    colors.push(color);
    if (colors.length >= MAX_PALETTE_COLORS) break;
  }
  return colors;
}

export function defaultStationSymbol(name = "Custom mark"): StationSymbol {
  return {
    id: createId(),
    name,
    layers: [
      {
        id: createId(),
        type: "circle",
        x: 0,
        y: 0,
        width: 24,
        height: 24,
        rotation: 0,
        fill: "#ffffff",
        stroke: "currentColor",
        strokeWidth: 3,
      },
    ],
  };
}

export function createMarkAsset(name: string, symbol?: StationSymbol, id?: string): MarkAsset {
  const assetId = id ?? normalizeId(symbol?.id) ?? createId();
  const assetName = normalizeAssetName(name) || "Custom mark";
  const clean = symbol ? structuredClone(symbol) : defaultStationSymbol(assetName);
  clean.id = assetId;
  clean.name = assetName;
  return {
    id: assetId,
    kind: "mark",
    name: assetName,
    updatedAt: Date.now(),
    symbol: clean,
  };
}

export function createPaletteAsset(
  name: string,
  colors: string[] = DEFAULT_PALETTE_COLORS,
  id?: string,
): PaletteAsset {
  const assetName = normalizeAssetName(name) || "Custom palette";
  const cleanColors = normalizePaletteColors(colors);
  return {
    id: id ?? createId(),
    kind: "palette",
    name: assetName,
    updatedAt: Date.now(),
    colors: cleanColors.length ? cleanColors : [...DEFAULT_PALETTE_COLORS],
  };
}

function sanitizeTemplateStyle(style: unknown): NonNullable<StationTemplate["style"]> | undefined {
  if (!isRecord(style)) return undefined;
  const clean: Record<string, string | number> = {};
  for (const key of STYLE_KEYS) {
    const value = style[key];
    if (typeof value === "string" || (typeof value === "number" && Number.isFinite(value))) {
      clean[key] = value;
    }
  }
  return Object.keys(clean).length
    ? (clean as NonNullable<StationTemplate["style"]>)
    : undefined;
}

function sanitizeTemplate(value: StationTemplate, name: string): StationTemplate {
  const style = sanitizeTemplateStyle(value.style);
  const linePalette = Array.isArray(value.linePalette)
    ? value.linePalette.filter(isHexColor)
    : undefined;
  const template: StationTemplate = { name };
  if (typeof value.description === "string" && value.description.trim()) {
    template.description = value.description.trim().slice(0, 300);
  }
  if (style) template.style = style;
  if (linePalette && linePalette.length) template.linePalette = linePalette;
  if (typeof value.stationRadius === "number" && Number.isFinite(value.stationRadius)) {
    template.stationRadius = value.stationRadius;
  }
  return template;
}

export function createTemplateAsset(
  name: string,
  template?: StationTemplate,
  id?: string,
): TemplateAsset {
  const assetName = normalizeAssetName(name) || "Map template";
  const candidate = template ?? { name: assetName };
  const valid = validateTemplate(candidate).length === 0;
  const clean = valid ? sanitizeTemplate(candidate, assetName) : { name: assetName };
  return {
    id: id ?? createId(),
    kind: "template",
    name: assetName,
    updatedAt: Date.now(),
    template: clean,
  };
}

export function normalizeAsset(value: unknown, options: NormalizeOptions = {}): LibraryAsset | null {
  if (!isRecord(value)) return null;
  const kind = value.kind;
  if (kind !== "mark" && kind !== "palette" && kind !== "template") return null;
  const updatedAt =
    typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt)
      ? value.updatedAt
      : Date.now();

  if (kind === "mark") {
    if (!isRecord(value.symbol)) return null;
    const symbolRaw = value.symbol;
    const name =
      normalizeAssetName(value.name) ||
      normalizeAssetName(symbolRaw.name) ||
      normalizeAssetName(options.fallbackName);
    if (!name) return null;
    const id = normalizeId(value.id) ?? normalizeId(symbolRaw.id) ?? createId();
    const candidate: RecordValue = { ...symbolRaw, id, name };
    if (validateStationSymbol(candidate).length > 0) return null;
    const symbol = candidate as unknown as StationSymbol;
    return { id, kind: "mark", name, updatedAt, symbol };
  }

  if (kind === "palette") {
    const rawColors = value.colors;
    if (
      !Array.isArray(rawColors) ||
      rawColors.length === 0 ||
      rawColors.length > MAX_PALETTE_COLORS ||
      rawColors.some((entry) => typeof entry !== "string" || !HEX_COLOR_RE.test(entry.trim()))
    ) {
      return null;
    }
    const name = normalizeAssetName(value.name) || normalizeAssetName(options.fallbackName);
    const colors = normalizePaletteColors(rawColors);
    if (!name || colors.length === 0) return null;
    const id = normalizeId(value.id) ?? createId();
    return { id, kind: "palette", name, updatedAt, colors };
  }

  if (!isRecord(value.template)) return null;
  const templateRaw = value.template;
  const name =
    normalizeAssetName(value.name) ||
    normalizeAssetName(templateRaw.name) ||
    normalizeAssetName(options.fallbackName);
  if (!name) return null;
  const candidate: RecordValue = { ...templateRaw, name };
  if (validateTemplate(candidate).length > 0) return null;
  const template = sanitizeTemplate(candidate as unknown as StationTemplate, name);
  const id = normalizeId(value.id) ?? createId();
  return { id, kind: "template", name, updatedAt, template };
}

function normalizeImportedItem(
  value: unknown,
  options: NormalizeOptions = {},
): LibraryAsset | null {
  if (!isRecord(value)) return null;
  if (value.kind === "mark" || value.kind === "palette" || value.kind === "template") {
    return normalizeAsset(value, options);
  }
  if (Array.isArray(value.layers)) {
    return normalizeAsset(
      { kind: "mark", name: value.name, id: value.id, symbol: value },
      options,
    );
  }
  if (Array.isArray(value.colors)) {
    return normalizeAsset({ kind: "palette", name: value.name, colors: value.colors }, options);
  }
  if (
    isRecord(value.style) ||
    Array.isArray(value.linePalette) ||
    typeof value.stationRadius === "number"
  ) {
    return normalizeAsset({ kind: "template", name: value.name, template: value }, options);
  }
  return null;
}

/** Parse a single asset, a bare template/mark/palette, an array, or a library file. */
export function parseImportedAssets(text: string, fallbackName?: string): LibraryAsset[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  const options: NormalizeOptions = fallbackName ? { fallbackName } : {};
  const items = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.assets)
      ? parsed.assets
      : [parsed];
  const out: LibraryAsset[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const asset = normalizeImportedItem(item, options);
    if (!asset) continue;
    if (seen.has(asset.id)) {
      const nextId = createId();
      if (asset.kind === "mark") asset.symbol.id = nextId;
      asset.id = nextId;
    }
    seen.add(asset.id);
    out.push(asset);
    if (out.length >= MAX_LIBRARY_ASSETS) break;
  }
  return out;
}

export function loadAssetLibrary(): LibraryAsset[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const stored = localStorage.getItem(ASSET_STORAGE_KEY);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    const list =
      Array.isArray(parsed)
        ? parsed
        : isRecord(parsed) && Array.isArray(parsed.assets)
          ? parsed.assets
          : [];
    const out: LibraryAsset[] = [];
    const seen = new Set<string>();
    for (const item of list) {
      const asset = normalizeAsset(item);
      if (!asset || seen.has(asset.id)) continue;
      seen.add(asset.id);
      out.push(asset);
      if (out.length >= MAX_LIBRARY_ASSETS) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function saveAssetLibrary(assets: LibraryAsset[]): LibraryAsset[] {
  const normalized: LibraryAsset[] = [];
  const seen = new Set<string>();
  for (const item of assets) {
    const asset = normalizeAsset(item);
    if (!asset || seen.has(asset.id)) continue;
    seen.add(asset.id);
    normalized.push(asset);
    if (normalized.length >= MAX_LIBRARY_ASSETS) break;
  }
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(
        ASSET_STORAGE_KEY,
        JSON.stringify({ version: 1, assets: normalized }),
      );
    }
  } catch {
    /* storage may be unavailable or full */
  }
  if (typeof window !== "undefined" && typeof Event !== "undefined") {
    window.dispatchEvent(new Event(ASSET_CHANGED_EVENT));
  }
  return normalized;
}

export function serializeLibrary(assets: LibraryAsset[]): string {
  return JSON.stringify({ version: 1, assets }, null, 2);
}

export function markAssetsFromMap(map: MetroMap, fallbackName: string): MarkAsset[] {
  return Object.values(map.stationSymbols ?? {}).map((symbol) =>
    createMarkAsset(symbol.name.trim() ? symbol.name : fallbackName, symbol, symbol.id),
  );
}

export function paletteAssetFromMap(map: MetroMap, name: string): PaletteAsset | null {
  const colors = Object.values(map.lines)
    .map((line) => line.color)
    .filter(isHexColor);
  if (colors.length === 0) return null;
  return createPaletteAsset(name, colors);
}

export function templateAssetFromMap(map: MetroMap, name: string): TemplateAsset {
  const template: StationTemplate = {
    name,
    style: sanitizeTemplateStyle(structuredClone(map.style)) ?? {},
    linePalette: Object.values(map.lines)
      .map((line) => line.color)
      .filter(isHexColor),
    stationRadius: map.style.stationRadius,
  };
  return createTemplateAsset(name, template);
}

export function emptyTemplateAsset(name = "Map template"): TemplateAsset {
  const fallback = emptyMap().style;
  const templateName = normalizeAssetName(name) || "Map template";
  return createTemplateAsset(templateName, {
    name: templateName,
    style: fallback,
    linePalette: [...DEFAULT_PALETTE_COLORS],
    stationRadius: fallback.stationRadius,
  });
}

/** Merge imported assets without overwriting existing items; ID clashes get a new ID. */
export function mergeAssetLibraries(
  existing: LibraryAsset[],
  imported: LibraryAsset[],
): { assets: LibraryAsset[]; added: LibraryAsset[] } {
  const assets: LibraryAsset[] = [];
  const used = new Set<string>();
  for (const asset of existing) {
    if (used.has(asset.id)) continue;
    used.add(asset.id);
    assets.push(asset);
  }
  const added: LibraryAsset[] = [];
  for (const item of imported) {
    if (assets.length >= MAX_LIBRARY_ASSETS) break;
    let candidate: LibraryAsset | null = item;
    if (used.has(candidate.id)) {
      const id = createId();
      candidate = normalizeAsset(
        candidate.kind === "mark"
          ? { ...candidate, id, symbol: { ...candidate.symbol, id } }
          : { ...candidate, id },
      );
      if (!candidate) continue;
    }
    if (used.has(candidate.id)) continue;
    used.add(candidate.id);
    assets.push(candidate);
    added.push(candidate);
  }
  return { assets, added };
}
