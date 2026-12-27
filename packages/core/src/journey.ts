/**
 * Journey planner for checking that a map reads as a usable network.
 * Pure and deterministic so the canvas and tests share one result.
 */
import type { MetroMap } from "./types.js";

export interface RideLeg {
  kind: "ride";
  lineId: string;
  /** Stations in travel order, including the boarding and alighting stops. */
  stations: string[];
}

export interface WalkLeg {
  kind: "walk";
  from: string;
  to: string;
  transferId?: string;
}

export type JourneyLeg = RideLeg | WalkLeg;

export interface JourneyResult {
  found: boolean;
  from: string;
  to: string;
  legs: JourneyLeg[];
  /** Number of station-to-station hops ridden. */
  stops: number;
  /** Number of line changes made at a shared station. */
  transfers: number;
  /** Number of walking transfer links used. */
  walks: number;
  /** Stations in travel order, useful for highlighting. */
  stations: string[];
  reason?: "missing" | "unreachable";
}

export interface JourneyOptions {
  /** Extra cost of changing lines at a shared station, in stop units. */
  transferPenalty?: number;
  /** Cost of a walking transfer link, in stop units. */
  walkPenalty?: number;
}

type EdgeRecord =
  | { kind: "ride"; lineId: string; from: string; to: string }
  | { kind: "transfer"; station: string; fromLine: string; toLine: string }
  | { kind: "walk"; from: string; to: string; transferId?: string };

interface QueueItem {
  key: string;
  cost: number;
  order: number;
}

function emptyResult(from: string, to: string, reason: "missing" | "unreachable"): JourneyResult {
  return { found: false, from, to, legs: [], stops: 0, transfers: 0, walks: 0, stations: [], reason };
}

/** Small binary heap ordered by cost, then insertion order for stable ties. */
class JourneyQueue {
  private items: QueueItem[] = [];
  private counter = 0;

  push(key: string, cost: number): void {
    const item: QueueItem = { key, cost, order: this.counter++ };
    this.items.push(item);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const p = this.items[parent]!;
      if (p.cost < item.cost || (p.cost === item.cost && p.order <= item.order)) break;
      this.items[i] = p;
      i = parent;
    }
    this.items[i] = item;
  }

  pop(): QueueItem | undefined {
    const top = this.items[0];
    const last = this.items.pop();
    if (!top || !last || this.items.length === 0) return top;
    this.items[0] = last;
    let i = 0;
    const n = this.items.length;
    while (true) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < n && this.less(left, smallest)) smallest = left;
      if (right < n && this.less(right, smallest)) smallest = right;
      if (smallest === i) break;
      const tmp = this.items[i]!;
      this.items[i] = this.items[smallest]!;
      this.items[smallest] = tmp;
      i = smallest;
    }
    return top;
  }

  get size(): number {
    return this.items.length;
  }

  private less(a: number, b: number): boolean {
    const x = this.items[a]!;
    const y = this.items[b]!;
    return x.cost < y.cost || (x.cost === y.cost && x.order < y.order);
  }
}

/**
 * Find the shortest ride between two stations. Cost is stop-based: each
 * segment costs 1, changing lines costs `transferPenalty`, and walking a
 * transfer link costs `walkPenalty`. Ties resolve by insertion order.
 */
export function findJourney(
  map: MetroMap,
  from: string,
  to: string,
  options: JourneyOptions = {},
): JourneyResult {
  const fromStation = map.stations[from];
  const toStation = map.stations[to];
  if (!fromStation || !toStation) return emptyResult(from, to, "missing");
  if (from === to) {
    return { found: true, from, to, legs: [], stops: 0, transfers: 0, walks: 0, stations: [from] };
  }

  const transferPenalty = options.transferPenalty ?? 2;
  const walkPenalty = options.walkPenalty ?? 2;

  // lineId -> (stationId -> adjacent station ids in first-seen order)
  const rideNeighbors = new Map<string, Map<string, string[]>>();
  const linesAt = new Map<string, string[]>();
  for (const line of Object.values(map.lines)) {
    for (const seg of line.segments) {
      if (!map.stations[seg.from] || !map.stations[seg.to] || seg.from === seg.to) continue;
      let perLine = rideNeighbors.get(line.id);
      if (!perLine) {
        perLine = new Map();
        rideNeighbors.set(line.id, perLine);
      }
      const add = (a: string, b: string) => {
        const list = perLine!.get(a) ?? [];
        if (!list.includes(b)) list.push(b);
        perLine!.set(a, list);
        const at = linesAt.get(a) ?? [];
        if (!at.includes(line.id)) at.push(line.id);
        linesAt.set(a, at);
      };
      add(seg.from, seg.to);
      add(seg.to, seg.from);
    }
  }

  // Walking transfer links are undirected.
  const walksAt = new Map<string, { to: string; transferId: string }[]>();
  for (const tr of Object.values(map.transfers ?? {})) {
    if (tr.from === tr.to) continue;
    if (!map.stations[tr.from] || !map.stations[tr.to]) continue;
    const fromList = walksAt.get(tr.from) ?? [];
    fromList.push({ to: tr.to, transferId: tr.id });
    walksAt.set(tr.from, fromList);
    const toList = walksAt.get(tr.to) ?? [];
    toList.push({ to: tr.from, transferId: tr.id });
    walksAt.set(tr.to, toList);
  }

  const stateKey = (station: string, line: string | null) => `${station}\u0000${line ?? ""}`;
  const parseState = (key: string): { station: string; line: string | null } => {
    const idx = key.indexOf("\u0000");
    return { station: key.slice(0, idx), line: key.slice(idx + 1) || null };
  };

  const dist = new Map<string, number>();
  const prev = new Map<string, { key: string; edge: EdgeRecord }>();
  const queue = new JourneyQueue();

  const fromLines = linesAt.get(from) ?? [];
  if (fromLines.length === 0) {
    // Start on foot so a nearby station with a line can still be reached.
    const key = stateKey(from, null);
    dist.set(key, 0);
    queue.push(key, 0);
  } else {
    for (const lineId of fromLines) {
      const key = stateKey(from, lineId);
      dist.set(key, 0);
      queue.push(key, 0);
    }
  }

  let targetKey: string | null = null;
  while (queue.size > 0) {
    const item = queue.pop()!;
    if (item.cost > (dist.get(item.key) ?? Infinity)) continue;
    const { station, line } = parseState(item.key);
    if (station === to) {
      targetKey = item.key;
      break;
    }

    const relax = (nextKey: string, cost: number, edge: EdgeRecord) => {
      const best = dist.get(nextKey);
      if (best === undefined || cost < best) {
        dist.set(nextKey, cost);
        prev.set(nextKey, { key: item.key, edge });
        queue.push(nextKey, cost);
      }
    };

    if (line) {
      // Ride to adjacent stations on the same line.
      const neighbors = rideNeighbors.get(line)?.get(station) ?? [];
      for (const nextStation of neighbors) {
        relax(stateKey(nextStation, line), item.cost + 1, {
          kind: "ride",
          lineId: line,
          from: station,
          to: nextStation,
        });
      }
      // Change to another line at this station.
      const at = linesAt.get(station) ?? [];
      for (const other of at) {
        if (other === line) continue;
        relax(stateKey(station, other), item.cost + transferPenalty, {
          kind: "transfer",
          station,
          fromLine: line,
          toLine: other,
        });
      }
    }

    // Walk a transfer link to a nearby station.
    for (const link of walksAt.get(station) ?? []) {
      const nextLines = linesAt.get(link.to) ?? [];
      if (nextLines.length === 0) {
        relax(stateKey(link.to, null), item.cost + walkPenalty, {
          kind: "walk",
          from: station,
          to: link.to,
          transferId: link.transferId,
        });
      } else {
        for (const nextLine of nextLines) {
          relax(stateKey(link.to, nextLine), item.cost + walkPenalty, {
            kind: "walk",
            from: station,
            to: link.to,
            transferId: link.transferId,
          });
        }
      }
    }
  }

  if (!targetKey) return emptyResult(from, to, "unreachable");

  const edges: EdgeRecord[] = [];
  let cursor = targetKey;
  while (prev.has(cursor)) {
    const step = prev.get(cursor)!;
    edges.push(step.edge);
    cursor = step.key;
  }
  edges.reverse();

  const legs: JourneyLeg[] = [];
  let stops = 0;
  let transfers = 0;
  let walks = 0;
  for (const edge of edges) {
    if (edge.kind === "ride") {
      stops++;
      const last = legs[legs.length - 1];
      if (
        last &&
        last.kind === "ride" &&
        last.lineId === edge.lineId &&
        last.stations[last.stations.length - 1] === edge.from
      ) {
        last.stations.push(edge.to);
      } else {
        legs.push({ kind: "ride", lineId: edge.lineId, stations: [edge.from, edge.to] });
      }
    } else if (edge.kind === "transfer") {
      transfers++;
    } else {
      walks++;
      legs.push({
        kind: "walk",
        from: edge.from,
        to: edge.to,
        ...(edge.transferId ? { transferId: edge.transferId } : {}),
      });
    }
  }

  const stations: string[] = [from];
  for (const leg of legs) {
    if (leg.kind === "ride") {
      for (const station of leg.stations.slice(1)) {
        if (stations[stations.length - 1] !== station) stations.push(station);
      }
    } else if (stations[stations.length - 1] !== leg.to) {
      stations.push(leg.to);
    }
  }

  return { found: true, from, to, legs, stops, transfers, walks, stations };
}
