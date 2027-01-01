/**
 * AARC → MetroMap import (user-supplied format).
 * AARC is a single-file transit editor format:
 *   lines:  [{ id, pts: [stationId], name, nameSub, color, ... }]
 *   points: [{ id, pos: [x, y], name, nameS, nameP: [dx, dy], ... }]
 * Nodal maps it onto MetroMap so the file can be saved as Nodal JSON afterwards.
 */
import { CURRENT_SCHEMA_VERSION, emptyMap, type Anchor, type MetroMap, type Segment, type Station } from "./types.js";
import { anchorOffset } from "./geometry.js";
import { stationSymbolExtent } from "./station-symbols.js";

export interface AarcPoint {
  id: number;
  pos: [number, number];
  name?: string;
  nameS?: string;
  nameP?: [number, number];
  dir?: number;
  sta?: number;
}

export interface AarcLine {
  id: number;
  pts: number[];
  name?: string;
  nameSub?: string;
  color?: string;
  type?: number;
  style?: number;
  width?: number;
}

export interface AarcLineStyle {
  id: number;
  layers?: { dash?: string }[];
}

export interface AarcFile {
  lines?: AarcLine[];
  points?: AarcPoint[];
  meta?: { title?: string; author?: string };
  config?: { lineWidth?: number };
  lineStyles?: AarcLineStyle[];
  pointLinks?: { pts?: number[]; type?: number }[];
  textTags?: { id?: number; forId?: number; pos?: [number, number]; text?: string; textS?: string }[];
}

export function isAarc(value: unknown): value is AarcFile {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return Array.isArray(v.lines) && Array.isArray(v.points);
}

/** dir (0–7) → label anchor. Legacy fallback when a point has no nameP. */
function aarcDirToAnchor(dir: unknown): Anchor {
  const d = typeof dir === "number" ? dir : 1;
  const map: Anchor[] = ["E", "NE", "N", "NW", "W", "SW", "S", "SE"];
  return map[d % 8] ?? "N";
}

/** Snap a nameP vector to the nearest of the 8 anchor directions. */
function anchorFromNameP(dx: number, dy: number): Anchor {
  const dirs: Anchor[] = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
  const idx = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return dirs[((idx % 8) + 8) % 8]!;
}

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function validPos(p: unknown): p is [number, number] {
  return Array.isArray(p) && finite(p[0]) && finite(p[1]);
}

export function aarcToMetroMap(aarc: AarcFile): MetroMap {
  const map = emptyMap("Imported map");
  map.schemaVersion = CURRENT_SCHEMA_VERSION;
  const metaTitle = (aarc as { meta?: { title?: string } }).meta?.title;
  if (typeof metaTitle === "string" && metaTitle.trim()) map.meta.title = metaTitle;

  // Drop malformed points instead of crashing on missing/invalid pos.
  const rawPoints = (aarc.points ?? []).filter(
    (p): p is AarcPoint =>
      typeof p === "object" && p !== null && finite(p.id) && validPos(p.pos),
  );
  const validIds = new Set(rawPoints.map((p) => p.id));

  // Merge points drawn at (almost) the same spot into one station, using
  // union-find clusters so three or more coincident points all land on one
  // host (a pairwise overwrite loses every third point).
  const parent = new Map<number, number>();
  const find = (id: number): number => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root)!;
    parent.set(id, root);
    return root;
  };
  for (const p of rawPoints) parent.set(p.id, p.id);
  for (let i = 0; i < rawPoints.length; i++) {
    for (let j = i + 1; j < rawPoints.length; j++) {
      const a = rawPoints[i]!;
      const b = rawPoints[j]!;
      if (Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1]) < 25) {
        const ra = find(a.id);
        const rb = find(b.id);
        if (ra !== rb) parent.set(rb, ra);
      }
    }
  }
  // Clusters in first-appearance order; host prefers the first named member
  // so an unnamed junction twin cannot eat the named station.
  const clusters = new Map<number, AarcPoint[]>();
  for (const p of rawPoints) {
    const root = find(p.id);
    const members = clusters.get(root) ?? [];
    members.push(p);
    clusters.set(root, members);
  }
  const idMap = new Map<number, number>(); // merged-away id → host id
  const waypoints = new Map<number, { x: number; y: number }>();
  const stationClusters: { host: AarcPoint; members: AarcPoint[] }[] = [];
  for (const members of clusters.values()) {
    const host = members.find((p) => p.name || p.nameS) ?? members[0]!;
    for (const m of members) if (m.id !== host.id) idMap.set(m.id, host.id);
    if (host.name || host.nameS) {
      stationClusters.push({ host, members });
    } else {
      // No named member: the whole cluster is a junction waypoint.
      const pos = { x: host.pos[0], y: host.pos[1] };
      for (const m of members) waypoints.set(m.id, pos);
    }
  }

  for (const { host, members } of stationClusters) {
    const id = String(host.id);
    const name: Record<string, string> = {};
    const ordered = [host, ...members.filter((m) => m !== host)];
    for (const m of ordered) {
      if (m.name && !name["zh-TW"]) name["zh-TW"] = m.name;
      if (m.nameS && !name.en) name.en = m.nameS;
    }
    const nameP = ordered.find((m) => validPos(m.nameP))?.nameP;
    const station: Station = {
      id,
      name: Object.keys(name).length ? name : { en: "" },
      position: { x: host.pos[0], y: host.pos[1] },
      kind: members.length > 1 ? "interchange" : "normal",
      labelAnchor: aarcDirToAnchor(ordered.find((m) => m.dir !== undefined)?.dir),
    };
    map.stations[id] = station;
    // nameP is the total offset from the station to its label. Derive the
    // anchor from its direction and store only the remainder as labelOffset,
    // so the label lands where AARC drew it instead of anchor-gap + nameP.
    if (nameP && Math.hypot(nameP[0], nameP[1]) >= 1) {
      const anchor = anchorFromNameP(nameP[0], nameP[1]);
      const vec = anchorOffset(anchor, stationSymbolExtent(map, station) + 8);
      station.labelAnchor = anchor;
      station.labelOffset = { x: nameP[0] - vec.x, y: nameP[1] - vec.y };
    }
  }

  // pointLinks: type 2/3 are dashed out-of-station transfers; fat/thin/cluster
  // links (0/1/4, and the upstream default creation type) connect parallel
  // station pairs, so mark both ends as interchanges instead.
  const links = aarc.pointLinks ?? [];
  const tags = (aarc.textTags ?? []).filter((t) => typeof t === "object" && t !== null);
  // Tags available for transfer labels: have text, are not bound to a line.
  const tagPool = tags.filter((t) => (t.text || t.textS) && validPos(t.pos) && t.forId === undefined);
  const resolve = (pid: number): string => String(idMap.get(pid) ?? pid);
  links.forEach((link, idx) => {
    if (!Array.isArray(link.pts) || link.pts.length < 2) return;
    const from = resolve(link.pts[0]!);
    const to = resolve(link.pts[1]!);
    if (from === to) return;
    const a = map.stations[from];
    const b = map.stations[to];
    if (!a || !b) return;
    if (link.type === undefined || link.type === 0 || link.type === 1 || link.type === 4) {
      a.kind = "interchange";
      b.kind = "interchange";
      return;
    }
    map.transfers ??= {};
    const mid = { x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2 };
    let label: Record<string, string> | undefined;
    let best = Infinity;
    let bestIdx = -1;
    tagPool.forEach((tag, ti) => {
      if (!validPos(tag.pos)) return;
      const d = Math.hypot(tag.pos[0] - mid.x, tag.pos[1] - mid.y);
      if (d < 400 && d < best) {
        best = d;
        bestIdx = ti;
      }
    });
    if (bestIdx >= 0) {
      const tag = tagPool[bestIdx]!;
      tagPool.splice(bestIdx, 1); // each tag labels at most one transfer
      label = {};
      if (tag.text) label["zh-TW"] = tag.text;
      if (tag.textS) label.en = tag.textS;
      if (!Object.keys(label).length) label = undefined;
    }
    map.transfers[`aarc-link-${idx}`] = label
      ? { id: `aarc-link-${idx}`, from, to, label }
      : { id: `aarc-link-${idx}`, from, to };
  });

  const lineStyles = new Map((aarc.lineStyles ?? []).map((s) => [s.id, s]));
  for (const l of aarc.lines ?? []) {
    if (l.type === 1) continue; // terrain (rivers/lakes), not a transit line
    const id = `aarc-${l.id}`;
    const name: Record<string, string> = {};
    if (l.name) name["zh-TW"] = l.name;
    if (l.nameSub) name.en = l.nameSub;
    const styleDef = l.style !== undefined ? lineStyles.get(l.style) : undefined;
    const dashed = styleDef?.layers?.some((layer) => typeof layer.dash === "string" && layer.dash.length > 0);
    // AARC width is a multiplier of the default line width (1 = normal).
    const width =
      typeof l.width === "number" && Number.isFinite(l.width) && l.width > 0
        ? Math.min(40, Math.max(1, Math.round(10 * l.width)))
        : undefined;
    map.lines[id] = {
      id,
      name: Object.keys(name).length ? name : { en: `Line ${l.id}` },
      color: typeof l.color === "string" && HEX_COLOR_RE.test(l.color) ? l.color : "#0067C0",
      style: dashed ? "dashed" : "solid",
      ...(width !== undefined ? { width } : {}),
      segments: [],
    };
    // Carry unnamed junction positions through as waypoints so Y-forks land
    // between stations instead of forcing a join at a station.
    const segs: Segment[] = [];
    let lastStationId: string | null = null;
    let pending: { x: number; y: number }[] = [];

    for (const pt of l.pts ?? []) {
      if (!validIds.has(pt)) {
        // Missing point: break the chain instead of bridging across the gap.
        lastStationId = null;
        pending = [];
        continue;
      }
      const sid = resolve(pt);
      if (map.stations[sid]) {
        if (lastStationId !== null && lastStationId !== sid) {
          segs.push(
            pending.length
              ? { from: lastStationId, to: sid, waypoints: [...pending] }
              : { from: lastStationId, to: sid },
          );
        }
        lastStationId = sid;
        pending = [];
      } else {
        const wp = waypoints.get(pt);
        if (wp) pending.push(wp);
      }
    }
    map.lines[id]!.segments = segs;
  }

  // Stations used by two or more lines are interchanges.
  const lineUse = new Map<string, Set<string>>();
  for (const [lineId, line] of Object.entries(map.lines)) {
    for (const seg of line.segments) {
      for (const sid of [seg.from, seg.to]) {
        const set = lineUse.get(sid) ?? new Set<string>();
        set.add(lineId);
        lineUse.set(sid, set);
      }
    }
  }
  for (const [sid, usedBy] of lineUse) {
    if (usedBy.size >= 2 && map.stations[sid]) map.stations[sid]!.kind = "interchange";
  }

  // Remaining text tags become standalone labels (or line labels for forId).
  for (const tag of [...tags]) {
    if (!(tag.text || tag.textS) || !validPos(tag.pos)) continue;
    const isConsumed = !tagPool.includes(tag);
    if (tag.forId === undefined && isConsumed) continue; // used as a transfer label
    const text: Record<string, string> = {};
    if (tag.text) text["zh-TW"] = tag.text;
    if (tag.textS) text.en = tag.textS;
    const labelId = `aarc-tag-${tag.id ?? `${tag.pos[0]}-${tag.pos[1]}`}`;
    if (map.labels[labelId]) continue;
    if (tag.forId !== undefined) {
      const targetId = `aarc-${tag.forId}`;
      if (!map.lines[targetId]) continue;
      map.labels[labelId] = {
        id: labelId,
        targetId,
        targetKind: "line",
        text,
        position: { x: tag.pos[0], y: tag.pos[1] },
        anchor: "N",
      };
    } else if (tagPool.includes(tag)) {
      map.labels[labelId] = {
        id: labelId,
        targetId: labelId,
        targetKind: "line",
        text,
        position: { x: tag.pos[0], y: tag.pos[1] },
        anchor: "N",
      };
    }
  }

  return map;
}
