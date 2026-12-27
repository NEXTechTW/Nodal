/**
 * Uploadable station/line templates.
 * People share small JSON files that re-style the whole map.
 */
import type { MetroMap } from "./types.js";

export interface StationTemplate {
  name: string;
  description?: string;
  /** MapStyle patch (background, gridStep, cornerRadius, fontSize, ...). */
  style?: Partial<MetroMap["style"]>;
  /** Recolour lines from this palette (cycled in order). */
  linePalette?: string[];
  /** Station mark radius multiplier. */
  stationRadius?: number;
}

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const STYLE_COLOR_KEYS = ["background", "labelColor"] as const;
const STYLE_NUMBER_KEYS = ["gridStep", "cornerRadius", "fontSize", "stationRadius", "letterSpacing", "fontWeight"] as const;

export function validateTemplate(value: unknown): string[] {
  const issues: string[] = [];
  if (typeof value !== "object" || value === null) return ["Root must be an object"];
  const v = value as Record<string, unknown>;
  if (typeof v.name !== "string" || !v.name.trim()) issues.push("name must be a non-empty string");
  if (v.linePalette !== undefined) {
    if (!Array.isArray(v.linePalette)) issues.push("linePalette must be an array");
    else if (v.linePalette.some((c) => typeof c !== "string" || !HEX_COLOR_RE.test(c))) {
      issues.push("linePalette entries must be hex colors");
    }
  }
  if (v.stationRadius !== undefined && (typeof v.stationRadius !== "number" || !Number.isFinite(v.stationRadius) || v.stationRadius <= 0)) {
    issues.push("stationRadius must be a number > 0");
  }
  if (v.style !== undefined) {
    if (typeof v.style !== "object" || v.style === null || Array.isArray(v.style)) {
      issues.push("style must be an object");
    } else {
      const style = v.style as Record<string, unknown>;
      for (const key of STYLE_COLOR_KEYS) {
        if (style[key] !== undefined && (typeof style[key] !== "string" || !HEX_COLOR_RE.test(style[key]))) {
          issues.push(`style.${key} must be a hex color`);
        }
      }
      for (const key of STYLE_NUMBER_KEYS) {
        if (style[key] !== undefined && (typeof style[key] !== "number" || !Number.isFinite(style[key]))) {
          issues.push(`style.${key} must be a finite number`);
        }
      }
      for (const key of ["fontFamily", "labelLanguage", "fontStyle", "textTransform"] as const) {
        if (style[key] !== undefined && typeof style[key] !== "string") {
          issues.push(`style.${key} must be a string`);
        }
      }
    }
  }
  return issues;
}

export function applyTemplate(map: MetroMap, tpl: StationTemplate): MetroMap {
  const lines: MetroMap["lines"] = {};
  const ids = Object.keys(map.lines);
  ids.forEach((id, idx) => {
    const line = map.lines[id]!;
    const copy = structuredClone(line);
    if (tpl.linePalette?.length) copy.color = tpl.linePalette[idx % tpl.linePalette.length]!;
    lines[id] = copy;
  });
  return {
    ...map,
    style: {
      ...map.style,
      ...(tpl.style ?? {}),
      ...(tpl.stationRadius !== undefined ? { stationRadius: tpl.stationRadius } : {}),
    },
    lines,
  };
}
