/**
 * Validation + migration.
 * Every file carries `schemaVersion` (PROJECT.md §3). Migrations are pure.
 */
import { CURRENT_SCHEMA_VERSION, type MetroMap } from "./types.js";
import { aarcToMetroMap, isAarc } from "./aarc.js";
import { validateStationSymbol } from "./station-symbols.js";

export interface ValidationIssue {
  path: string;
  message: string;
}

const ANCHORS = new Set(["N","NE","E","SE","S","SW","W","NW"]);
const STATION_KINDS = new Set(["normal","interchange","terminus"]);
const LINE_STYLES = new Set(["solid","dashed","double"]);
const FONT_STYLES = new Set(["normal","italic"]);
const TEXT_DECORATIONS = new Set(["none","underline","line-through"]);
const TEXT_TRANSFORMS = new Set(["none","uppercase","lowercase"]);
const TEXT_ALIGNS = new Set(["start","middle","end"]);
const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const finiteNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

type IssuePush = (path: string, message: string) => void;

function validateStringMap(value: unknown, path: string, push: IssuePush): void {
  if (!isObj(value)) {
    push(path, "must be an object");
    return;
  }
  if (Object.values(value).some((v) => typeof v !== "string")) {
    push(path, "values must be strings");
  }
}

function validateLabelStyle(value: unknown, path: string, push: IssuePush): void {
  if (!isObj(value)) {
    push(path, "must be an object");
    return;
  }
  for (const key of ["color", "backgroundColor", "borderColor", "strokeColor"] as const) {
    const color = value[key];
    if (color !== undefined && (typeof color !== "string" || !HEX_RE.test(color))) {
      push(`${path}.${key}`, "must be a hex color");
    }
  }
  for (const key of ["fontSize", "lineHeight"] as const) {
    const n = value[key];
    if (n !== undefined && (!finiteNum(n) || n <= 0)) {
      push(`${path}.${key}`, "must be a finite number > 0");
    }
  }
  for (const key of ["paddingX", "paddingY", "borderRadius", "borderWidth", "strokeWidth"] as const) {
    const n = value[key];
    if (n !== undefined && (!finiteNum(n) || n < 0)) {
      push(`${path}.${key}`, "must be a finite number >= 0");
    }
  }
  for (const key of ["opacity", "backgroundOpacity"] as const) {
    const n = value[key];
    if (n !== undefined && (!finiteNum(n) || n < 0 || n > 1)) {
      push(`${path}.${key}`, "must be a finite number from 0 to 1");
    }
  }
  for (const key of ["letterSpacing", "rotation"] as const) {
    const n = value[key];
    if (n !== undefined && !finiteNum(n)) push(`${path}.${key}`, "must be a finite number");
  }
  if (value.fontWeight !== undefined && (!finiteNum(value.fontWeight) || value.fontWeight < 1 || value.fontWeight > 1000)) {
    push(`${path}.fontWeight`, "must be a finite number from 1 to 1000");
  }
  if (value.fontFamily !== undefined && typeof value.fontFamily !== "string") {
    push(`${path}.fontFamily`, "must be a string");
  }
  if (value.fontStyle !== undefined && (typeof value.fontStyle !== "string" || !FONT_STYLES.has(value.fontStyle))) {
    push(`${path}.fontStyle`, "must be normal or italic");
  }
  if (value.textDecoration !== undefined && (typeof value.textDecoration !== "string" || !TEXT_DECORATIONS.has(value.textDecoration))) {
    push(`${path}.textDecoration`, "must be none, underline, or line-through");
  }
  if (value.textTransform !== undefined && (typeof value.textTransform !== "string" || !TEXT_TRANSFORMS.has(value.textTransform))) {
    push(`${path}.textTransform`, "must be none, uppercase, or lowercase");
  }
  if (value.textAlign !== undefined && (typeof value.textAlign !== "string" || !TEXT_ALIGNS.has(value.textAlign))) {
    push(`${path}.textAlign`, "must be start, middle, or end");
  }
}

export function validateMap(value: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const push = (path: string, message: string) => issues.push({ path, message });

  if (!isObj(value)) {
    push("$", "Root must be an object");
    return issues;
  }

  if (value.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    push("$.schemaVersion", `Expected ${CURRENT_SCHEMA_VERSION}, got ${String(value.schemaVersion)}`);
  }
  if (!isObj(value.meta) || typeof value.meta.title !== "string") {
    push("$.meta.title", "meta.title must be a string");
  }
  if (!isObj(value.stations)) push("$.stations", "stations must be an object");
  if (!isObj(value.lines)) push("$.lines", "lines must be an object");
  if (!isObj(value.labels)) push("$.labels", "labels must be an object");
  if (value.transfers !== undefined && !isObj(value.transfers)) push("$.transfers", "transfers must be an object");
  const symbols = isObj(value.stationSymbols) ? value.stationSymbols : {};
  if (value.stationSymbols !== undefined && !isObj(value.stationSymbols)) push("$.stationSymbols", "stationSymbols must be an object");
  for (const [id, symbol] of Object.entries(symbols)) {
    for (const issue of validateStationSymbol(symbol)) push(`$.stationSymbols.${id}${issue.path.slice(1)}`, issue.message);
    if (isObj(symbol) && symbol.id !== id) push(`$.stationSymbols.${id}.id`, "must match the symbol dictionary key");
  }
  if (!isObj(value.style)) {
    push("$.style", "style must be an object");
    return issues;
  }

  const style = value.style as Record<string, unknown>;
  if (typeof style.background !== "string" || !HEX_RE.test(style.background)) {
    push("$.style.background", "must be a hex color");
  }
  if (!finiteNum(style.gridStep) || style.gridStep <= 0) {
    push("$.style.gridStep", "must be a finite number > 0");
  }
  if (!finiteNum(style.cornerRadius) || style.cornerRadius < 0) {
    push("$.style.cornerRadius", "must be a finite number >= 0");
  }
  // snap45 is deprecated and ignored; validate only when present.
  if (style.snap45 !== undefined && typeof style.snap45 !== "boolean") push("$.style.snap45", "must be boolean");
  if (typeof style.labelLanguage !== "string") push("$.style.labelLanguage", "must be string");
  if (style.labelColor !== undefined && (typeof style.labelColor !== "string" || !HEX_RE.test(style.labelColor))) {
    push("$.style.labelColor", "must be a hex color");
  }
  if (!finiteNum(style.fontSize) || style.fontSize <= 0) push("$.style.fontSize", "must be a finite number > 0");
  if (!finiteNum(style.stationRadius) || style.stationRadius <= 0) {
    push("$.style.stationRadius", "must be a finite number > 0");
  }
  if (style.fontFamily !== undefined && typeof style.fontFamily !== "string") {
    push("$.style.fontFamily", "must be a string");
  }
  if (style.fontWeight !== undefined && (!finiteNum(style.fontWeight) || style.fontWeight < 1 || style.fontWeight > 1000)) {
    push("$.style.fontWeight", "must be a finite number from 1 to 1000");
  }
  if (style.fontStyle !== undefined && (typeof style.fontStyle !== "string" || !FONT_STYLES.has(style.fontStyle))) {
    push("$.style.fontStyle", "must be normal or italic");
  }
  if (style.textTransform !== undefined && (typeof style.textTransform !== "string" || !TEXT_TRANSFORMS.has(style.textTransform))) {
    push("$.style.textTransform", "must be none, uppercase, or lowercase");
  }
  if (style.letterSpacing !== undefined && !finiteNum(style.letterSpacing)) {
    push("$.style.letterSpacing", "must be a finite number");
  }

  const stations = isObj(value.stations) ? value.stations : {};
  for (const [id, raw] of Object.entries(stations)) {
    if (!isObj(raw)) { push(`$.stations.${id}`, "must be object"); continue; }
    if (raw.id !== id) push(`$.stations.${id}.id`, "must match the station dictionary key");
    const pos = raw.position as { x?: unknown; y?: unknown } | undefined;
    if (!pos || !finiteNum(pos.x) || !finiteNum(pos.y)) {
      push(`$.stations.${id}.position`, "position.x/y must be finite numbers");
    }
    if (raw.labelOffset !== undefined) {
      const lo = raw.labelOffset as { x?: unknown; y?: unknown };
      if (!isObj(raw.labelOffset) || !finiteNum(lo.x) || !finiteNum(lo.y)) {
        push(`$.stations.${id}.labelOffset`, "labelOffset.x/y must be finite numbers");
      }
    }
    if (typeof raw.kind !== "string" || !STATION_KINDS.has(raw.kind)) {
      push(`$.stations.${id}.kind`, "unknown station kind");
    }
    if (typeof raw.labelAnchor !== "string" || !ANCHORS.has(raw.labelAnchor)) {
      push(`$.stations.${id}.labelAnchor`, "unknown anchor");
    }
    if (raw.rotation !== undefined && !finiteNum(raw.rotation)) {
      push(`$.stations.${id}.rotation`, "rotation must be a finite number");
    }
    if (!isObj(raw.name)) push(`$.stations.${id}.name`, "name must be an object");
    else if (Object.values(raw.name).some((v) => typeof v !== "string")) {
      push(`$.stations.${id}.name`, "name values must be strings");
    }
    if (raw.symbolId !== undefined && (typeof raw.symbolId !== "string" || !Object.hasOwn(symbols, raw.symbolId))) {
      push(`$.stations.${id}.symbolId`, "must reference an existing station symbol");
    }
  }

  const lines = isObj(value.lines) ? value.lines : {};
  for (const [id, raw] of Object.entries(lines)) {
    if (!isObj(raw)) { push(`$.lines.${id}`, "must be object"); continue; }
    if (raw.id !== id) push(`$.lines.${id}.id`, "must match the line dictionary key");
    if (typeof raw.color !== "string" || !HEX_RE.test(raw.color)) {
      push(`$.lines.${id}.color`, "must be hex color");
    }
    if (typeof raw.style !== "string" || !LINE_STYLES.has(raw.style)) {
      push(`$.lines.${id}.style`, "unknown line style");
    }
    if (raw.width !== undefined && (!finiteNum(raw.width) || raw.width <= 0)) {
      push(`$.lines.${id}.width`, "width must be a number > 0");
    }
    if (!isObj(raw.name)) push(`$.lines.${id}.name`, "name must be an object");
    else if (Object.values(raw.name).some((v) => typeof v !== "string")) {
      push(`$.lines.${id}.name`, "name values must be strings");
    }

    const segs = raw.segments;
    if (!Array.isArray(segs)) { push(`$.lines.${id}.segments`, "must be array"); continue; }
    for (const [i, s] of segs.entries()) {
      if (!isObj(s)) { push(`$.lines.${id}.segments[${i}]`, "must be object"); continue; }
      if (typeof s.from !== "string" || typeof s.to !== "string") {
        push(`$.lines.${id}.segments[${i}]`, "from/to must be station IDs");
        continue;
      }
      if (!Object.hasOwn(stations, s.from)) push(`$.lines.${id}.segments[${i}].from`, `unknown station ${String(s.from)}`);
      if (!Object.hasOwn(stations, s.to)) push(`$.lines.${id}.segments[${i}].to`, `unknown station ${String(s.to)}`);
      if (s.from === s.to) push(`$.lines.${id}.segments[${i}]`, "segment endpoints must differ");
      if (s.waypoints !== undefined) {
        if (!Array.isArray(s.waypoints)) {
          push(`$.lines.${id}.segments[${i}].waypoints`, "waypoints must be an array");
        } else {
          s.waypoints.forEach((w, wi) => {
            const wp = w as { x?: unknown; y?: unknown } | null;
            if (!wp || !finiteNum(wp.x) || !finiteNum(wp.y)) {
              push(`$.lines.${id}.segments[${i}].waypoints[${wi}]`, "waypoint x/y must be finite numbers");
            }
          });
        }
      }
    }
  }

  const labels = isObj(value.labels) ? value.labels : {};
  for (const [id, raw] of Object.entries(labels)) {
    const path = `$.labels.${id}`;
    if (!isObj(raw)) { push(path, "must be an object"); continue; }
    if (raw.id !== id) push(`${path}.id`, "must match the label dictionary key");
    if (typeof raw.targetId !== "string" || !raw.targetId) push(`${path}.targetId`, "must be a nonempty string");
    if (raw.targetKind !== "station" && raw.targetKind !== "line") push(`${path}.targetKind`, "must be station or line");
    validateStringMap(raw.text, `${path}.text`, push);
    const pos = raw.position;
    if (!isObj(pos) || !finiteNum(pos.x) || !finiteNum(pos.y)) {
      push(`${path}.position`, "position.x/y must be finite numbers");
    }
    if (typeof raw.anchor !== "string" || !ANCHORS.has(raw.anchor)) push(`${path}.anchor`, "unknown anchor");
    if (raw.style !== undefined) validateLabelStyle(raw.style, `${path}.style`, push);
  }

  const transfers = isObj(value.transfers) ? value.transfers : {};
  for (const [id, raw] of Object.entries(transfers)) {
    const path = `$.transfers.${id}`;
    if (!isObj(raw)) { push(path, "must be an object"); continue; }
    if (raw.id !== id) push(`${path}.id`, "must match the transfer dictionary key");
    if (typeof raw.from !== "string" || !Object.hasOwn(stations, raw.from)) {
      push(`${path}.from`, `unknown station ${String(raw.from)}`);
    }
    if (typeof raw.to !== "string" || !Object.hasOwn(stations, raw.to)) {
      push(`${path}.to`, `unknown station ${String(raw.to)}`);
    }
    if (typeof raw.from === "string" && raw.from === raw.to) push(path, "transfer endpoints must differ");
    if (raw.label !== undefined) validateStringMap(raw.label, `${path}.label`, push);
  }

  return issues;
}

export function migrateMap(value: unknown): { map: MetroMap; from: number } {
  if (typeof value !== "object" || value === null) {
    throw new Error("Invalid map file: root must be an object");
  }
  const v = value as Record<string, unknown>;
  const from = typeof v.schemaVersion === "number" ? v.schemaVersion : 0;
  // v0 → v1: fill defaults added in v1 (labels, style fields).
  // Currently v1 is the first published version, so only fill missing fields.
  const map = value as MetroMap;
  const issues = validateMap(map);
  if (issues.length > 0 && from >= CURRENT_SCHEMA_VERSION) {
    throw new Error(`Invalid map: ${issues[0]!.path} — ${issues[0]!.message}`);
  }
  return { map, from };
}

/** Safe JSON parse → MetroMap. Accepts Nodal JSON and AARC files. */
export function parseMapFile(text: string): MetroMap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Unable to load map file. It is not valid JSON. Choose a .json file exported from Nodal or AARC and try again.");
  }
  // AARC: convert through the importer, then hold the result to the same
  // validation as a native file so a bad import fails with a clear message.
  if (typeof parsed === "object" && parsed !== null && "lines" in parsed && !("schemaVersion" in parsed)) {
    if (isAarc(parsed)) {
      const map = aarcToMetroMap(parsed);
      const issues = validateMap(map);
      if (issues.length > 0) {
        throw new Error(
          `Unable to load AARC file. ${issues[0]!.path}: ${issues[0]!.message}. Fix the file or start from the example map.`,
        );
      }
      return map;
    }
  }
  const { map } = migrateMap(parsed);
  const issues = validateMap(map);
  if (issues.length > 0) {
    throw new Error(
      `Unable to load map file. ${issues[0]!.path}: ${issues[0]!.message}. Fix the file or start from the example map.`,
    );
  }
  return map;
}
