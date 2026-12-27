/**
 * Map checks: small, deterministic diagnostics for a transit map.
 * Used by the Map check panel and the status bar.
 */
import { computeParallelOffsets } from "./layout.js";
import { displayName, type MetroMap } from "./types.js";

export interface BrokenSegment {
  lineId: string;
  index: number;
}

export interface NetworkComponent {
  stationIds: string[];
  lineIds: string[];
}

export interface NetworkReport {
  stationCount: number;
  lineCount: number;
  /** Segments whose endpoints both exist. */
  segmentCount: number;
  /** Total route length through waypoints, in map units. */
  routeLength: number;
  /** Stations served by two or more different lines. */
  transferStations: number;
  interchangeStations: number;
  sharedTracks: number;
  orphanStationIds: string[];
  unnamedStationIds: string[];
  emptyLineIds: string[];
  brokenSegments: BrokenSegment[];
  overlappingStationGroups: string[][];
  /** Connected groups of stations (line segments and transfer links join them). */
  components: NetworkComponent[];
  /** Components that contain at least one usable line segment. */
  splitParts: number;
  issueCount: number;
}

class Dsu {
  private parent = new Map<string, string>();

  find(id: string): string {
    const p = this.parent.get(id);
    if (p === undefined) {
      this.parent.set(id, id);
      return id;
    }
    if (p === id) return id;
    let root = p;
    while (true) {
      const next = this.parent.get(root);
      if (!next || next === root) break;
      root = next;
    }
    // Path compression.
    let cursor = id;
    while (cursor !== root) {
      const next = this.parent.get(cursor) ?? root;
      this.parent.set(cursor, root);
      cursor = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

function segmentLength(map: MetroMap, from: string, to: string, waypoints: { x: number; y: number }[] = []): number {
  const a = map.stations[from];
  const b = map.stations[to];
  if (!a || !b) return 0;
  let length = 0;
  let prev = a.position;
  for (const wp of waypoints) {
    length += Math.hypot(wp.x - prev.x, wp.y - prev.y);
    prev = wp;
  }
  length += Math.hypot(b.position.x - prev.x, b.position.y - prev.y);
  return length;
}

/** Stations closer than this distance are treated as sharing a position. */
const OVERLAP_DISTANCE = 0.5;

function findOverlappingStations(map: MetroMap): string[][] {
  const ids = Object.keys(map.stations).sort();
  const cell = 1;
  const buckets = new Map<string, string[]>();
  const local = new Dsu();
  const near = (a: string, b: string): boolean => {
    const p = map.stations[a];
    const q = map.stations[b];
    if (!p || !q) return false;
    return Math.hypot(p.position.x - q.position.x, p.position.y - q.position.y) < OVERLAP_DISTANCE;
  };
  for (const id of ids) {
    const s = map.stations[id]!;
    const cx = Math.floor(s.position.x / cell);
    const cy = Math.floor(s.position.y / cell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const other of buckets.get(`${cx + dx}:${cy + dy}`) ?? []) {
          if (near(id, other)) local.union(other, id);
        }
      }
    }
    const key = `${cx}:${cy}`;
    const list = buckets.get(key) ?? [];
    list.push(id);
    buckets.set(key, list);
  }
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const root = local.find(id);
    // Only stations that actually matched someone were unioned; find() alone
    // creates a root for every station, so filter groups of size >= 2 below.
    const list = groups.get(root) ?? [];
    list.push(id);
    groups.set(root, list);
  }
  return [...groups.values()]
    .filter((group) => group.length >= 2)
    .map((group) => group.sort())
    .sort((a, b) => a[0]!.localeCompare(b[0]!));
}

export function analyzeNetwork(map: MetroMap): NetworkReport {
  const lineIds = Object.keys(map.lines);
  const stationIds = Object.keys(map.stations).sort();
  const dsu = new Dsu();
  for (const id of stationIds) dsu.find(id);

  const stationLines = new Map<string, Set<string>>();
  const touched = new Set<string>();
  const brokenSegments: BrokenSegment[] = [];
  const emptyLineIds: string[] = [];
  let segmentCount = 0;
  let routeLength = 0;

  for (const line of Object.values(map.lines)) {
    if (line.segments.length === 0) {
      emptyLineIds.push(line.id);
      continue;
    }
    line.segments.forEach((seg, index) => {
      const a = map.stations[seg.from];
      const b = map.stations[seg.to];
      if (!a || !b) {
        brokenSegments.push({ lineId: line.id, index });
        return;
      }
      segmentCount++;
      routeLength += segmentLength(map, seg.from, seg.to, seg.waypoints);
      touched.add(seg.from);
      touched.add(seg.to);
      dsu.union(seg.from, seg.to);
      for (const id of [seg.from, seg.to]) {
        const set = stationLines.get(id) ?? new Set<string>();
        set.add(line.id);
        stationLines.set(id, set);
      }
    });
  }

  for (const tr of Object.values(map.transfers ?? {})) {
    if (map.stations[tr.from] && map.stations[tr.to] && tr.from !== tr.to) {
      dsu.union(tr.from, tr.to);
    }
  }

  const orphanStationIds = stationIds.filter((id) => !touched.has(id));
  const unnamedStationIds = stationIds.filter(
    (id) => displayName(map.stations[id]!.name, "").trim() === "",
  );

  let transferStations = 0;
  let interchangeStations = 0;
  for (const station of Object.values(map.stations)) {
    if ((stationLines.get(station.id)?.size ?? 0) >= 2) transferStations++;
    if (station.kind === "interchange") interchangeStations++;
  }

  const grouped = new Map<string, string[]>();
  for (const id of stationIds) {
    const root = dsu.find(id);
    const list = grouped.get(root) ?? [];
    list.push(id);
    grouped.set(root, list);
  }
  const components: NetworkComponent[] = [...grouped.values()]
    .map((ids) => {
      const lineSet = new Set<string>();
      for (const id of ids) {
        for (const lineId of stationLines.get(id) ?? []) lineSet.add(lineId);
      }
      return {
        stationIds: ids,
        lineIds: lineIds.filter((id) => lineSet.has(id)),
      };
    })
    .sort((a, b) => (a.stationIds[0] ?? "").localeCompare(b.stationIds[0] ?? ""));

  const splitParts = components.filter((c) => c.lineIds.length > 0).length;
  const overlappingStationGroups = findOverlappingStations(map);
  const sharedTracks = computeParallelOffsets(map).sharedTracks;

  const issueCount =
    orphanStationIds.length +
    unnamedStationIds.length +
    emptyLineIds.length +
    brokenSegments.length +
    overlappingStationGroups.length +
    (splitParts > 1 ? 1 : 0);

  return {
    stationCount: stationIds.length,
    lineCount: lineIds.length,
    segmentCount,
    routeLength,
    transferStations,
    interchangeStations,
    sharedTracks,
    orphanStationIds,
    unnamedStationIds,
    emptyLineIds,
    brokenSegments,
    overlappingStationGroups,
    components,
    splitParts,
    issueCount,
  };
}
