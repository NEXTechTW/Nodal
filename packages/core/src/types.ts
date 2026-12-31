/**
 * Nodal ??core data model.
 * Spec: PROJECT.md §4 (draft). This is the single source of truth.
 * `core` has zero UI dependencies so it runs in Node for CLI / batch export.
 */

export type ID = string;

export interface Vec2 {
  x: number;
  y: number;
}

export type Anchor = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

export type StationKind = "normal" | "interchange" | "terminus";

export type LineStyle = "solid" | "dashed" | "double";

export interface StationSymbolLayer {
  id: string;
  type: "circle" | "rect" | "line" | "path";
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  rotation: number;
  /** Native local SVG path coordinates; width/height do not resize paths. */
  d?: string;
  /** Native SVG geometry normalization, applied before editable rotation/translation. */
  matrix?: [number, number, number, number, number, number];
}

export interface StationSymbol {
  id: string;
  name: string;
  layers: StationSymbolLayer[];
}

export interface Station {
  id: ID;
  /** Multi-locale names, e.g. { en: "Central", "zh-TW": "中央" } */
  name: Record<string, string>;
  position: Vec2;
  kind: StationKind;
  labelAnchor: Anchor;
  /** Optional manual label offset in map units. */
  labelOffset?: Vec2;
  /** Rotation in degrees for the station mark + label. */
  rotation?: number;
  symbolId?: string;
}

export interface Segment {
  from: ID;
  to: ID;
  waypoints?: Vec2[];
}

export interface Line {
  id: ID;
  name: Record<string, string>;
  color: string; // hex, e.g. "#E00034"
  segments: Segment[];
  style: LineStyle;
  /** Width in map units (map units = pixels at zoom 1). Default 10 when unset. */
  width?: number;
}

export interface LabelStyle {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  fontStyle?: "normal" | "italic";
  textDecoration?: "none" | "underline" | "line-through";
  textTransform?: "none" | "uppercase" | "lowercase";
  color?: string;
  opacity?: number;
  letterSpacing?: number;
  lineHeight?: number;
  textAlign?: "start" | "middle" | "end";
  rotation?: number;
  backgroundColor?: string;
  backgroundOpacity?: number;
  paddingX?: number;
  paddingY?: number;
  borderRadius?: number;
  borderColor?: string;
  borderWidth?: number;
  strokeColor?: string;
  strokeWidth?: number;
}

export interface Label {
  id: ID;
  /** Station or line the label belongs to. */
  targetId: ID;
  targetKind: "station" | "line";
  text: Record<string, string>;
  position: Vec2;
  anchor: Anchor;
  /** Optional rich per-label styling. Falls back to map.style when unset. */
  style?: LabelStyle;
}

export interface MapStyle {
  background: string;
  gridStep: number;
  cornerRadius: number;
  /** Deprecated: 45° snap was removed. Accepted on load, ignored at runtime. */
  snap45?: boolean;
  labelLanguage: string;
  fontSize: number;
  stationRadius: number;
  fontFamily?: string;
  /** Label text colour (hex). Defaults to black. */
  labelColor?: string;
  /** Label weight (400/500/600/700). */
  fontWeight?: number;
  /** Label style: normal | italic. */
  fontStyle?: string;
  /** Label case: none | uppercase | lowercase. */
  textTransform?: string;
  /** Label letter spacing (px). */
  letterSpacing?: number;
}

export interface TransferLink {
  id: ID;
  from: ID;
  to: ID;
  /** e.g. "?��??�口?��??�院" ??drawn at the midpoint. */
  label?: Record<string, string>;
}

export interface MetroMap {
  schemaVersion: number;
  meta: { title: string; author?: string; createdAt: string };
  stations: Record<ID, Station>;
  lines: Record<ID, Line>;
  labels: Record<ID, Label>;
  transfers?: Record<ID, TransferLink>;
  stationSymbols?: Record<string, StationSymbol>;
  style: MapStyle;
}

export const CURRENT_SCHEMA_VERSION = 1;

export function emptyMap(title = "Untitled map"): MetroMap {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    meta: { title, createdAt: new Date().toISOString() },
    stations: {},
    lines: {},
    labels: {},
    style: {
      background: "#FFFFFF",
      gridStep: 40,
      cornerRadius: 36,
      labelLanguage: "en",
      fontSize: 14,
      stationRadius: 8,
      fontFamily: "Noto Sans, sans-serif",
      labelColor: "#000000",
      fontWeight: 500,
      fontStyle: "normal",
      textTransform: "none",
      letterSpacing: 0,
    },
  };
}

const CHINESE_NAME_KEYS = ["zh-TW", "zh-Hant", "zh-HK", "zh-MO", "zh-CN", "zh-Hans", "zh-SG", "zh"];

function nameLanguageKeys(lang: string): string[] {
  const keys: string[] = [];
  const add = (key: string) => {
    if (key && !keys.some((k) => k.toLowerCase() === key.toLowerCase())) keys.push(key);
  };
  add(lang);
  const lower = lang.toLowerCase();
  const base = lower.split("-")[0] ?? lower;
  if (base === "zh") {
    const simplified =
      lower.includes("hans") || lower === "zh-cn" || lower === "zh-sg" || lower === "zh-my";
    if (simplified) {
      ["zh-Hans", "zh-CN", "zh-SG", "zh", "zh-TW", "zh-Hant", "zh-HK", "zh-MO"].forEach(add);
    } else {
      ["zh-Hant", "zh-TW", "zh-HK", "zh-MO", "zh", "zh-Hans", "zh-CN", "zh-SG"].forEach(add);
    }
  } else if (base === "en") {
    ["en", "en-US", "en-GB", "en-AU", "en-CA"].forEach(add);
  } else if (base === "ja") {
    ["ja", "ja-JP"].forEach(add);
  } else if (base === "ko") {
    ["ko", "ko-KR"].forEach(add);
  } else if (base === "ru") {
    ["ru", "ru-RU"].forEach(add);
  } else if (base !== "ar") {
    add(base);
  }
  return keys;
}

function findName(name: Record<string, string>, keys: string[]): string | undefined {
  const entries = Object.entries(name);
  for (const key of keys) {
    const value = name[key];
    if (typeof value === "string" && value.trim()) return value;
    // Map files are hand-editable, so match language tags case-insensitively too.
    const lower = key.toLowerCase();
    const hit = entries.find(
      ([k, v]) => k.toLowerCase() === lower && typeof v === "string" && v.trim(),
    );
    if (hit) return hit[1];
  }
  return undefined;
}

export function displayName(
  name: Record<string, string>,
  fallback = "Untitled",
  lang?: string,
): string {
  const keys: string[] = [];
  const add = (key: string) => {
    if (key && !keys.some((k) => k.toLowerCase() === key.toLowerCase())) keys.push(key);
  };
  if (lang?.trim()) nameLanguageKeys(lang).forEach(add);
  // English and Traditional Chinese are the languages older maps are most
  // likely to carry, so try them before arbitrary keys.
  add("en");
  add("zh-TW");
  CHINESE_NAME_KEYS.forEach(add);
  Object.keys(name).forEach(add);
  return findName(name, keys) ?? fallback;
}
