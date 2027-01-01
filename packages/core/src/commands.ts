/**
 * Command Pattern — every edit is a reversible command (PROJECT.md §3).
 * The store dispatches commands; undo/redo is the stack.
 *
 * Each command captures before/after immutable snapshots so undo is exact,
 * even for deletes and moves. Commands are plain data + apply functions,
 * which keeps them serializable and testable.
 */
import type { Anchor, MapStyle, MetroMap, Vec2 } from "./types.js";

export type CommandName =
  | "AddStation"
  | "MoveStation"
  | "DeleteStation"
  | "RenameStation"
  | "SetStationKind"
  | "AddLine"
  | "RenameLine"
  | "SetLineColor"
  | "SetLineStyle"
  | "DeleteLine"
  | "AddSegment"
  | "DeleteSegment"
  | "SetLineWidth"
  | "SetStationAnchor"
  | "SetStationLabelOffset"
  | "SetStationRotation"
  | "SetMapStyle"
  | "ReplaceMap"
  | "SetTitle"
  | "AddLabel"
  | "UpdateLabel"
  | "MoveLabel"
  | "DeleteLabel";

export interface Command {
  name: CommandName;
  /** Human label for menus/toasts, e.g. "Add station". */
  label: string;
  /** Pure function: map → next map. */
  apply(map: MetroMap): MetroMap;
  /** Pure function: map → reverted map. */
  revert(map: MetroMap): MetroMap;
  /**
   * When true, dispatching this command right after a command with the same
   * name and label merges into that entry (keeps the first revert, uses the
   * latest apply). Slider/color drags fire continuously and should be one
   * undo step, not dozens.
   */
  coalesce?: boolean;
  /** Extra identity for coalescing; renames/widths for different targets must not merge. */
  coalesceKey?: string;
}

export class CommandStack {
  private undoStack: Command[] = [];
  private redoStack: Command[] = [];
  private map: MetroMap;

  constructor(initial: MetroMap) {
    this.map = initial;
  }

  get current(): MetroMap {
    return this.map;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Apply and record. Clears redo. */
  dispatch(cmd: Command): MetroMap {
    this.map = cmd.apply(this.map);
    const top = this.undoStack[this.undoStack.length - 1];
    if (
      cmd.coalesce &&
      top &&
      top.name === cmd.name &&
      top.label === cmd.label &&
      cmd.coalesceKey === top.coalesceKey
    ) {
      this.undoStack[this.undoStack.length - 1] = { ...cmd, revert: top.revert };
    } else {
      this.undoStack.push(cmd);
    }
    this.redoStack = [];
    return this.map;
  }

  undo(): MetroMap {
    const cmd = this.undoStack.pop();
    if (!cmd) return this.map;
    this.map = cmd.revert(this.map);
    this.redoStack.push(cmd);
    return this.map;
  }

  redo(): MetroMap {
    const cmd = this.redoStack.pop();
    if (!cmd) return this.map;
    this.map = cmd.apply(this.map);
    this.undoStack.push(cmd);
    return this.map;
  }

  reset(map: MetroMap): void {
    this.map = map;
    this.undoStack = [];
    this.redoStack = [];
  }

  /** Adopt external edits without changing undo/redo history. */
  sync(map: MetroMap): void {
    this.map = map;
  }

  /** Labels for history UI (most recent first). */
  history(): string[] {
    return [...this.undoStack].reverse().map((c) => c.label);
  }
}

/* ------- Command factories (immutable, structured-clone based) ------- */

function clone<T>(value: T): T {
  return structuredClone(value);
}

export function addStationCommand(
  id: string,
  station: MetroMap["stations"][string],
): Command {
  const snapshot = clone(station);
  return {
    name: "AddStation",
    label: "Add station",
    apply: (map) => ({ ...map, stations: { ...map.stations, [id]: clone(snapshot) } }),
    revert: (map) => {
      const stations = { ...map.stations };
      delete stations[id];
      return { ...map, stations };
    },
  };
}

export function moveStationCommand(
  id: string,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Command {
  return {
    name: "MoveStation",
    label: "Move station",
    // Deliberately no coalescing: each canvas drag is dispatched once and is
    // its own undo step. Coordinate fields commit on blur, not per keystroke.
    apply: (map) => {
      const s = map.stations[id];
      if (!s) return map;
      return { ...map, stations: { ...map.stations, [id]: { ...s, position: { ...to } } } };
    },
    revert: (map) => {
      const s = map.stations[id];
      if (!s) return map;
      return { ...map, stations: { ...map.stations, [id]: { ...s, position: { ...from } } } };
    },
  };
}

export interface StationMove {
  id: string;
  from: Vec2;
  to: Vec2;
}

/** Move several stations in one undo step (group drag, nudge, align, distribute). */
export function moveStationsCommand(moves: StationMove[], label = "Move stations"): Command {
  const snap = moves.map((move) => ({
    id: move.id,
    from: { ...move.from },
    to: { ...move.to },
  }));
  const patch = (key: "from" | "to") => (map: MetroMap): MetroMap => {
    let stations = map.stations;
    let changed = false;
    for (const move of snap) {
      const station = stations[move.id];
      if (!station) continue;
      const position = move[key];
      if (station.position.x === position.x && station.position.y === position.y) continue;
      if (!changed) {
        stations = { ...stations };
        changed = true;
      }
      stations[move.id] = { ...station, position: { ...position } };
    }
    return changed ? { ...map, stations } : map;
  };
  return { name: "MoveStation", label, apply: patch("to"), revert: patch("from") };
}

export function deleteStationCommand(
  id: string,
  station: MetroMap["stations"][string],
): Command {
  const snapshot = clone(station);
  return {
    name: "DeleteStation",
    label: "Delete station",
    apply: (map) => {
      const stations = { ...map.stations };
      delete stations[id];
      return { ...map, stations };
    },
    revert: (map) => ({ ...map, stations: { ...map.stations, [id]: clone(snapshot) } }),
  };
}

export function renameStationCommand(
  id: string,
  from: Record<string, string>,
  to: Record<string, string>,
  lang?: string,
): Command {
  return {
    name: "RenameStation",
    label: "Rename station",
    // Text fields fire per keystroke; keep one undo step per editing run.
    // Keyed by language so editing the EN then the zh-TW name stays two steps.
    coalesce: true,
    coalesceKey: `station:${id}:${lang ?? ""}`,
    apply: (map) => {
      const s = map.stations[id];
      if (!s) return map;
      return { ...map, stations: { ...map.stations, [id]: { ...s, name: clone(to) } } };
    },
    revert: (map) => {
      const s = map.stations[id];
      if (!s) return map;
      return { ...map, stations: { ...map.stations, [id]: { ...s, name: clone(from) } } };
    },
  };
}

export function addLineCommand(id: string, line: MetroMap["lines"][string]): Command {
  const snapshot = clone(line);
  return {
    name: "AddLine",
    label: "Add line",
    apply: (map) => ({ ...map, lines: { ...map.lines, [id]: clone(snapshot) } }),
    revert: (map) => {
      const lines = { ...map.lines };
      delete lines[id];
      return { ...map, lines };
    },
  };
}

export function addSegmentCommand(lineId: string, from: string, to: string): Command {
  return {
    name: "AddSegment",
    label: "Connect stations",
    apply: (map) => {
      const line = map.lines[lineId];
      if (!line) return map;
      const dup = line.segments.some(
        (s) => (s.from === from && s.to === to) || (s.from === to && s.to === from),
      );
      if (dup) return map;
      return {
        ...map,
        lines: {
          ...map.lines,
          [lineId]: { ...line, segments: [...line.segments, { from, to }] },
        },
      };
    },
    revert: (map) => {
      const line = map.lines[lineId];
      if (!line) return map;
      return {
        ...map,
        lines: {
          ...map.lines,
          [lineId]: {
            ...line,
            segments: line.segments.filter(
              (s) => !((s.from === from && s.to === to) || (s.from === to && s.to === from)),
            ),
          },
        },
      };
    },
  };
}

export function setLineColorCommand(lineId: string, from: string, to: string): Command {
  return {
    name: "SetLineColor",
    label: "Change line color",
    // Color pickers fire continuously while dragging.
    coalesce: true,
    coalesceKey: `line:${lineId}`,
    apply: (map) => {
      const line = map.lines[lineId];
      if (!line) return map;
      return { ...map, lines: { ...map.lines, [lineId]: { ...line, color: to } } };
    },
    revert: (map) => {
      const line = map.lines[lineId];
      if (!line) return map;
      return { ...map, lines: { ...map.lines, [lineId]: { ...line, color: from } } };
    },
  };
}

export function renameLineCommand(
  lineId: string,
  from: Record<string, string>,
  to: Record<string, string>,
  lang?: string,
): Command {
  const f = clone(from);
  const t = clone(to);
  return {
    name: "RenameLine",
    label: "Rename line",
    coalesce: true,
    // Keyed by language so editing EN then zh-TW stays two undo steps.
    coalesceKey: `line:${lineId}:${lang ?? ""}`,
    apply: (map) => {
      const line = map.lines[lineId];
      if (!line) return map;
      return { ...map, lines: { ...map.lines, [lineId]: { ...line, name: clone(t) } } };
    },
    revert: (map) => {
      const line = map.lines[lineId];
      if (!line) return map;
      return { ...map, lines: { ...map.lines, [lineId]: { ...line, name: clone(f) } } };
    },
  };
}

export function setLineStyleCommand(lineId: string, from: import("./types.js").LineStyle, to: import("./types.js").LineStyle): Command {
  return {
    name: "SetLineStyle",
    label: "Change line style",
    apply: (map) => {
      const line = map.lines[lineId];
      if (!line) return map;
      return { ...map, lines: { ...map.lines, [lineId]: { ...line, style: to } } };
    },
    revert: (map) => {
      const line = map.lines[lineId];
      if (!line) return map;
      return { ...map, lines: { ...map.lines, [lineId]: { ...line, style: from } } };
    },
  };
}

export function deleteLineCommand(lineId: string, line: MetroMap["lines"][string]): Command {
  const snapshot = clone(line);
  return {
    name: "DeleteLine",
    label: "Delete line",
    apply: (map) => {
      const lines = { ...map.lines };
      delete lines[lineId];
      return { ...map, lines };
    },
    revert: (map) => ({ ...map, lines: { ...map.lines, [lineId]: clone(snapshot) } }),
  };
}

/** Patch a station's label anchor. Goes through the stack like every edit, so
 * later commands (connect, move, ...) cannot silently drop the change. */
export function setStationAnchorCommand(id: string, from: Anchor, to: Anchor): Command {
  const patch = (anchor: Anchor) => (map: MetroMap): MetroMap => {
    const s = map.stations[id];
    if (!s) return map;
    return { ...map, stations: { ...map.stations, [id]: { ...s, labelAnchor: anchor } } };
  };
  return { name: "SetStationAnchor", label: "Change label position", apply: patch(to), revert: patch(from) };
}

/** Set (or clear, when `to` is undefined) a station's manual label offset. */
export function setStationLabelOffsetCommand(id: string, from: Vec2 | undefined, to: Vec2 | undefined): Command {
  const patch = (offset: Vec2 | undefined) => (map: MetroMap): MetroMap => {
    const s = map.stations[id];
    if (!s) return map;
    const next = { ...s };
    if (offset) next.labelOffset = { ...offset };
    else delete next.labelOffset;
    return { ...map, stations: { ...map.stations, [id]: next } };
  };
  return {
    name: "SetStationLabelOffset",
    label: "Nudge label",
    coalesce: true,
    coalesceKey: `station:${id}`,
    apply: patch(to),
    revert: patch(from),
  };
}

/** Set a station rotation; reverting to `undefined` removes the field again. */
export function setStationRotationCommand(id: string, from: number | undefined, to: number): Command {
  const patch = (deg: number | undefined) => (map: MetroMap): MetroMap => {
    const s = map.stations[id];
    if (!s) return map;
    const next = { ...s };
    if (deg === undefined) delete next.rotation;
    else next.rotation = deg;
    return { ...map, stations: { ...map.stations, [id]: next } };
  };
  return { name: "SetStationRotation", label: "Rotate station", coalesce: true, coalesceKey: `station:${id}`, apply: patch(to), revert: patch(from) };
}

export interface LabelPlacementSnapshot {
  anchor: Anchor;
  offset?: Vec2;
}

/** Reset a station's label anchor to N and clear its manual offset, as one undo step. */
export function resetStationLabelPlacementCommand(id: string, from: LabelPlacementSnapshot): Command {
  const applyTo = (target: LabelPlacementSnapshot) => (map: MetroMap): MetroMap => {
    const s = map.stations[id];
    if (!s) return map;
    const next = { ...s, labelAnchor: target.anchor };
    if (target.offset) next.labelOffset = { ...target.offset };
    else delete next.labelOffset;
    return { ...map, stations: { ...map.stations, [id]: next } };
  };
  return {
    name: "SetStationAnchor",
    label: "Reset label position",
    apply: applyTo({ anchor: "N" }),
    revert: applyTo(from),
  };
}

/** Set every station's label anchor at once; `from` restores each station's own anchor. */
export function setAllStationAnchorsCommand(from: Record<string, Anchor>, to: Anchor): Command {
  const snapshot = clone(from);
  const patchAll = (anchorOf: (id: string) => Anchor | undefined) => (map: MetroMap): MetroMap => {
    const stations: MetroMap["stations"] = {};
    for (const [id, s] of Object.entries(map.stations)) {
      const anchor = anchorOf(id);
      stations[id] = anchor ? { ...s, labelAnchor: anchor } : s;
    }
    return { ...map, stations };
  };
  return {
    name: "SetStationAnchor",
    label: "Change label position for all stations",
    apply: patchAll(() => to),
    revert: patchAll((id) => snapshot[id]),
  };
}

/** Patch map style fields (fonts, colors, sizes). Coalesces during slider drags. */
export function setMapStyleCommand(
  label: string,
  from: Partial<MapStyle>,
  to: Partial<MapStyle>,
): Command {
  const fromSnap = clone(from) as Partial<MapStyle>;
  const toSnap = clone(to) as Partial<MapStyle>;
  const patch = (p: Partial<MapStyle>) => (map: MetroMap): MetroMap => ({
    ...map,
    style: { ...map.style, ...clone(p) },
  });
  return { name: "SetMapStyle", label, coalesce: true, coalesceKey: label, apply: patch(toSnap), revert: patch(fromSnap) };
}

/** Change a line's stroke width. Coalesces while the width slider is dragged. */
export function setLineWidthCommand(lineId: string, from: number, to: number): Command {
  const patch = (width: number) => (map: MetroMap): MetroMap => {
    const line = map.lines[lineId];
    if (!line) return map;
    return { ...map, lines: { ...map.lines, [lineId]: { ...line, width } } };
  };
  return { name: "SetLineWidth", label: "Change line width", coalesce: true, coalesceKey: `line:${lineId}`, apply: patch(to), revert: patch(from) };
}

/** Whole-map snapshot command for bulk edits (templates, paste style, label auto-arrange). */
export function replaceMapCommand(label: string, before: MetroMap, after: MetroMap): Command {
  const beforeSnap = clone(before);
  const afterSnap = clone(after);
  return {
    name: "ReplaceMap",
    label,
    apply: () => clone(afterSnap),
    revert: () => clone(beforeSnap),
  };
}

export function setTitleCommand(from: string, to: string): Command {
  return {
    name: "SetTitle",
    label: "Rename map",
    // The title field fires per keystroke; keep one undo step per run.
    coalesce: true,
    coalesceKey: "map-title",
    apply: (map) => ({ ...map, meta: { ...map.meta, title: to } }),
    revert: (map) => ({ ...map, meta: { ...map.meta, title: from } }),
  };
}

export function addLabelCommand(label: MetroMap["labels"][string]): Command {
  const snap = clone(label);
  return {
    name: "AddLabel",
    label: "Add text label",
    apply: (map) => ({ ...map, labels: { ...map.labels, [snap.id]: clone(snap) } }),
    revert: (map) => {
      const labels = { ...map.labels };
      delete labels[snap.id];
      return { ...map, labels };
    },
  };
}

export function updateLabelCommand(
  id: string,
  before: MetroMap["labels"][string],
  after: MetroMap["labels"][string],
  label = "Edit text label",
  lang?: string,
): Command {
  const beforeSnap = clone(before);
  const afterSnap = clone(after);
  return {
    name: "UpdateLabel",
    label,
    coalesce: true,
    // Keyed by language so editing text in two languages stays two undo steps.
    coalesceKey: `label:${id}:${lang ?? ""}`,
    apply: (map) => ({ ...map, labels: { ...map.labels, [id]: clone(afterSnap) } }),
    revert: (map) => ({ ...map, labels: { ...map.labels, [id]: clone(beforeSnap) } }),
  };
}

export function moveLabelCommand(id: string, from: Vec2, to: Vec2): Command {
  const patch = (pos: Vec2) => (map: MetroMap): MetroMap => {
    const lb = map.labels[id];
    if (!lb) return map;
    return { ...map, labels: { ...map.labels, [id]: { ...lb, position: { ...pos } } } };
  };
  return {
    name: "MoveLabel",
    label: "Move text label",
    coalesce: true,
    coalesceKey: `label-move:${id}`,
    apply: patch(to),
    revert: patch(from),
  };
}

export function deleteLabelCommand(id: string, snapshot: MetroMap["labels"][string]): Command {
  const snap = clone(snapshot);
  return {
    name: "DeleteLabel",
    label: "Delete text label",
    apply: (map) => {
      const labels = { ...map.labels };
      delete labels[id];
      return { ...map, labels };
    },
    revert: (map) => ({ ...map, labels: { ...map.labels, [id]: clone(snap) } }),
  };
}
