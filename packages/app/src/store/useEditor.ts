/**
 * Zustand store: UI state (viewport, selection, tool) and domain state (MetroMap).
 * Undo/redo via CommandStack from @nodal/core (PROJECT.md §3).
 */
import { create } from "zustand";
import {
  CommandStack,
  addLabelCommand,
  addLineCommand,
  addSegmentCommand,
  addStationCommand,
  alignStationMoves,
  avoidLabelOverlaps as avoidLabels,
  createId,
  deleteLabelCommand,
  deleteLineCommand,
  displayName,
  distributeStationMoves,
  duplicateStationSelection,
  emptyMap,
  moveLabelCommand,
  moveStationCommand,
  moveStationsCommand,
  renameLineCommand,
  renameStationCommand,
  replaceMapCommand,
  resetStationLabelPlacementCommand,
  setAllStationAnchorsCommand,
  setLineColorCommand,
  setLineStyleCommand,
  setLineWidthCommand,
  setMapStyleCommand,
  setStationAnchorCommand,
  setStationLabelOffsetCommand,
  setStationRotationCommand,
  setTitleCommand,
  updateLabelCommand,
  type Anchor,
  type Label,
  type LabelStyle,
  type LineStyle,
  type MetroMap,
  type StationAlignEdge,
  type StationDistributeAxis,
  type StationKind,
  type StationMove,
  type StationSymbol,
  type TransferLink,
  type Vec2,
  validateStationSymbol,
} from "@nodal/core";

export type Tool = "select" | "add-station" | "connect" | "pan" | "measure" | "label";

export interface Viewport {
  x: number;
  y: number;
  k: number; // scale
}

export type Theme =
  | "light"
  | "dark"
  | "midnight"
  | "forest"
  | "crimson"
  | "solar"
  | "high-contrast"
  | "lavender"
  | "mint"
  | "sky"
  | "rose"
  | "violet"
  | "teal";

export const UI_THEMES: { id: Theme; name: string; dark: boolean; hint: string }[] = [
  { id: "light", name: "Nodal Light", dark: false, hint: "Inter" },
  { id: "dark", name: "Nodal Dark", dark: true, hint: "Inter" },
  { id: "midnight", name: "Midnight", dark: true, hint: "Space Grotesk, compact" },
  { id: "forest", name: "Forest", dark: true, hint: "Serif, wide" },
  { id: "crimson", name: "Crimson Line", dark: true, hint: "Oswald, bold" },
  { id: "violet", name: "Violet Night", dark: true, hint: "Space Grotesk, rounded" },
  { id: "teal", name: "Deep Teal", dark: true, hint: "Plus Jakarta Sans" },
  { id: "solar", name: "Solar Paper", dark: false, hint: "Serif, paper" },
  { id: "lavender", name: "Lavender", dark: false, hint: "Quicksand" },
  { id: "mint", name: "Mint", dark: false, hint: "Manrope" },
  { id: "sky", name: "Sky", dark: false, hint: "Poppins" },
  { id: "rose", name: "Rose", dark: false, hint: "Nunito" },
  { id: "high-contrast", name: "High Contrast (A11y)", dark: false, hint: "Monospace, large" },
];

export function isDarkTheme(t: Theme): boolean {
  return UI_THEMES.find((u) => u.id === t)?.dark ?? t === "dark";
}

function normalizeThemeId(v: string | null): Theme | null {
  if (!v) return null;
  if (v === "nodal-light") return "light";
  if (v === "nodal-dark") return "dark";
  return UI_THEMES.some((u) => u.id === v) ? (v as Theme) : null;
}

function initialTheme(): Theme {
  try {
    const addon = localStorage.getItem("nodal:theme-addon");
    const fromAddon = normalizeThemeId(addon);
    if (fromAddon) return fromAddon;
  } catch {
    /* ignore ??storage may be unavailable */
  }
  try {
    const saved = localStorage.getItem("nodal:theme");
    const fromSaved = normalizeThemeId(saved);
    if (fromSaved) return fromSaved;
  } catch {
    /* ignore */
  }
  try {
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) return "dark";
  } catch {
    /* ignore */
  }
  // Nodal-style workbench defaults to dark charcoal.
  return "dark";
}

function getStoredBool(key: string, def: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    if (v === "true") return true;
    if (v === "false") return false;
  } catch {
    /* ignore */
  }
  return def;
}

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const isValidHexColor = (c: string): boolean => HEX_COLOR_RE.test(c);

function withStationSymbol(station: import("@nodal/core").Station, symbolId: string | undefined) {
  const next = { ...station };
  if (symbolId) next.symbolId = symbolId;
  else delete next.symbolId;
  return next;
}

interface EditorState {
  map: MetroMap;
  stack: CommandStack;
  tool: Tool;
  selectedStationId: string | null;
  /** All selected stations; selectedStationId is the last/primary one. */
  selectedStationIds: string[];
  selectedLineId: string | null;
  selectedLabelId: string | null;
  viewport: Viewport;
  activeLineId: string | null;
  theme: Theme;
  uiLang: import("../i18n.js").UiLang;
  toast: string | null;
  error: string | null;
  lastActionLabel: string | null;
  startupOpen: boolean;

  // Nodal & RMP transit cartography features
  showGrid: boolean;
  snapToGrid: boolean;
  showRulers: boolean;
  showMiniMap: boolean;
  shortcutsOpen: boolean;
  addonManagerOpen: boolean;
  assetManagerOpen: boolean;
  linesPanelTab: "lines" | "history";
  propertiesTab: "props" | "map" | "align";
  /** Collapsible inspector sections, keyed by section key. Kept in the store so
   * sections inside a selection-conditional block do not reset on reselection. */
  openSections: Record<string, boolean>;
  cursorPos: Vec2 | null;
  hiddenLineIds: Record<string, boolean>;
  bilingualLabels: boolean;
  showLabels: boolean;
  showTransferBadges: boolean;
  showDPad: boolean;
  copiedStationAttrs: {
    kind: StationKind;
    symbolId?: string;
    labelAnchor: Anchor;
    rotation?: number;
    labelOffset?: Vec2;
  } | null;
  measureFrom: Vec2 | null;
  measureTo: Vec2 | null;
  setMeasurePoints(a: Vec2 | null, b: Vec2 | null): void;

  // Journey planner (route preview drawn over the canvas)
  journeyOpen: boolean;
  journeyFrom: string | null;
  journeyTo: string | null;
  openJourney(from?: string | null): void;
  closeJourney(): void;
  planJourneyFrom(id: string): void;
  planJourneyTo(id: string): void;
  setJourneyFrom(id: string | null): void;
  setJourneyTo(id: string | null): void;
  swapJourney(): void;
  clearJourney(): void;
  focusStation(id: string): void;
  focusStations(ids: string[], insets?: { left?: number; top?: number; right?: number; bottom?: number }): void;
  focusLine(id: string): void;
  addStandaloneLabel(pos: Vec2, text?: string): string;
  selectLabel(id: string | null): void;
  updateLabelText(id: string, text: string, lang?: string): void;
  updateLabelStyle(id: string, patch: { [K in keyof LabelStyle]?: LabelStyle[K] | undefined }): void;
  moveLabel(id: string, pos: Vec2): void;
  duplicateLabel(id: string): string | null;
  deleteLabel(id: string): void;
  deleteSelectedLabel(): void;
  applyTemplate(tpl: import("@nodal/core").StationTemplate): void;
  applyLinePalette(name: string, colors: string[]): void;

  // actions
  setStartupOpen(open: boolean): void;
  setTool(t: Tool): void;
  setViewport(v: Partial<Viewport>): void;
  setTheme(t: Theme): void;
  toggleTheme(): void;
  setUiLang(l: import("../i18n.js").UiLang): void;
  setCornerRadius(n: number): void;
  selectStation(id: string | null): void;
  toggleStationSelection(id: string): void;
  selectStations(ids: string[]): void;
  selectAllStations(): void;
  selectLine(id: string | null): void;
  addStation(pos: Vec2): string;
  duplicateStation(id: string): string | null;
  moveStation(id: string, pos: Vec2): void;
  moveStations(moves: StationMove[]): void;
  nudgeSelectedStations(dx: number, dy: number): void;
  alignSelectedStations(edge: StationAlignEdge): void;
  distributeSelectedStations(axis: StationDistributeAxis): void;
  duplicateSelectedStations(): string[];
  deleteSelectedStation(): void;
  renameStation(id: string, name: string, lang?: string): void;
  setStationKind(id: string, kind: StationKind): void;
  setStationSymbol(id: string, symbolId: string | undefined): void;
  saveStationSymbol(symbol: StationSymbol, stationId?: string): void;
  setStationAnchor(id: string, anchor: Anchor): void;
  resetStationLabelPlacement(id: string): void;
  applyAnchorToAllStations(anchor: Anchor): void;
  addLine(name: string): string;
  setActiveLine(id: string | null): void;
  setLineColor(lineId: string, color: string): void;
  renameLine(id: string, name: string, lang?: string): void;
  setLineStyle(id: string, style: LineStyle): void;
  setLineWidth(id: string, width: number): void;
  deleteLine(id: string): void;
  duplicateLine(id: string): string | null;
  toggleLineVisibility(id: string): void;
  setMapBackground(color: string): void;
  setStationPosition(id: string, pos: Vec2): void;
  setStationRotation(id: string, deg: number): void;
  setStationLabelOffset(id: string, offset: Vec2): void;
  setFontSize(n: number): void;
  setFontFamily(f: string): void;
  setLabelColor(c: string): void;
  setFontWeight(w: number): void;
  setFontStyle(s: string): void;
  setTextTransform(t: string): void;
  setLetterSpacing(n: number): void;
  setStationRadius(n: number): void;
  setGridStep(n: number): void;
  connectStations(lineId: string, from: string, to: string): void;
  renameMap(title: string): void;
  undo(): void;
  redo(): void;
  loadMap(map: MetroMap): void;
  newMap(): void;
  setError(msg: string | null): void;
  clearToast(): void;
  setToast(msg: string): void;
  setLabelLanguage(lang: string): void;
  avoidLabelOverlaps(): void;

  // Toggles & RMP features
  toggleGrid(): void;
  toggleSnap(): void;
  toggleRulers(): void;
  toggleMiniMap(): void;
  toggleBilingual(): void;
  toggleLabels(): void;
  toggleTransferBadges(): void;
  toggleDPad(): void;
  setShortcutsOpen(open: boolean): void;
  setAddonManagerOpen(open: boolean): void;
  setAssetManagerOpen(open: boolean): void;
  setLinesPanelTab(tab: "lines" | "history"): void;
  setPropertiesTab(tab: "props" | "map" | "align"): void;
  setSectionOpen(key: string, open: boolean): void;
  setCursorPos(pos: Vec2 | null): void;
  zoomIn(): void;
  zoomOut(): void;
  zoomFit(): void;
  panBy(dx: number, dy: number): void;
  copyStationAttrs(id: string): void;
  pasteStationAttrs(id: string): void;
  autoEnglishName(id: string): void;
}

const initialMap = emptyMap("Untitled map");

export const useEditor = create<EditorState>((set, get) => {
  const stack = new CommandStack(initialMap);
  // Every map edit must go through the stack. Direct `set({ map })` updates
  // diverge from `stack.current`, so the next dispatched command (connect,
  // move, rename, ...) applies on top of the stale stack map and silently
  // resets those settings. Always dispatch instead.
  const dispatch = (cmd: import("@nodal/core").Command, extra?: Partial<EditorState>) => {
    set({ map: stack.dispatch(cmd), lastActionLabel: cmd.label, ...extra });
  };
  const patchStyle = (label: string, patch: Partial<MetroMap["style"]>) => {
    const cur = get().map.style;
    const from: Record<string, unknown> = {};
    for (const k of Object.keys(patch)) from[k] = (cur as unknown as Record<string, unknown>)[k];
    dispatch(setMapStyleCommand(label, from as Partial<MetroMap["style"]>, patch));
  };
  return {
    map: initialMap,
    stack,
    tool: "select",
    selectedStationId: null,
    selectedStationIds: [],
    selectedLineId: null,
    selectedLabelId: null,
    viewport: { x: 0, y: 0, k: 1 },
    activeLineId: null,
    theme: initialTheme(),
    uiLang: (() => {
      try {
        const v = localStorage.getItem("nodal:uillang");
        if (v) return v as import("../i18n.js").UiLang;
      } catch { /* ignore */ }
      const nav = typeof navigator !== "undefined" ? navigator.language : "en";
      if (nav.startsWith("zh-TW") || nav.startsWith("zh-HK")) return "zh-Hant";
      if (nav.startsWith("zh")) return "zh-Hans";
      if (nav.startsWith("ar")) return "ar";
      if (nav.startsWith("ja")) return "ja";
      if (nav.startsWith("ko")) return "ko";
      if (nav.startsWith("ru")) return "ru";
      return "en";
    })(),
    toast: null,
    error: null,
    lastActionLabel: null,
    // The project hub opens every launch; the old hide-on-startup preference
    // has no control anymore, so a stale storage key must not suppress it.
    startupOpen: true,

    showGrid: getStoredBool("nodal:show_grid", true),
    snapToGrid: getStoredBool("nodal:snap_to_grid", true),
    showRulers: getStoredBool("nodal:show_rulers", false),
    showMiniMap: getStoredBool("nodal:show_minimap", false),
    shortcutsOpen: false,
    addonManagerOpen: false,
    assetManagerOpen: false,
    linesPanelTab: "lines",
    propertiesTab: "props",
    openSections: {},
    cursorPos: null,
    hiddenLineIds: {},
    bilingualLabels: getStoredBool("nodal:bilingual", true),
    showLabels: getStoredBool("nodal:show_labels", true),
    showTransferBadges: getStoredBool("nodal:transfer_badges", false),
    showDPad: getStoredBool("nodal:show_dpad", false),
    copiedStationAttrs: null,
    measureFrom: null,
    measureTo: null,
    setMeasurePoints: (a, b) => set({ measureFrom: a, measureTo: b }),
    journeyOpen: false,
    journeyFrom: null,
    journeyTo: null,
    openJourney: (from) => {
      if (from === undefined) {
        set({ journeyOpen: true });
        return;
      }
      const valid = from && get().map.stations[from] ? from : null;
      set({ journeyOpen: true, journeyFrom: valid });
    },
    closeJourney: () => set({ journeyOpen: false }),
    planJourneyFrom: (id) => {
      if (!get().map.stations[id]) return;
      set({ journeyOpen: true, journeyFrom: id });
    },
    planJourneyTo: (id) => {
      if (!get().map.stations[id]) return;
      set({ journeyOpen: true, journeyTo: id });
    },
    setJourneyFrom: (id) => {
      set({ journeyFrom: id && get().map.stations[id] ? id : null });
    },
    setJourneyTo: (id) => {
      set({ journeyTo: id && get().map.stations[id] ? id : null });
    },
    swapJourney: () => set((s) => ({ journeyFrom: s.journeyTo, journeyTo: s.journeyFrom })),
    clearJourney: () => set({ journeyFrom: null, journeyTo: null }),
    focusStations: (ids, insets) => {
      const { map } = get();
      const positions: Vec2[] = [];
      for (const id of ids) {
        const station = map.stations[id];
        if (station) positions.push(station.position);
      }
      if (positions.length === 0) return;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of positions) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const pad = 160;
      const w = Math.max(200, maxX - minX + pad * 2);
      const h = Math.max(200, maxY - minY + pad * 2);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const { width: vw, height: vh } = canvasViewportSize();
      const left = insets?.left ?? 0;
      const top = insets?.top ?? 0;
      const right = insets?.right ?? 0;
      const bottom = insets?.bottom ?? 0;
      const availW = Math.max(160, vw - left - right);
      const availH = Math.max(120, vh - top - bottom);
      const k = Math.min(1.6, Math.max(0.35, Math.min(availW / w, availH / h)));
      set({
        viewport: {
          k,
          x: left + availW / 2 - cx * k,
          y: top + availH / 2 - cy * k,
        },
      });
    },
    focusStation: (id) => {
      if (!get().map.stations[id]) return;
      get().selectStation(id);
      get().focusStations([id]);
    },
    focusLine: (id) => {
      const { map } = get();
      const line = map.lines[id];
      if (!line) return;
      get().selectLine(id);
      set({ activeLineId: id });
      const ids = new Set<string>();
      for (const segment of line.segments) {
        if (map.stations[segment.from]) ids.add(segment.from);
        if (map.stations[segment.to]) ids.add(segment.to);
      }
      if (ids.size > 0) get().focusStations([...ids]);
    },
    applyTemplate: (tpl) => {
      const { applyTemplate } = { applyTemplate: (m: MetroMap, t: import("@nodal/core").StationTemplate) => {
        const lines: MetroMap["lines"] = {};
        const ids = Object.keys(m.lines);
        ids.forEach((id, idx) => {
          const line = m.lines[id]!;
          const copy = structuredClone(line);
          if (t.linePalette?.length) copy.color = t.linePalette[idx % t.linePalette.length]!;
          lines[id] = copy;
        });
        return {
          ...m,
          style: {
            ...m.style,
            ...(t.style ?? {}),
            ...(t.stationRadius !== undefined ? { stationRadius: t.stationRadius } : {}),
          },
          lines,
        };
      } };
      const before = get().map;
      dispatch(replaceMapCommand(`Template: ${tpl.name}`, before, applyTemplate(before, tpl)), {
        toast: `Template applied: ${tpl.name}`,
      });
    },
    applyLinePalette: (name, colors) => {
      const valid = colors.filter(isValidHexColor);
      const before = get().map;
      if (valid.length === 0 || Object.keys(before.lines).length === 0) return;
      const lines: MetroMap["lines"] = {};
      Object.entries(before.lines).forEach(([id, line], index) => {
        const copy = structuredClone(line);
        copy.color = valid[index % valid.length]!;
        lines[id] = copy;
      });
      dispatch(replaceMapCommand(`Palette: ${name}`, before, { ...before, lines }), {
        toast: `Palette applied: ${name}`,
      });
    },
    addStandaloneLabel: (pos, text = "Text") => {
      const id = createId();
      const lang = get().map.style.labelLanguage || "en";
      const label: Label = {
        id,
        targetId: id,
        targetKind: "line",
        text: { [lang]: text, en: text },
        position: { ...pos },
        anchor: "N",
        style: {
          fontSize: Math.max(14, get().map.style.fontSize + 2),
          fontWeight: 600,
          color: get().map.style.labelColor ?? "#000000",
          textAlign: "middle",
          lineHeight: 1.2,
          opacity: 1,
          rotation: 0,
        },
      };
      const cmd = addLabelCommand(label);
      dispatch(cmd, {
        selectedLabelId: id,
        selectedStationId: null,
        selectedStationIds: [],
        selectedLineId: null,
        propertiesTab: "props",
      });
      return id;
    },
    selectLabel: (id) =>
      set({ selectedLabelId: id, selectedStationId: null, selectedStationIds: [], selectedLineId: null }),
    updateLabelText: (id, text, lang) => {
      const cur = get().map.labels[id];
      if (!cur) return;
      const key = lang ?? get().map.style.labelLanguage ?? "en";
      const next: Label = {
        ...cur,
        text: { ...cur.text, [key]: text },
      };
      dispatch(updateLabelCommand(id, cur, next, "Edit text", key));
    },
    updateLabelStyle: (id, patch) => {
      const cur = get().map.labels[id];
      if (!cur) return;
      const nextStyle: LabelStyle = { ...(cur.style ?? {}) };
      for (const k of Object.keys(patch) as (keyof LabelStyle)[]) {
        const v = patch[k];
        if (v === undefined) delete nextStyle[k];
        else (nextStyle as Record<string, unknown>)[k] = v;
      }
      const next: Label = { ...cur, style: nextStyle };
      dispatch(updateLabelCommand(id, cur, next, "Style text"));
    },
    moveLabel: (id, pos) => {
      const cur = get().map.labels[id];
      if (!cur) return;
      dispatch(moveLabelCommand(id, cur.position, pos));
    },
    duplicateLabel: (id) => {
      const cur = get().map.labels[id];
      if (!cur) return null;
      const newId = createId();
      const copy: Label = {
        ...cur,
        id: newId,
        targetId: newId,
        text: { ...cur.text },
        position: { x: cur.position.x + 24, y: cur.position.y + 24 },
        ...(cur.style ? { style: { ...cur.style } } : {}),
      };
      dispatch(addLabelCommand(copy), {
        selectedLabelId: newId,
        selectedStationId: null,
        selectedStationIds: [],
        selectedLineId: null,
        toast: "Text duplicated",
      });
      return newId;
    },
    deleteLabel: (id) => {
      const cur = get().map.labels[id];
      if (!cur) return;
      const wasSelected = get().selectedLabelId === id;
      dispatch(deleteLabelCommand(id, cur), {
        ...(wasSelected ? { selectedLabelId: null } : {}),
        toast: "Text deleted",
      });
    },
    deleteSelectedLabel: () => {
      const id = get().selectedLabelId;
      if (id) get().deleteLabel(id);
    },

    setStartupOpen: (open) => set({ startupOpen: open }),
    setTool: (t) => set({ tool: t }),
    setViewport: (v) => set((s) => ({ viewport: { ...s.viewport, ...v } })),
    setTheme: (t) => {
      try {
        localStorage.setItem("nodal:theme", t);
        localStorage.setItem("nodal:theme-addon", t);
      } catch { /* ignore */ }
      set({ theme: t });
    },
    toggleTheme: () => {
      const cur = get().theme;
      const next: Theme = isDarkTheme(cur) ? "light" : "dark";
      try {
        localStorage.setItem("nodal:theme", next);
        localStorage.setItem("nodal:theme-addon", next);
      } catch { /* ignore */ }
      set({ theme: next });
    },
    setUiLang: (l) => {
      try { localStorage.setItem("nodal:uillang", l); } catch { /* ignore */ }
      set({ uiLang: l });
    },
    // Corner radius is part of map.style (like background/grid), so the
    // canvas, exports, and saved files all use the same value.
    setCornerRadius: (n) => {
      if (!Number.isFinite(n)) return;
      patchStyle("Change corner radius", { cornerRadius: Math.min(45, Math.max(0, n)) });
    },
    selectStation: (id) =>
      set({
        selectedStationId: id,
        selectedStationIds: id ? [id] : [],
        selectedLineId: null,
        selectedLabelId: null,
      }),
    toggleStationSelection: (id) => {
      if (!get().map.stations[id]) return;
      const current = get().selectedStationIds;
      if (current.includes(id)) {
        const next = current.filter((stationId) => stationId !== id);
        set({
          selectedStationIds: next,
          selectedStationId: next[next.length - 1] ?? null,
          selectedLineId: null,
          selectedLabelId: null,
        });
        return;
      }
      set({
        selectedStationIds: [...current, id],
        selectedStationId: id,
        selectedLineId: null,
        selectedLabelId: null,
      });
    },
    selectStations: (ids) => {
      const stations = get().map.stations;
      const seen = new Set<string>();
      const valid: string[] = [];
      for (const id of ids) {
        if (seen.has(id) || !stations[id]) continue;
        seen.add(id);
        valid.push(id);
      }
      set({
        selectedStationIds: valid,
        selectedStationId: valid[valid.length - 1] ?? null,
        selectedLineId: null,
        selectedLabelId: null,
      });
    },
    selectAllStations: () => {
      get().selectStations(Object.keys(get().map.stations));
    },
    selectLine: (id) =>
      set({ selectedLineId: id, selectedStationId: null, selectedStationIds: [], selectedLabelId: null }),
    setActiveLine: (id) => set({ activeLineId: id }),
    setError: (msg) => set({ error: msg }),
    setToast: (msg) => set({ toast: msg, lastActionLabel: msg }),
    clearToast: () => set({ toast: null }),

    toggleGrid: () => {
      const next = !get().showGrid;
      try { localStorage.setItem("nodal:show_grid", String(next)); } catch { /* ignore */ }
      set({ showGrid: next });
    },
    toggleSnap: () => {
      const next = !get().snapToGrid;
      try { localStorage.setItem("nodal:snap_to_grid", String(next)); } catch { /* ignore */ }
      set({ snapToGrid: next, toast: next ? "Snap to grid: Enabled" : "Snap to grid: Disabled" });
    },
    toggleRulers: () => {
      const next = !get().showRulers;
      try { localStorage.setItem("nodal:show_rulers", String(next)); } catch { /* ignore */ }
      set({ showRulers: next });
    },
    toggleMiniMap: () => {
      const next = !get().showMiniMap;
      try { localStorage.setItem("nodal:show_minimap", String(next)); } catch { /* ignore */ }
      set({ showMiniMap: next });
    },
    setShortcutsOpen: (open) => set({ shortcutsOpen: open }),
    setAddonManagerOpen: (open) => set({ addonManagerOpen: open }),
    setAssetManagerOpen: (open) => set({ assetManagerOpen: open }),
    setLinesPanelTab: (tab) => set({ linesPanelTab: tab }),
    setPropertiesTab: (tab) => set({ propertiesTab: tab }),
    setSectionOpen: (key, open) =>
      set((s) => ({ openSections: { ...s.openSections, [key]: open } })),
    setCursorPos: (pos) => set({ cursorPos: pos }),
    toggleLineVisibility: (id) => {
      set((s) => ({
        hiddenLineIds: {
          ...s.hiddenLineIds,
          [id]: !s.hiddenLineIds[id],
        },
      }));
    },
    toggleBilingual: () => {
      const next = !get().bilingualLabels;
      try { localStorage.setItem("nodal:bilingual", String(next)); } catch { /* ignore */ }
      set({ bilingualLabels: next, toast: next ? "Bilingual labels: ON" : "Bilingual labels: OFF" });
    },
    toggleLabels: () => {
      const next = !get().showLabels;
      try { localStorage.setItem("nodal:show_labels", String(next)); } catch { /* ignore */ }
      set({ showLabels: next, toast: next ? "Labels shown" : "Labels hidden" });
    },
    toggleTransferBadges: () => {
      const next = !get().showTransferBadges;
      try { localStorage.setItem("nodal:transfer_badges", String(next)); } catch { /* ignore */ }
      set({ showTransferBadges: next, toast: next ? "Transfer line badges: ON" : "Transfer line badges: OFF" });
    },
    toggleDPad: () => {
      const next = !get().showDPad;
      try { localStorage.setItem("nodal:show_dpad", String(next)); } catch { /* ignore */ }
      set({ showDPad: next });
    },
    panBy: (dx, dy) => {
      const vp = get().viewport;
      set({ viewport: { ...vp, x: vp.x + dx, y: vp.y + dy } });
    },
    copyStationAttrs: (id) => {
      const s = get().map.stations[id];
      if (!s) return;
      const attrs = {
        kind: s.kind,
        ...(s.symbolId ? { symbolId: s.symbolId } : {}),
        labelAnchor: s.labelAnchor,
        ...(s.rotation !== undefined ? { rotation: s.rotation } : {}),
        ...(s.labelOffset ? { labelOffset: structuredClone(s.labelOffset) } : {}),
      };
      set({ copiedStationAttrs: attrs, toast: "Station style copied" });
    },
    pasteStationAttrs: (id) => {
      const { copiedStationAttrs, map } = get();
      if (!copiedStationAttrs) {
        set({ toast: "No copied station style to paste" });
        return;
      }
      const s = map.stations[id];
      if (!s) return;
      const beforeStation = structuredClone(s);
      const symbolId =
        copiedStationAttrs.symbolId && map.stationSymbols?.[copiedStationAttrs.symbolId]
          ? copiedStationAttrs.symbolId
          : undefined;
      const pasted: import("@nodal/core").Station = {
        ...withStationSymbol(s, symbolId),
        kind: copiedStationAttrs.kind,
        labelAnchor: copiedStationAttrs.labelAnchor,
      };
      // Paste replicates the source exactly: fields the source does not have
      // are cleared on the target (same as symbolId above).
      if (copiedStationAttrs.rotation !== undefined) pasted.rotation = copiedStationAttrs.rotation;
      else delete pasted.rotation;
      if (copiedStationAttrs.labelOffset) pasted.labelOffset = structuredClone(copiedStationAttrs.labelOffset);
      else delete pasted.labelOffset;
      const cmd: import("@nodal/core").Command = {
        name: "SetStationKind",
        label: "Paste station style",
        apply: (m) =>
          m.stations[id]
            ? { ...m, stations: { ...m.stations, [id]: structuredClone(pasted) } }
            : m,
        revert: (m) =>
          m.stations[id]
            ? { ...m, stations: { ...m.stations, [id]: structuredClone(beforeStation) } }
            : m,
      };
      dispatch(cmd, { toast: "Station style applied" });
    },
    autoEnglishName: (id) => {
      const s = get().map.stations[id];
      if (!s) return;
      const zh = s.name["zh-TW"] || s.name["zh"] || "";
      if (!zh) return;
      const translated = translateTransitName(zh);
      get().renameStation(id, translated, "en");
      set({ toast: `Generated English: "${translated}"` });
    },

    zoomIn: () => zoomAtCenter(1.25),
    zoomOut: () => zoomAtCenter(0.8),
    zoomFit: () => {
      const { map } = get();
      const stations = Object.values(map.stations);
      if (stations.length === 0) {
        set({ viewport: { x: 0, y: 0, k: 1 } });
        return;
      }
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const s of stations) {
        if (s.position.x < minX) minX = s.position.x;
        if (s.position.y < minY) minY = s.position.y;
        if (s.position.x > maxX) maxX = s.position.x;
        if (s.position.y > maxY) maxY = s.position.y;
      }
      const pad = 120;
      const w = Math.max(300, maxX - minX + pad * 2);
      const h = Math.max(300, maxY - minY + pad * 2);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const { width: vw, height: vh } = canvasViewportSize();
      const k = Math.min(2, Math.max(0.25, Math.min(vw / w, vh / h)));
      set({
        viewport: {
          k,
          x: (vw / 2) - cx * k,
          y: (vh / 2) - cy * k,
        },
      });
    },

    addStation: (pos) => {
      const id = createId();
      const station = {
        id,
        name: { en: "New station" },
        position: { ...pos },
        kind: "normal" as StationKind,
        labelAnchor: "N" as Anchor,
      };
      const cmd = addStationCommand(id, station);
      const map = get().stack.dispatch(cmd);
      set({
        map,
        selectedStationId: id,
        selectedStationIds: [id],
        selectedLineId: null,
        selectedLabelId: null,
        lastActionLabel: cmd.label,
      });
      return id;
    },

    duplicateStation: (id) => {
      const s = get().map.stations[id];
      if (!s) return null;
      const newId = createId();
      const clone: import("@nodal/core").Station = {
        id: newId,
        name: structuredClone(s.name),
        position: { x: s.position.x + 40, y: s.position.y + 40 },
        kind: s.kind,
        ...(s.symbolId ? { symbolId: s.symbolId } : {}),
        labelAnchor: s.labelAnchor,
        ...(s.labelOffset ? { labelOffset: structuredClone(s.labelOffset) } : {}),
        ...(s.rotation !== undefined ? { rotation: s.rotation } : {}),
      };
      const cmd = addStationCommand(newId, clone);
      const map = get().stack.dispatch(cmd);
      set({
        map,
        selectedStationId: newId,
        selectedStationIds: [newId],
        selectedLineId: null,
        selectedLabelId: null,
        lastActionLabel: "Duplicate station",
        toast: "Station duplicated",
      });
      return newId;
    },

    moveStation: (id, pos) => {
      const s = get().map.stations[id];
      if (!s) return;
      const cmd = moveStationCommand(id, s.position, pos);
      const map = get().stack.dispatch(cmd);
      set({ map, lastActionLabel: cmd.label });
    },
    moveStations: (moves) => {
      const map = get().map;
      const valid = moves
        .filter((move) => {
          const station = map.stations[move.id];
          return (
            station &&
            Number.isFinite(move.to.x) &&
            Number.isFinite(move.to.y) &&
            (station.position.x !== move.to.x || station.position.y !== move.to.y)
          );
        })
        .map((move) => ({
          id: move.id,
          from: { ...map.stations[move.id]!.position },
          to: { ...move.to },
        }));
      if (valid.length === 0) return;
      const cmd = moveStationsCommand(valid, valid.length > 1 ? "Move stations" : "Move station");
      dispatch(cmd);
    },
    nudgeSelectedStations: (dx, dy) => {
      const { map, selectedStationIds, selectedStationId } = get();
      const ids = selectedStationIds.length
        ? selectedStationIds
        : selectedStationId
          ? [selectedStationId]
          : [];
      const moves: StationMove[] = [];
      for (const id of ids) {
        const station = map.stations[id];
        if (!station) continue;
        moves.push({
          id,
          from: { ...station.position },
          to: { x: station.position.x + dx, y: station.position.y + dy },
        });
      }
      if (moves.length > 0) get().moveStations(moves);
    },
    alignSelectedStations: (edge) => {
      const { map, selectedStationIds } = get();
      const moves = alignStationMoves(map.stations, selectedStationIds, edge);
      if (moves.length === 0) return;
      dispatch(moveStationsCommand(moves, "Align stations"), { toast: "Stations aligned" });
    },
    distributeSelectedStations: (axis) => {
      const { map, selectedStationIds } = get();
      const moves = distributeStationMoves(map.stations, selectedStationIds, axis);
      if (moves.length === 0) return;
      dispatch(moveStationsCommand(moves, "Distribute stations"), { toast: "Stations spaced evenly" });
    },
    duplicateSelectedStations: () => {
      const state = get();
      const ids = state.selectedStationIds.length
        ? state.selectedStationIds
        : state.selectedStationId
          ? [state.selectedStationId]
          : [];
      if (ids.length === 0) return [];
      if (ids.length === 1) {
        const id = state.duplicateStation(ids[0]!);
        return id ? [id] : [];
      }
      const result = duplicateStationSelection(state.map, ids, createId);
      if (result.newIds.length === 0) return [];
      const primary = result.newIds[result.newIds.length - 1]!;
      dispatch(replaceMapCommand("Duplicate stations", state.map, result.map), {
        selectedStationIds: result.newIds,
        selectedStationId: primary,
        selectedLineId: null,
        selectedLabelId: null,
        lastActionLabel: "Duplicate stations",
        toast: "Stations duplicated",
      });
      return result.newIds;
    },
    deleteSelectedStation: () => {
      const state = get();
      const requested = state.selectedStationIds.length
        ? state.selectedStationIds
        : state.selectedStationId
          ? [state.selectedStationId]
          : [];
      const ids = [...new Set(requested)].filter((id) => Boolean(state.map.stations[id]));
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const map = state.map;
      // Capture touched segments with their original indices so undo
      // restores every station AND its connections in the original order.
      const removedByLine: {
        lineId: string;
        removed: { index: number; segment: MetroMap["lines"][string]["segments"][number] }[];
      }[] = [];
      for (const [lineId, line] of Object.entries(map.lines)) {
        const removed = line.segments
          .map((segment, index) => ({ segment, index }))
          .filter(({ segment }) => idSet.has(segment.from) || idSet.has(segment.to))
          .map(({ segment, index }) => ({ index, segment: structuredClone(segment) }));
        if (removed.length > 0) removedByLine.push({ lineId, removed });
      }
      const stationSnapshots: Record<string, import("@nodal/core").Station> = {};
      for (const id of ids) stationSnapshots[id] = structuredClone(map.stations[id]!);
      const removedTransfers: Record<string, TransferLink> = {};
      for (const [transferId, transfer] of Object.entries(map.transfers ?? {})) {
        if (idSet.has(transfer.from) || idSet.has(transfer.to)) {
          removedTransfers[transferId] = structuredClone(transfer);
        }
      }
      const many = ids.length > 1;
      const cmd: import("@nodal/core").Command = {
        name: "DeleteStation",
        label: many ? "Delete stations" : "Delete station",
        apply: (m: MetroMap) => {
          const stations = { ...m.stations };
          for (const id of ids) delete stations[id];
          const lines = Object.fromEntries(
            Object.entries(m.lines).map(([lid, l]) => [
              lid,
              { ...l, segments: l.segments.filter((s) => !idSet.has(s.from) && !idSet.has(s.to)) },
            ]),
          ) as MetroMap["lines"];
          if (!m.transfers) return { ...m, stations, lines };
          const transfers = Object.fromEntries(
            Object.entries(m.transfers).filter(([, tr]) => !idSet.has(tr.from) && !idSet.has(tr.to)),
          );
          return { ...m, stations, lines, transfers };
        },
        revert: (m: MetroMap) => {
          const stations = { ...m.stations };
          for (const id of ids) stations[id] = structuredClone(stationSnapshots[id]!);
          const lines: MetroMap["lines"] = { ...m.lines };
          for (const { lineId, removed } of removedByLine) {
            const line = lines[lineId];
            if (!line) continue;
            const segments = [...line.segments];
            // Reinsert at original indices (ascending) to restore exact order.
            for (const { index, segment } of [...removed].sort((a, b) => a.index - b.index)) {
              segments.splice(Math.min(index, segments.length), 0, structuredClone(segment));
            }
            lines[lineId] = { ...line, segments };
          }
          const transfers = { ...(m.transfers ?? {}), ...structuredClone(removedTransfers) };
          return {
            ...m,
            stations,
            lines,
            ...(m.transfers !== undefined || Object.keys(removedTransfers).length > 0 ? { transfers } : {}),
          };
        },
      };
      const next = state.stack.dispatch(cmd);
      const journeyFrom = state.journeyFrom && idSet.has(state.journeyFrom) ? null : state.journeyFrom;
      const journeyTo = state.journeyTo && idSet.has(state.journeyTo) ? null : state.journeyTo;
      set({
        map: next,
        selectedStationId: null,
        selectedStationIds: [],
        lastActionLabel: cmd.label,
        toast: many ? "Stations deleted" : "Station deleted",
        journeyFrom,
        journeyTo,
      });
    },
    renameStation: (id, name, lang = "en") => {
      const s = get().map.stations[id];
      if (!s || s.name[lang] === name) return;
      const from = { ...s.name };
      const to = { ...s.name, [lang]: name };
      const cmd = renameStationCommand(id, from, to, lang);
      const map = get().stack.dispatch(cmd);
      set({ map, lastActionLabel: cmd.label });
    },
    setStationKind: (id, kind) => {
      const s = get().map.stations[id];
      // Clicking the current kind is a no-op; it must not clear a custom mark.
      if (!s || s.kind === kind) return;
      const from = s.kind;
      const cmd = {
        name: "SetStationKind" as const,
        label: "Change station type",
        apply: (m: MetroMap) => ({ ...m, stations: { ...m.stations, [id]: { ...withStationSymbol(m.stations[id]!, undefined), kind } } }),
        revert: (m: MetroMap) => ({ ...m, stations: { ...m.stations, [id]: { ...withStationSymbol(m.stations[id]!, s.symbolId), kind: from } } }),
      };
      const map = get().stack.dispatch(cmd);
      set({ map, lastActionLabel: cmd.label });
    },
    setStationSymbol: (id, symbolId) => {
      const state = get();
      const station = state.map.stations[id];
      if (!station || station.symbolId === symbolId) return;
      if (symbolId && !state.map.stationSymbols?.[symbolId]) return;
      const cmd = {
        name: "SetStationKind" as const,
        label: "Apply station mark",
        apply: (m: MetroMap) => ({ ...m, stations: { ...m.stations, [id]: withStationSymbol(m.stations[id]!, symbolId) } }),
        revert: (m: MetroMap) => ({ ...m, stations: { ...m.stations, [id]: withStationSymbol(m.stations[id]!, station.symbolId) } }),
      };
      set({ map: state.stack.dispatch(cmd), lastActionLabel: cmd.label });
    },
    saveStationSymbol: (symbol, stationId) => {
      const issues = validateStationSymbol(symbol);
      if (issues.length > 0) {
        const first = issues[0]!;
        set({ error: `Invalid station mark: ${first.path}: ${first.message}` });
        return;
      }
      const state = get();
      const before = state.map;
      const saved = structuredClone(symbol);
      const cmd = {
        name: "SetStationKind" as const,
        label: "Save station mark",
        apply: (m: MetroMap) => ({
          ...m,
          stationSymbols: { ...m.stationSymbols, [saved.id]: saved },
          stations: stationId && m.stations[stationId] ? { ...m.stations, [stationId]: { ...m.stations[stationId]!, symbolId: saved.id } } : m.stations,
        }),
        revert: (m: MetroMap) => ({ ...m, stationSymbols: before.stationSymbols ?? {}, stations: stationId && before.stations[stationId] ? { ...m.stations, [stationId]: before.stations[stationId]! } : m.stations }),
      };
      set({ map: state.stack.dispatch(cmd), lastActionLabel: cmd.label });
    },
    setStationAnchor: (id, anchor) => {
      const s = get().map.stations[id];
      if (!s || s.labelAnchor === anchor) return;
      dispatch(setStationAnchorCommand(id, s.labelAnchor, anchor));
    },
    resetStationLabelPlacement: (id) => {
      const s = get().map.stations[id];
      if (!s) return;
      if (s.labelAnchor === "N" && !s.labelOffset) return;
      dispatch(
        resetStationLabelPlacementCommand(id, {
          anchor: s.labelAnchor,
          ...(s.labelOffset ? { offset: { ...s.labelOffset } } : {}),
        }),
      );
    },
    applyAnchorToAllStations: (anchor) => {
      const stations = get().map.stations;
      const from: Record<string, Anchor> = {};
      for (const [id, s] of Object.entries(stations)) from[id] = s.labelAnchor;
      if (Object.values(from).every((a) => a === anchor)) return;
      dispatch(setAllStationAnchorsCommand(from, anchor), { toast: "Label position applied to all stations" });
    },
    addLine: (name) => {
      const id = createId();
      const PALETTE = ["#0067C0", "#E00034", "#009444", "#FF8A00", "#6A1B9A", "#00A9A5", "#E55934", "#FFC800"];
      const color = PALETTE[Object.keys(get().map.lines).length % PALETTE.length]!;
      const line = { id, name: { en: name || "New line" }, color, segments: [], style: "solid" as const, width: 10 };
      const cmd = addLineCommand(id, line);
      const map = get().stack.dispatch(cmd);
      set({
        map,
        activeLineId: id,
        selectedLineId: id,
        selectedStationId: null,
        selectedStationIds: [],
        selectedLabelId: null,
        lastActionLabel: cmd.label,
      });
      return id;
    },
    setLineColor: (lineId, color) => {
      const l = get().map.lines[lineId];
      if (!l || !isValidHexColor(color) || l.color === color) return;
      const cmd = setLineColorCommand(lineId, l.color, color);
      const map = get().stack.dispatch(cmd);
      set({ map, lastActionLabel: cmd.label });
    },
    renameLine: (id, name, lang = "en") => {
      const l = get().map.lines[id];
      if (!l || l.name[lang] === name) return;
      const cmd = renameLineCommand(id, { ...l.name }, { ...l.name, [lang]: name }, lang);
      const map = get().stack.dispatch(cmd);
      set({ map, lastActionLabel: cmd.label });
    },
    setLineStyle: (id, style) => {
      const l = get().map.lines[id];
      if (!l || l.style === style) return;
      const cmd = setLineStyleCommand(id, l.style, style);
      const map = get().stack.dispatch(cmd);
      set({ map, lastActionLabel: cmd.label });
    },
    setLineWidth: (id, width) => {
      const l = get().map.lines[id];
      if (!l || !Number.isFinite(width)) return;
      const to = Math.min(40, Math.max(1, width));
      if ((l.width ?? 10) === to) return;
      dispatch(setLineWidthCommand(id, l.width ?? 10, to));
    },
    deleteLine: (id) => {
      const l = get().map.lines[id];
      if (!l) return;
      const cmd = deleteLineCommand(id, l);
      const map = get().stack.dispatch(cmd);
      const nextActive = get().activeLineId === id ? null : get().activeLineId;
      const nextSel = get().selectedLineId === id ? null : get().selectedLineId;
      const hiddenLineIds = { ...get().hiddenLineIds };
      delete hiddenLineIds[id];
      set({ map, activeLineId: nextActive, selectedLineId: nextSel, hiddenLineIds, lastActionLabel: cmd.label, toast: "Line deleted" });
    },
    duplicateLine: (id) => {
      const src = get().map.lines[id];
      if (!src) return null;
      const newId = createId();
      const copy = structuredClone(src);
      copy.id = newId;
      copy.name = { ...copy.name, en: `${copy.name.en ?? "Line"} copy` };
      const cmd = addLineCommand(newId, copy);
      const map = get().stack.dispatch(cmd);
      set({
        map,
        activeLineId: newId,
        selectedLineId: newId,
        selectedStationId: null,
        selectedStationIds: [],
        selectedLabelId: null,
        lastActionLabel: "Duplicate line",
        toast: "Line duplicated",
      });
      return newId;
    },
    setMapBackground: (color) => {
      if (!isValidHexColor(color) || get().map.style.background === color) return;
      patchStyle("Change background", { background: color });
    },
    setStationPosition: (id, pos) => {
      const s = get().map.stations[id];
      if (!s || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
      if (s.position.x === pos.x && s.position.y === pos.y) return;
      const cmd = moveStationCommand(id, s.position, pos);
      const map = get().stack.dispatch(cmd);
      set({ map, lastActionLabel: cmd.label });
    },
    setStationRotation: (id, deg) => {
      const s = get().map.stations[id];
      if (!s || !Number.isFinite(deg)) return;
      const to = ((deg % 360) + 360) % 360;
      if ((s.rotation ?? 0) === to) return;
      dispatch(setStationRotationCommand(id, s.rotation, to));
    },
    setStationLabelOffset: (id, offset) => {
      const s = get().map.stations[id];
      if (!s || !Number.isFinite(offset.x) || !Number.isFinite(offset.y)) return;
      const cur = s.labelOffset;
      if (cur && cur.x === offset.x && cur.y === offset.y) return;
      dispatch(
        setStationLabelOffsetCommand(id, cur ? { ...cur } : undefined, { ...offset }),
      );
    },
    setFontSize: (n) => {
      if (Number.isFinite(n)) patchStyle("Change label size", { fontSize: Math.min(32, Math.max(8, n)) });
    },
    setFontFamily: (f) => patchStyle("Change font", { fontFamily: f }),
    setLabelColor: (c) => {
      if (isValidHexColor(c)) patchStyle("Change text color", { labelColor: c });
    },
    setFontWeight: (w) => patchStyle("Change text weight", { fontWeight: w }),
    setFontStyle: (v) => patchStyle("Change text style", { fontStyle: v }),
    setTextTransform: (t) => patchStyle("Change text case", { textTransform: t }),
    setLetterSpacing: (n) => {
      if (Number.isFinite(n)) patchStyle("Change letter spacing", { letterSpacing: Math.min(8, Math.max(-2, n)) });
    },
    setStationRadius: (n) => {
      if (Number.isFinite(n)) patchStyle("Change station size", { stationRadius: Math.min(16, Math.max(3, n)) });
    },
    setGridStep: (n) => {
      if (Number.isFinite(n)) patchStyle("Change grid", { gridStep: Math.min(120, Math.max(10, n)) });
    },
    connectStations: (lineId, from, to) => {
      if (from === to) return;
      const current = get().map;
      if (!current.stations[from] || !current.stations[to]) return;
      const line = current.lines[lineId];
      if (!line) {
        // Dangling active line (e.g. after undoing its creation): refuse
        // instead of recording a phantom command against a missing line.
        set({ toast: "Add or select a line first.", activeLineId: null });
        return;
      }
      // Check duplicates before dispatching: a no-op AddSegment pushed onto
      // the stack would make the next Undo delete the real segment.
      const dup = line.segments.some(
        (s) => (s.from === from && s.to === to) || (s.from === to && s.to === from),
      );
      if (dup) {
        set({ toast: "These stations are already connected on this line", activeLineId: lineId });
        return;
      }
      const cmd = addSegmentCommand(lineId, from, to);
      const map = get().stack.dispatch(cmd);
      // Keep the current selection: connecting stations must not swap the
      // inspector to the line and discard the station settings being edited.
      set({ map, lastActionLabel: cmd.label, activeLineId: lineId });
    },
    renameMap: (title) => {
      if (get().map.meta.title === title) return;
      const cmd = setTitleCommand(get().map.meta.title, title);
      const map = get().stack.dispatch(cmd);
      set({ map, lastActionLabel: cmd.label });
    },
    undo: () => {
      if (!get().stack.canUndo) return;
      const map = get().stack.undo();
      const s = get();
      const selectedStationIds = s.selectedStationIds.filter((id) => Boolean(map.stations[id]));
      const primaryCandidate = s.selectedStationId && map.stations[s.selectedStationId] ? s.selectedStationId : null;
      const selectedStationId = primaryCandidate ?? selectedStationIds[selectedStationIds.length - 1] ?? null;
      set({
        map,
        lastActionLabel: "Undo",
        selectedStationIds: selectedStationId && !selectedStationIds.includes(selectedStationId)
          ? [...selectedStationIds, selectedStationId]
          : selectedStationIds,
        selectedStationId,
        selectedLineId: s.selectedLineId && map.lines[s.selectedLineId] ? s.selectedLineId : null,
        activeLineId: s.activeLineId && map.lines[s.activeLineId] ? s.activeLineId : null,
        selectedLabelId: s.selectedLabelId && map.labels[s.selectedLabelId] ? s.selectedLabelId : null,
        journeyFrom: s.journeyFrom && map.stations[s.journeyFrom] ? s.journeyFrom : null,
        journeyTo: s.journeyTo && map.stations[s.journeyTo] ? s.journeyTo : null,
      });
    },
    redo: () => {
      if (!get().stack.canRedo) return;
      const map = get().stack.redo();
      const s = get();
      const selectedStationIds = s.selectedStationIds.filter((id) => Boolean(map.stations[id]));
      const primaryCandidate = s.selectedStationId && map.stations[s.selectedStationId] ? s.selectedStationId : null;
      const selectedStationId = primaryCandidate ?? selectedStationIds[selectedStationIds.length - 1] ?? null;
      set({
        map,
        lastActionLabel: "Redo",
        selectedStationIds: selectedStationId && !selectedStationIds.includes(selectedStationId)
          ? [...selectedStationIds, selectedStationId]
          : selectedStationIds,
        selectedStationId,
        selectedLineId: s.selectedLineId && map.lines[s.selectedLineId] ? s.selectedLineId : null,
        activeLineId: s.activeLineId && map.lines[s.activeLineId] ? s.activeLineId : null,
        selectedLabelId: s.selectedLabelId && map.labels[s.selectedLabelId] ? s.selectedLabelId : null,
        journeyFrom: s.journeyFrom && map.stations[s.journeyFrom] ? s.journeyFrom : null,
        journeyTo: s.journeyTo && map.stations[s.journeyTo] ? s.journeyTo : null,
      });
    },
    loadMap: (map) => {
      get().stack.reset(map);
      set({
        map,
        selectedStationId: null,
        selectedStationIds: [],
        selectedLineId: null,
        selectedLabelId: null,
        activeLineId: null,
        hiddenLineIds: {},
        viewport: { x: 0, y: 0, k: 1 },
        journeyOpen: false,
        journeyFrom: null,
        journeyTo: null,
        error: null,
        toast: "Map loaded",
      });
    },
    newMap: () => {
      const brandNew = emptyMap("Untitled map");
      get().stack.reset(brandNew);
      set({
        map: brandNew,
        selectedStationId: null,
        selectedStationIds: [],
        selectedLineId: null,
        selectedLabelId: null,
        activeLineId: null,
        hiddenLineIds: {},
        viewport: { x: 0, y: 0, k: 1 },
        journeyOpen: false,
        journeyFrom: null,
        journeyTo: null,
        error: null,
        toast: "New map created",
      });
    },
    setLabelLanguage: (lang) => patchStyle("Change label language", { labelLanguage: lang }),
    avoidLabelOverlaps: () => {
      const before = get().map;
      dispatch(replaceMapCommand("Arrange labels", before, avoidLabels(before, get().bilingualLabels)), {
        toast: "Labels arranged",
      });
    },
  };
});

export function stationDisplayName(
  map: MetroMap,
  id: string,
  lang?: string,
  fallback = "Untitled station",
): string {
  const s = map.stations[id];
  return s ? displayName(s.name, fallback, lang) : id;
}

/** Zoom around the visible canvas centre so keyboard zoom does not pan content away. */
function zoomAtCenter(factor: number): void {
  const vp = useEditor.getState().viewport;
  const k = Math.min(5, Math.max(0.15, Math.round(vp.k * factor * 100) / 100));
  if (k === vp.k) return;
  const { width, height } = canvasViewportSize();
  const cx = width / 2;
  const cy = height / 2;
  const mapX = (cx - vp.x) / vp.k;
  const mapY = (cy - vp.y) / vp.k;
  useEditor.setState({
    viewport: { k, x: cx - mapX * k, y: cy - mapY * k },
  });
}

/** Screen size of the canvas area, used by focus helpers. */
function canvasViewportSize(): { width: number; height: number } {
  if (typeof window === "undefined") return { width: 800, height: 600 };
  try {
    const rect = document.querySelector<SVGSVGElement>(".canvas-svg")?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      return { width: rect.width, height: rect.height };
    }
  } catch {
    /* ignore */
  }
  return {
    width: Math.max(320, window.innerWidth - 560),
    height: Math.max(240, window.innerHeight - 100),
  };
}

function translateTransitName(zh: string): string {
  const dictionary: [string, string][] = [
    ["台北車站", "Taipei Main Station"],
    ["人民廣場", "People's Square"],
    ["中山公園", "Zhongshan Park"],
    ["中央公園", "Central Park"],
    ["國際機場", "International Airport"],
    ["機場", "Airport"],
    ["火車站", "Railway Station"],
    ["高鐵站", "High-Speed Rail Station"],
    ["高鐵", "HSR"],
    ["市政府", "City Hall"],
    ["市中心", "City Center"],
    ["體育館", "Stadium"],
    ["體育中心", "Sports Center"],
    ["博物館", "Museum"],
    ["美術館", "Fine Arts Museum"],
    ["動物園", "Zoo"],
    ["醫院", "Hospital"],
    ["大學", "University"],
    ["科技園區", "Science Park"],
    ["軟體園區", "Software Park"],
    ["工業區", "Industrial Park"],
    ["轉運站", "Transfer Station"],
    ["車站", "Station"],
    ["廣場", "Square"],
    ["公園", "Park"],
    ["碼頭", "Pier"],
    ["港", "Port"],
    ["大橋", "Bridge"],
    ["橋", "Bridge"],
    ["東路", "East Road"],
    ["西路", "West Road"],
    ["南路", "South Road"],
    ["北路", "North Road"],
    ["中路", "Middle Road"],
    ["東街", "East Street"],
    ["西街", "West Street"],
    ["南街", "South Street"],
    ["北街", "North Street"],
    ["東站", "East Station"],
    ["西站", "West Station"],
    ["南站", "South Station"],
    ["北站", "North Station"],
    ["中央", "Central"],
    ["中心", "Center"],
  ];
  for (const [key, val] of dictionary) {
    if (zh === key) return val;
  }
  let res = zh;
  for (const [key, val] of dictionary) {
    if (res.includes(key)) {
      res = res.replace(key, " " + val + " ");
    }
  }
  return res.replace(/\s+/g, " ").trim() || zh;
}
