/**
 * Multi-station selection helpers. Pure and deterministic so canvas drags,
 * the Align panel, and tests all use the same geometry.
 */
import type { StationMove } from "./commands.js";
import type { MetroMap, Segment, Station, Vec2 } from "./types.js";

export type StationAlignEdge = "left" | "center" | "right" | "top" | "middle" | "bottom";
export type StationDistributeAxis = "x" | "y";

export interface GuideSnapResult {
  /** Offset to add to every moving position. */
  dx: number;
  dy: number;
  /** Map coordinate of the vertical guide, or null when no station shares an x. */
  x: number | null;
  /** Map coordinate of the horizontal guide, or null when no station shares a y. */
  y: number | null;
}

/**
 * Smart alignment guides for dragging stations. Finds the closest shared x and
 * y against stationary stations within `threshold` map units and returns the
 * offset to snap the whole moving group onto those lines.
 */
export function snapPositionsToGuides(
  moving: Record<string, Vec2>,
  others: Vec2[],
  threshold: number,
): GuideSnapResult {
  const movingPoints = Object.values(moving);
  if (movingPoints.length === 0 || others.length === 0 || threshold < 0) {
    return { dx: 0, dy: 0, x: null, y: null };
  }
  let bestX: { diff: number; at: number } | null = null;
  let bestY: { diff: number; at: number } | null = null;
  for (const point of movingPoints) {
    for (const other of others) {
      const diffX = other.x - point.x;
      if (
        Math.abs(diffX) <= threshold &&
        (!bestX || Math.abs(diffX) < Math.abs(bestX.diff))
      ) {
        bestX = { diff: diffX, at: other.x };
      }
      const diffY = other.y - point.y;
      if (
        Math.abs(diffY) <= threshold &&
        (!bestY || Math.abs(diffY) < Math.abs(bestY.diff))
      ) {
        bestY = { diff: diffY, at: other.y };
      }
    }
  }
  return {
    dx: bestX?.diff ?? 0,
    dy: bestY?.diff ?? 0,
    x: bestX ? bestX.at : null,
    y: bestY ? bestY.at : null,
  };
}

function selectedStations(stations: Record<string, Station>, ids: string[]): Station[] {
  const seen = new Set<string>();
  const out: Station[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const station = stations[id];
    if (station) out.push(station);
  }
  return out;
}

/** Moves needed to align two or more selected stations to their shared bounds. */
export function alignStationMoves(
  stations: Record<string, Station>,
  ids: string[],
  edge: StationAlignEdge,
): StationMove[] {
  const list = selectedStations(stations, ids);
  if (list.length < 2) return [];
  const xs = list.map((s) => s.position.x);
  const ys = list.map((s) => s.position.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const targetX =
    edge === "left" ? minX : edge === "right" ? maxX : edge === "center" ? (minX + maxX) / 2 : null;
  const targetY =
    edge === "top" ? minY : edge === "bottom" ? maxY : edge === "middle" ? (minY + maxY) / 2 : null;
  if (targetX === null && targetY === null) return [];
  const moves: StationMove[] = [];
  for (const station of list) {
    const to: Vec2 = {
      x: targetX ?? station.position.x,
      y: targetY ?? station.position.y,
    };
    if (to.x === station.position.x && to.y === station.position.y) continue;
    moves.push({ id: station.id, from: { ...station.position }, to });
  }
  return moves;
}

/**
 * Even spacing for three or more selected stations. The outer two stations stay
 * where they are and the others are placed at equal steps between them.
 */
export function distributeStationMoves(
  stations: Record<string, Station>,
  ids: string[],
  axis: StationDistributeAxis,
): StationMove[] {
  const list = selectedStations(stations, ids);
  if (list.length < 3) return [];
  const sorted = [...list].sort(
    (a, b) => a.position[axis] - b.position[axis] || a.id.localeCompare(b.id),
  );
  const first = sorted[0]!.position[axis];
  const last = sorted[sorted.length - 1]!.position[axis];
  const step = (last - first) / (sorted.length - 1);
  const moves: StationMove[] = [];
  sorted.forEach((station, index) => {
    if (index === 0 || index === sorted.length - 1) return;
    const value = first + step * index;
    const to: Vec2 =
      axis === "x"
        ? { x: value, y: station.position.y }
        : { x: station.position.x, y: value };
    if (to.x === station.position.x && to.y === station.position.y) return;
    moves.push({ id: station.id, from: { ...station.position }, to });
  });
  return moves;
}

/**
 * Copy the selected stations as a group. Segments that connect two selected
 * stations are copied onto the same line; connections to outside stations are
 * left behind. Labels follow their station because labels are derived fields.
 */
export function duplicateStationSelection(
  map: MetroMap,
  ids: string[],
  newId: () => string,
  offset: Vec2 = { x: 40, y: 40 },
): { map: MetroMap; newIds: string[] } {
  const stations = selectedStations(map.stations, ids);
  if (stations.length === 0) return { map, newIds: [] };
  const idMap = new Map<string, string>();
  const nextStations: MetroMap["stations"] = { ...map.stations };
  const newIds: string[] = [];
  for (const station of stations) {
    const id = newId();
    idMap.set(station.id, id);
    newIds.push(id);
    nextStations[id] = {
      ...structuredClone(station),
      id,
      name: structuredClone(station.name),
      position: {
        x: station.position.x + offset.x,
        y: station.position.y + offset.y,
      },
    };
  }
  const nextLines: MetroMap["lines"] = {};
  for (const [lineId, line] of Object.entries(map.lines)) {
    const copies: Segment[] = [];
    for (const segment of line.segments) {
      const from = idMap.get(segment.from);
      const to = idMap.get(segment.to);
      if (!from || !to) continue;
      copies.push({
        ...structuredClone(segment),
        from,
        to,
        ...(segment.waypoints
          ? {
              waypoints: segment.waypoints.map((point) => ({
                x: point.x + offset.x,
                y: point.y + offset.y,
              })),
            }
          : {}),
      });
    }
    nextLines[lineId] =
      copies.length > 0 ? { ...line, segments: [...line.segments, ...copies] } : line;
  }
  return {
    map: { ...map, stations: nextStations, lines: nextLines },
    newIds,
  };
}
