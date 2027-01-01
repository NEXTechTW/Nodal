/**
 * Auto-layout: parallel-line offsets + label auto-avoidance (PROJECT.md §5, §9).
 * Pure and deterministic so renderer + Canvas share the same result.
 * The parallel-offset boundary cases are isolated here for heavy unit tests.
 */
import { anchorOffset, anchorTextAnchor, normalOf } from "./geometry.js";
import { displayName } from "./types.js";
import { stationSymbolExtent } from "./station-symbols.js";
import type { Vec2, MetroMap, Anchor } from "./types.js";

/** Unordered station-pair key so A→B and B→A count as the same track. */
export function trackKey(a: string, b: string): string {
  return [a, b].sort().join("::");
}

/** Ordered station-id chains for one line (branching lines yield several chains). */
export function lineChains(map: MetroMap, lineId: string): string[][] {
  const line = map.lines[lineId];
  if (!line) return [];
  const remaining = line.segments.map((seg) => ({ from: seg.from, to: seg.to }));
  const chains: string[][] = [];
  // Grow each chain from both ends so segment storage order does not split a
  // contiguous line into fragments.
  while (remaining.length > 0) {
    const seed = remaining.shift()!;
    const chain = [seed.from, seed.to];
    let changed = true;
    while (changed && remaining.length > 0) {
      changed = false;
      const end = chain[chain.length - 1]!;
      let idx = remaining.findIndex((s) => s.from === end);
      if (idx >= 0) {
        chain.push(remaining[idx]!.to);
        remaining.splice(idx, 1);
        changed = true;
        continue;
      }
      idx = remaining.findIndex((s) => s.to === end);
      if (idx >= 0) {
        chain.push(remaining[idx]!.from);
        remaining.splice(idx, 1);
        changed = true;
        continue;
      }
      const start = chain[0]!;
      idx = remaining.findIndex((s) => s.to === start);
      if (idx >= 0) {
        chain.unshift(remaining[idx]!.from);
        remaining.splice(idx, 1);
        changed = true;
        continue;
      }
      idx = remaining.findIndex((s) => s.from === start);
      if (idx >= 0) {
        chain.unshift(remaining[idx]!.to);
        remaining.splice(idx, 1);
        changed = true;
      }
    }
    chains.push(chain);
  }
  return chains.filter((c) => c.length > 1);
}

/**
 * Segment geometry between two stations.
 * Drawn geometry wins: the segment is straight unless it carries explicit
 * waypoints (applied in chainPoints). No elbows are inserted automatically,
 * so imported maps (e.g. AARC) keep the shapes they were authored with.
 */
export function routedPoints(a: import("./types.js").Vec2, b: import("./types.js").Vec2): import("./types.js").Vec2[] {
  return [a, b];
}

export interface ChainGeometry {
  points: Vec2[];
  /** Indices inside `points` that correspond to real stations (not waypoints). */
  stationIndices: Set<number>;
}

type AxisHint = "H" | "V" | "D" | null;

function segmentAxis(a: Vec2, b: Vec2): AxisHint {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  if (dx < 0.5 && dy < 0.5) return null;
  if (dy < 0.5) return "H";
  if (dx < 0.5) return "V";
  if (Math.abs(dx - dy) < 0.5) return "D";
  return null;
}

/**
 * Route a single segment between `a` and `b` using clean octilinear (0°/45°/90°)
 * geometry matching schematic transit maps:
 * - Already-aligned segments (H / V / 45°) stay straight.
 * - Segments connecting an orthogonal H↔V transition use a crisp 90° L-bend.
 * - Otherwise use a single clean 45° dogleg:
 *   - Tall (`|dy| > |dx|`): straight V then 45° diagonal (or 45° then V when arriving V).
 *   - Wide (`|dx| > |dy|`): 45° diagonal then straight H (keeps stations on flat runs).
 */
export function octilinearRoute(
  a: Vec2,
  b: Vec2,
  prevDir: AxisHint = null,
  nextDir: AxisHint = null,
): Vec2[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  if (adx < 0.5 || ady < 0.5 || Math.abs(adx - ady) < 0.5) {
    return [a, b];
  }

  const sx = dx > 0 ? 1 : -1;
  const sy = dy > 0 ? 1 : -1;

  // Use a crisp 90° L-bend only when truly transitioning between H and V.
  if (prevDir === "H" && nextDir === "V") {
    return [a, { x: b.x, y: a.y }, b];
  }
  if (prevDir === "V" && nextDir === "H") {
    return [a, { x: a.x, y: b.y }, b];
  }

  // Tall segment: single 45° dogleg (V -> 45°, or 45° -> V if entering a vertical run).
  if (ady > adx) {
    if (nextDir === "V" && prevDir !== "V") {
      return [a, { x: b.x, y: a.y + sy * adx }, b];
    }
    return [a, { x: a.x, y: b.y - sy * adx }, b];
  }

  // Wide segment: single 45° dogleg (45° -> H by default so station sits on horizontal run).
  if (prevDir === "H" && nextDir === "H") {
    const stub = (adx - ady) / 2;
    return [a, { x: a.x + sx * stub, y: a.y }, { x: b.x - sx * stub, y: b.y }, b];
  }
  return [a, { x: a.x + sx * ady, y: b.y }, b];
}

export interface ChainPointsOptions {
  /** Auto-route unwaypointed diagonal segments as smooth 90°/45° octilinear bends. */
  octilinear?: boolean;
}

/** Expand station chains into routed map points, tracking which indices are stations. */
export function chainPointsWithMeta(
  map: MetroMap,
  chain: string[],
  lineId?: string,
  offsets?: Map<string, Map<number, number>>,
  options?: ChainPointsOptions,
): ChainGeometry {
  const pts: Vec2[] = [];
  const stationIndices = new Set<number>();
  const line = lineId ? map.lines[lineId] : undefined;
  const useOcti = options?.octilinear === true;

  // Track the outgoing axis of the previous segment for smooth 90° transitions.
  let prevDir: AxisHint = null;

  // Assign each chain step to a distinct segment occurrence. Unordered
  // endpoint matching would reuse the first segment when a line visits the
  // same station pair twice (for example an AARC loop).
  const segmentForStep: number[] = new Array(Math.max(0, chain.length - 1)).fill(-1);
  if (line) {
    const used = new Set<number>();
    for (let i = 0; i < chain.length - 1; i++) {
      const fromId = chain[i]!;
      const toId = chain[i + 1]!;
      let idx = line.segments.findIndex(
        (s, si) => !used.has(si) && s.from === fromId && s.to === toId,
      );
      if (idx < 0) {
        idx = line.segments.findIndex(
          (s, si) => !used.has(si) && s.from === toId && s.to === fromId,
        );
      }
      if (idx >= 0) {
        segmentForStep[i] = idx;
        used.add(idx);
      }
    }
  }

  for (let i = 0; i < chain.length - 1; i++) {
    const fromId = chain[i]!;
    const toId = chain[i + 1]!;
    const a = map.stations[fromId]?.position;
    const b = map.stations[toId]?.position;
    if (!a || !b) {
      prevDir = null;
      continue;
    }

    // Explicit waypoints define the segment geometry; otherwise route straight or octilinear.
    const segIdx = segmentForStep[i] ?? -1;
    const hasWaypoints = Boolean(segIdx >= 0 && line?.segments[segIdx]?.waypoints?.length);

    // Peek at the next segment's natural axis (if it has no waypoints).
    let nextDir: AxisHint = null;
    if (useOcti && i + 2 < chain.length) {
      const nextSegIdx = segmentForStep[i + 1] ?? -1;
      const nextHasWaypoints = Boolean(nextSegIdx >= 0 && line?.segments[nextSegIdx]?.waypoints?.length);
      if (!nextHasWaypoints) {
        const nToId = chain[i + 2]!;
        const nb = map.stations[nToId]?.position;
        if (nb) nextDir = segmentAxis(b, nb);
      }
    }

    let routed: Vec2[];
    if (hasWaypoints && line) {
      const isRev = line.segments[segIdx]!.from === toId && line.segments[segIdx]!.to === fromId;
      const wps = line.segments[segIdx]!.waypoints!;
      routed = isRev ? [a, ...[...wps].reverse(), b] : [a, ...wps, b];
    } else if (useOcti) {
      routed = octilinearRoute(a, b, prevDir, nextDir);
    } else {
      routed = routedPoints(a, b);
    }

    if (routed.length >= 2) {
      prevDir = segmentAxis(routed[routed.length - 2]!, routed[routed.length - 1]!);
    }

    if (lineId && offsets && segIdx >= 0) {
      let off = offsets.get(lineId)?.get(segIdx) ?? 0;
      // Offsets are assigned per track, but offsetPolyline offsets along the
      // segment's own normal, which flips with direction. Normalize against
      // the canonical (sorted-id) track direction so two lines sharing a
      // track in opposite directions end up on opposite sides, not stacked.
      if (off && fromId > toId) off = -off;
      if (off) {
        routed = offsetPolyline(routed, off);
      }
    }

    // Join to the previous point only when it actually was emitted; after a
    // skipped (dangling) segment the next valid segment starts fresh.
    const last = pts[pts.length - 1];
    if (last && last.x === routed[0]!.x && last.y === routed[0]!.y) {
      stationIndices.add(pts.length - 1);
      pts.push(...routed.slice(1));
      stationIndices.add(pts.length - 1);
    } else {
      stationIndices.add(pts.length);
      pts.push(...routed);
      stationIndices.add(pts.length - 1);
    }
  }
  return { points: pts, stationIndices };
}

/** Expand station chains into routed map points (elbow + waypoints per segment). */
export function chainPoints(
  map: MetroMap,
  chain: string[],
  lineId?: string,
  offsets?: Map<string, Map<number, number>>,
): import("./types.js").Vec2[] {
  return chainPointsWithMeta(map, chain, lineId, offsets).points;
}

export interface ParallelOffsets {
  /** lineId → segIndex → lateral offset (map units). Missing = 0. */
  bySegment: Map<string, Map<number, number>>;
  /** How many tracks carry ≥2 lines (for UI badges). */
  sharedTracks: number;
}

/**
 * Assign each line a lateral offset where several lines share the same track.
 * Offsets are centred: for n lines on one track, positions are
 * -(n-1)/2 … +(n-1)/2 times `step`. Single-line tracks get 0 (no jitter).
 */
export function computeParallelOffsets(map: MetroMap, step = 10): ParallelOffsets {
  const byTrack = new Map<string, string[]>(); // trackKey → lineIds in first-seen order
  for (const [lineId, line] of Object.entries(map.lines)) {
    for (const seg of line.segments) {
      const key = trackKey(seg.from, seg.to);
      const list = byTrack.get(key) ?? [];
      if (!list.includes(lineId)) list.push(lineId);
      byTrack.set(key, list);
    }
  }
  const bySegment = new Map<string, Map<number, number>>();
  let sharedTracks = 0;
  for (const [key, lineIds] of byTrack) {
    if (lineIds.length < 2) continue;
    sharedTracks++;
    const n = lineIds.length;
    lineIds.forEach((lineId, rank) => {
      const offset = (rank - (n - 1) / 2) * step;
      if (offset === 0) return;
      const line = map.lines[lineId];
      if (!line) return;
      line.segments.forEach((seg, idx) => {
        if (trackKey(seg.from, seg.to) !== key) return;
        const m = bySegment.get(lineId) ?? new Map<number, number>();
        m.set(idx, offset);
        bySegment.set(lineId, m);
      });
    });
  }
  return { bySegment, sharedTracks };
}

/**
 * Offset a polyline laterally. Uses per-subsegment normals and intersects
 * adjacent offset segments so turns (elbows) stay cleanly parallel.
 */
export function offsetPolyline(points: Vec2[], offset: number): Vec2[] {
  if (offset === 0 || points.length < 2) return [...points];
  if (points.length === 2) {
    const n = normalOf(points[0]!, points[1]!);
    return [
      { x: points[0]!.x + n.x * offset, y: points[0]!.y + n.y * offset },
      { x: points[1]!.x + n.x * offset, y: points[1]!.y + n.y * offset },
    ];
  }
  const nSegs: Vec2[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    nSegs.push(normalOf(points[i]!, points[i + 1]!));
  }
  const out: Vec2[] = [];
  out.push({ x: points[0]!.x + nSegs[0]!.x * offset, y: points[0]!.y + nSegs[0]!.y * offset });
  for (let i = 1; i < points.length - 1; i++) {
    const n0 = nSegs[i - 1]!, n1 = nSegs[i]!;
    const pPrev = points[i - 1]!, pCurr = points[i]!, pNext = points[i + 1]!;
    const d0x = pCurr.x - pPrev.x, d0y = pCurr.y - pPrev.y;
    const d1x = pNext.x - pCurr.x, d1y = pNext.y - pCurr.y;
    const cross = d0x * d1y - d0y * d1x;
    if (Math.abs(cross) < 1e-4) {
      out.push({ x: pCurr.x + n0.x * offset, y: pCurr.y + n0.y * offset });
    } else {
      const aX = pPrev.x + n0.x * offset, aY = pPrev.y + n0.y * offset;
      const bX = pCurr.x + n1.x * offset, bY = pCurr.y + n1.y * offset;
      const t = ((bX - aX) * d1y - (bY - aY) * d1x) / cross;
      const interX = aX + t * d0x, interY = aY + t * d0y;
      if (Math.hypot(interX - pCurr.x, interY - pCurr.y) > Math.abs(offset) * 2.5) {
        out.push({ x: pCurr.x + n0.x * offset, y: pCurr.y + n0.y * offset });
      } else {
        out.push({ x: interX, y: interY });
      }
    }
  }
  const nLast = nSegs[nSegs.length - 1]!;
  out.push({ x: points[points.length - 1]!.x + nLast.x * offset, y: points[points.length - 1]!.y + nLast.y * offset });
  return out;
}

/* ---------------- Label auto-avoidance ---------------- */

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function boxesOverlap(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * Rough text width. CJK and full-width characters are close to one em,
 * Latin characters average a little over half an em.
 */
export function estimateTextWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    if (/\s/.test(ch)) units += 0.3;
    else if (/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch)) units += 1;
    else units += 0.6;
  }
  return units * fontSize;
}

export interface StationLabelLine {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  textAnchor: "start" | "middle" | "end";
}

/**
 * Baseline positions for a station name. Bilingual labels stack Chinese above
 * English and stay clear of the station: above for N anchors, below for S,
 * and centred beside the mark for E/W.
 */
export function stationLabelLines(
  station: MetroMap["stations"][string],
  map: MetroMap,
  anchor: Anchor = station.labelAnchor,
  bilingual = true,
): StationLabelLine[] {
  const off = anchorOffset(anchor, stationSymbolExtent(map, station) + 8);
  const x = station.position.x + off.x + (station.labelOffset?.x ?? 0);
  const y = station.position.y + off.y + (station.labelOffset?.y ?? 0);
  const fs = map.style.fontSize;
  const textAnchor = anchorTextAnchor(anchor);
  const zh = ["zh-TW", "zh-Hant", "zh-HK", "zh-MO", "zh", "zh-Hans", "zh-CN", "zh-SG"]
    .map((key) => station.name[key])
    .find((value) => typeof value === "string" && value.trim().length > 0);
  const en = station.name["en"];

  if (bilingual && zh && en) {
    const gap = fs * 1.05;
    const enSize = Math.max(8, Math.round(fs * 0.78));
    if (anchor.startsWith("N")) {
      return [
        { text: zh, x, y: y - gap, fontSize: fs, textAnchor },
        { text: en, x, y, fontSize: enSize, textAnchor },
      ];
    }
    if (anchor.startsWith("S")) {
      return [
        { text: zh, x, y, fontSize: fs, textAnchor },
        { text: en, x, y: y + gap, fontSize: enSize, textAnchor },
      ];
    }
    return [
      { text: zh, x, y: y - gap / 2, fontSize: fs, textAnchor },
      { text: en, x, y: y + gap / 2, fontSize: enSize, textAnchor },
    ];
  }

  const raw = displayName(station.name, "", map.style.labelLanguage);
  // No name means no label; don't invent a phantom "Station" caption.
  if (!raw.trim()) return [];
  return [{ text: raw, x, y, fontSize: fs, textAnchor }];
}

function textLineBox(line: StationLabelLine): Box {
  const w = Math.max(24, estimateTextWidth(line.text, line.fontSize));
  const x0 =
    line.textAnchor === "start" ? line.x : line.textAnchor === "end" ? line.x - w : line.x - w / 2;
  return {
    x0,
    x1: x0 + w,
    y0: line.y - line.fontSize * 0.9,
    y1: line.y + line.fontSize * 0.3,
  };
}

/** Union of the boxes for every line of a station label. */
export function labelBox(
  station: MetroMap["stations"][string],
  map: MetroMap,
  anchor: Anchor = station.labelAnchor,
  bilingual = true,
): Box {
  const boxes = stationLabelLines(station, map, anchor, bilingual).map(textLineBox);
  if (boxes.length === 0) {
    const p = station.position;
    return { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
  }
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

const PREFERRED: Anchor[] = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

/**
 * Greedy first-fit label placement: walk stations in id order, keep the
 * current anchor if free, otherwise try the next preferred anchor.
 * Manual placements are preserved when they already avoid overlap.
 * Returns a new map (immutable, undoable as one command).
 */
export function avoidLabelOverlaps(map: MetroMap, bilingual = true): MetroMap {
  const placed: Box[] = [];
  const stations: MetroMap["stations"] = {};
  // Deterministic order: by id so results don't depend on object insertion order.
  const ids = Object.keys(map.stations).sort();
  for (const id of ids) {
    const station = map.stations[id]!;
    const order: Anchor[] = [station.labelAnchor, ...PREFERRED.filter((a) => a !== station.labelAnchor)];
    let chosen: Anchor = station.labelAnchor;
    let chosenBox = labelBox(station, map, station.labelAnchor, bilingual);
    for (const anchor of order) {
      const box = labelBox(station, map, anchor, bilingual);
      if (!placed.some((p) => boxesOverlap(box, p))) {
        chosen = anchor;
        chosenBox = box;
        break;
      }
    }
    placed.push(chosenBox);
    stations[id] = { ...station, labelAnchor: chosen };
  }
  return { ...map, stations };
}

/* ---------------- Line-name placement ---------------- */

export interface LineLabelPlacement {
  x: number;
  y: number;
  textAnchor: "start" | "middle" | "end";
}

/**
 * Place each line name beside its route. Candidates sit along every segment,
 * offset to either side; the first one that clears station labels and other
 * line names wins. Deterministic so editor and export match.
 */
export function placeLineLabels(map: MetroMap, bilingual = true): Record<string, LineLabelPlacement> {
  const placed: Box[] = Object.values(map.stations).map((s) =>
    labelBox(s, map, s.labelAnchor, bilingual),
  );
  const fs = map.style.fontSize;
  const out: Record<string, LineLabelPlacement> = {};

  for (const line of Object.values(map.lines)) {
    const text = displayName(line.name, "Line", map.style.labelLanguage);
    if (!text.trim()) continue;
    const gap = (line.width ?? 10) / 2 + fs * 1.15 + 4;
    const candidates: LineLabelPlacement[] = [];

    for (const seg of line.segments) {
      const a = map.stations[seg.from];
      const b = map.stations[seg.to];
      if (!a || !b) continue;
      const dx = b.position.x - a.position.x;
      const dy = b.position.y - a.position.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const nx = -dy / len;
      const ny = dx / len;
      for (const t of [0.5, 0.35, 0.65, 0.25, 0.75]) {
        const cx = a.position.x + dx * t;
        const cy = a.position.y + dy * t;
        for (const side of [1, -1]) {
          for (const extra of [0, gap * 0.8]) {
            const d = side * (gap + extra);
            candidates.push({ x: cx + nx * d, y: cy + ny * d, textAnchor: "middle" });
          }
        }
      }
    }

    let best: LineLabelPlacement | null = null;
    let bestScore = Infinity;
    for (const cand of candidates) {
      const w = Math.max(24, estimateTextWidth(text, fs));
      const box: Box = {
        x0: cand.x - w / 2,
        y0: cand.y - fs * 0.9,
        x1: cand.x + w / 2,
        y1: cand.y + fs * 0.3,
      };
      const score = placed.reduce((sum, other) => sum + overlapArea(box, other), 0);
      if (score < bestScore) {
        best = cand;
        bestScore = score;
        if (score === 0) break;
      }
    }

    if (!best) {
      const seg = line.segments[0];
      const a = seg ? map.stations[seg.from] : undefined;
      const b = seg ? map.stations[seg.to] : undefined;
      if (!a || !b) continue;
      best = { x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2, textAnchor: "middle" };
    }

    out[line.id] = best;
    const w = Math.max(24, estimateTextWidth(text, fs));
    placed.push({
      x0: best.x - w / 2,
      y0: best.y - fs * 0.9,
      x1: best.x + w / 2,
      y1: best.y + fs * 0.3,
    });
  }

  return out;
}
