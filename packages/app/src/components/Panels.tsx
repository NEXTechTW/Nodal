import { useMemo, useState } from "react";
import {
  analyzeNetwork,
  displayName,
  type Anchor,
  type Line,
  type Station,
  type StationAlignEdge,
  type StationKind,
} from "@nodal/core";
import { t } from "../i18n.js";
import { TRANSIT_PALETTE } from "../palette.js";
import { stationDisplayName, useEditor } from "../store/useEditor.js";
import { StationMarkEditor } from "./StationMarkEditor.js";
import { StationSymbolArtwork } from "./StationSymbolArtwork.js";
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  AlignTopIcon,
  AlignBottomIcon,
  CheckIcon,
  ChevronDownIcon,
  DistributeHorizontalIcon,
  DistributeVerticalIcon,
  DuplicateIcon,
  EyeIcon,
  EyeOffIcon,
  HistoryIcon,
  LayersIcon,
  MapIcon,
  PlusIcon,
  SlidersIcon,
  SparklesIcon,
  TrashIcon,
} from "./Icons.js";

/** Collapsible section. Open state lives in the editor store (keyed by a
 * stable section id, not the localized title, so sections keep their state
 * across selection changes, station connects, and language switches). */
function CollapsibleSection({
  title,
  children,
  defaultOpen = true,
  sectionId,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  sectionId?: string;
}) {
  const key = sectionId ?? title;
  const stored = useEditor((s) => s.openSections[key]);
  const setSectionOpen = useEditor((s) => s.setSectionOpen);
  const open = stored ?? defaultOpen;
  return (
    <div className={`panel-section${open ? "" : " collapsed"}`}>
      <button
        type="button"
        className="panel-section-header"
        onClick={() => setSectionOpen(key, !open)}
        aria-expanded={open}
      >
        <span>{title}</span>
        <ChevronDownIcon className="chevron" />
      </button>
      {open && <div className="panel-section-body">{children}</div>}
    </div>
  );
}

/**
 * Number input with a local draft. Typing only edits the draft; the value is
 * committed on blur or Enter, so intermediate keystrokes ("-", "-1" on the
 * way to "-120") never move the station. A plain controlled input bound to a
 * parsed number also snaps "-" or "" back to 0 and cannot take negatives.
 */
function NumberField({
  value,
  onCommit,
  ariaLabel,
  step = 1,
}: {
  value: number;
  onCommit: (v: number) => void;
  ariaLabel: string;
  step?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100));
  const commit = (raw: string) => {
    const n = Number(raw);
    if (raw.trim() !== "" && Number.isFinite(n)) onCommit(n);
  };
  return (
    <input
      type="number"
      className="prop-input"
      aria-label={ariaLabel}
      step={step}
      value={shown}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null) commit(draft);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/**
 * Hex color text field with a local draft, committed on blur/Enter only when
 * the text is a valid hex color. Typing a partial value never writes an
 * invalid color into the map.
 */
function HexField({
  value,
  onCommit,
  ariaLabel,
}: {
  value: string;
  onCommit: (v: string) => void;
  ariaLabel: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = (draft ?? value.toUpperCase());
  return (
    <input
      type="text"
      className="prop-input"
      aria-label={ariaLabel}
      value={shown}
      style={{ fontFamily: "var(--font-mono)" }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && HEX_COLOR_RE.test(draft.trim())) onCommit(draft.trim());
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

/** Compact Property Row (Nodal CC standard: label left, control right) */
function PropRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="prop-row">
      <span className="prop-label" title={label}>{label}</span>
      <div className="prop-value">{children}</div>
    </div>
  );
}

/** Order stations along a line's segments (handles chains, branches, loops). */
function getLineStations(line: Line, stations: Record<string, Station>): Station[] {
  if (line.segments.length === 0) return [];
  const adj = new Map<string, string[]>();
  const allIds: string[] = [];
  const seenInSeg = new Set<string>();

  const addEdge = (a: string, b: string) => {
    if (!stations[a] || !stations[b]) return;
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    if (!adj.get(a)!.includes(b)) adj.get(a)!.push(b);
    if (!adj.get(b)!.includes(a)) adj.get(b)!.push(a);
    if (!seenInSeg.has(a)) {
      seenInSeg.add(a);
      allIds.push(a);
    }
    if (!seenInSeg.has(b)) {
      seenInSeg.add(b);
      allIds.push(b);
    }
  };

  for (const seg of line.segments) {
    addEdge(seg.from, seg.to);
  }

  const visited = new Set<string>();
  const ordered: Station[] = [];

  const traverseFrom = (start: string) => {
    const stack = [start];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (visited.has(cur)) continue;
      visited.add(cur);
      const st = stations[cur];
      if (st) ordered.push(st);
      const neighbors = adj.get(cur) ?? [];
      for (let i = neighbors.length - 1; i >= 0; i--) {
        const next = neighbors[i]!;
        if (!visited.has(next)) stack.push(next);
      }
    }
  };

  // Start from degree-1 endpoints first so simple lines read start-to-end
  for (const id of allIds) {
    if (!visited.has(id) && (adj.get(id)?.length ?? 0) === 1) {
      traverseFrom(id);
    }
  }
  // Then cover any remaining cycles / isolated nodes
  for (const id of allIds) {
    if (!visited.has(id)) traverseFrom(id);
  }

  return ordered;
}

/** Left Docked Panel: Lines & History Tabs */
export function LinesPanel() {
  const tab = useEditor((s) => s.linesPanelTab);
  const setTab = useEditor((s) => s.setLinesPanelTab);
  const map = useEditor((s) => s.map);
  const stack = useEditor((s) => s.stack);
  const activeLineId = useEditor((s) => s.activeLineId);
  const selectedStationId = useEditor((s) => s.selectedStationId);
  const setActiveLine = useEditor((s) => s.setActiveLine);
  const selectLine = useEditor((s) => s.selectLine);
  const selectStation = useEditor((s) => s.selectStation);
  const addLine = useEditor((s) => s.addLine);
  const hiddenLineIds = useEditor((s) => s.hiddenLineIds);
  const toggleLineVisibility = useEditor((s) => s.toggleLineVisibility);
  const uiLang = useEditor((s) => s.uiLang);
  const tr = (k: string) => t(uiLang, k);

  const [name, setName] = useState("");
  const [expandedLineId, setExpandedLineId] = useState<string | null>(null);
  const lines = Object.values(map.lines);
  const historyList = stack.history();

  return (
    <aside className="left-panel" aria-label="Lines and History">
      {/* Panel Tab Header */}
      <div className="panel-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className="panel-tab"
          aria-selected={tab === "lines"}
          onClick={() => setTab("lines")}
        >
          <LayersIcon /> <span className="panel-tab-label">{tr("TabLines")}</span>
        </button>
        <button
          type="button"
          role="tab"
          className="panel-tab"
          aria-selected={tab === "history"}
          onClick={() => setTab("history")}
        >
          <HistoryIcon /> <span className="panel-tab-label">{tr("TabHistory")}</span>
        </button>
      </div>

      <div className="panel-content">
        {tab === "lines" ? (
          <>
            <CollapsibleSection sectionId="lines-transit" title={tr("TransitLines")} defaultOpen={true}>
              {lines.length === 0 ? (
                <p style={{ margin: "4px 0", fontSize: "var(--text-12)", color: "var(--color-text-secondary)" }}>
                  {tr("NoLinesYet")}
                </p>
              ) : (
                <div role="list" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {lines.map((l) => {
                    const isHidden = !!hiddenLineIds[l.id];
                    const isActive = l.id === activeLineId;
                    const isExpanded = expandedLineId === l.id;
                    const lineStations = isExpanded ? getLineStations(l, map.stations) : [];
                    return (
                      <div key={l.id} role="listitem" className="line-group">
                        <div
                          className="line-item"
                          aria-current={isActive ? "true" : "false"}
                          aria-expanded={isExpanded}
                          style={{ opacity: isHidden ? 0.5 : 1 }}
                          onClick={() => {
                            setActiveLine(l.id);
                            selectLine(l.id);
                            setExpandedLineId((prev) => (prev === l.id ? null : l.id));
                          }}
                        >
                          <button
                            type="button"
                            className="btn btn-tool icon-btn"
                            style={{ width: 20, height: 20, padding: 0 }}
                            aria-label={isHidden ? "Show line" : "Hide line"}
                            title={isHidden ? "Show line" : "Hide line"}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLineVisibility(l.id);
                            }}
                          >
                            {isHidden ? <EyeOffIcon /> : <EyeIcon />}
                          </button>
                          <span
                            className="line-swatch"
                            style={{ background: l.color }}
                            aria-hidden="true"
                          />
                          <span className="line-name">
                            {displayName(l.name, tr("Line"), uiLang)}
                          </span>
                          <span className="line-badge" title="Number of connected segments">
                            {l.segments.length}s
                          </span>
                          <ChevronDownIcon
                            className={`line-chevron${isExpanded ? " is-open" : ""}`}
                          />
                        </div>

                        {isExpanded && (
                          <div className="line-stations" role="list">
                            <span
                              className="line-stations-rail"
                              style={{ background: l.color }}
                              aria-hidden="true"
                            />
                            {lineStations.length === 0 ? (
                              <div className="line-stations-empty">
                                {tr("NoStationsOnLine")}
                              </div>
                            ) : (
                              lineStations.map((st) => {
                                const isStSelected = selectedStationId === st.id;
                                return (
                                  <button
                                    key={st.id}
                                    type="button"
                                    role="listitem"
                                    className={`line-station-item${isStSelected ? " is-selected" : ""}`}
                                    aria-current={isStSelected ? "true" : undefined}
                                    onClick={() => {
                                      setActiveLine(l.id);
                                      selectStation(st.id);
                                    }}
                                  >
                                    <span
                                      className={`line-station-dot kind-${st.kind}`}
                                      style={{ borderColor: l.color }}
                                      aria-hidden="true"
                                    />
                                    <span className="line-station-name">
                                      {displayName(st.name, st.id, uiLang)}
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add Line Form */}
              <form
                style={{ display: "flex", gap: 4, marginTop: 8 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (name.trim()) {
                    addLine(name.trim());
                    setName("");
                  }
                }}
              >
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tr("NewLineName")}
                  className="prop-input"
                  aria-label={tr("NewLineName")}
                />
                <button type="submit" className="btn btn-primary btn-sm" aria-label={tr("AddLine")}>
                  <PlusIcon /> {tr("AddLine")}
                </button>
              </form>
            </CollapsibleSection>

            {/* Transit Swatch Presets */}
            <CollapsibleSection sectionId="lines-swatches" title={tr("QuickSwatches")} defaultOpen={true}>
              <div style={{ fontSize: "var(--text-11)", color: "var(--color-text-secondary)", marginBottom: 4 }}>
                {tr("GlobalPaletteStandards")}
              </div>
              <div className="swatch-palette">
                {TRANSIT_PALETTE.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    className="swatch-chip"
                    style={{ background: p.color }}
                    title={`${p.name} (${p.color})`}
                    onClick={() => {
                      if (activeLineId) {
                        useEditor.getState().setLineColor(activeLineId, p.color);
                      } else {
                        addLine(p.name);
                      }
                    }}
                  />
                ))}
              </div>
            </CollapsibleSection>
          </>
        ) : (
          <CollapsibleSection sectionId="lines-history" title={tr("ActionStack")} defaultOpen={true}>
            <div className="history-list">
              {historyList.length === 0 ? (
                <div style={{ padding: "8px", fontSize: "var(--text-12)", color: "var(--color-text-secondary)" }}>
                  {tr("InitialDocState")}
                </div>
              ) : (
                historyList.map((action, idx) => (
                  <div
                    key={idx}
                    className={`history-item ${idx === 0 ? "active" : ""}`}
                  >
                    <span className="history-dot" />
                    <span>{action}</span>
                    {idx === 0 && (
                      <span style={{ marginLeft: "auto", fontSize: "var(--text-10)", color: "var(--color-accent)" }}>
                        {tr("CurrentState")}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
            <div style={{ marginTop: 12, display: "flex", gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{ flex: 1 }}
                disabled={!stack.canUndo}
                onClick={() => useEditor.getState().undo()}
              >
                {tr("Undo")} (Ctrl+Z)
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{ flex: 1 }}
                disabled={!stack.canRedo}
                onClick={() => useEditor.getState().redo()}
              >
                {tr("Redo")} (Ctrl+Shift+Z)
              </button>
            </div>
          </CollapsibleSection>
        )}
      </div>
    </aside>
  );
}

const ANCHOR_MATRIX: (Anchor | null)[][] = [
  ["NW", "N", "NE"],
  ["W", null, "E"],
  ["SW", "S", "SE"],
];

/** Arrow rotation (deg) per anchor: the base arrow points up (N). */
const ANCHOR_ROTATION: Record<Anchor, number> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SW: 225,
  W: 270,
  NW: 315,
};

const ANCHOR_KEYS: Record<Anchor, string> = {
  N: "AnchorNorth",
  NE: "AnchorNorthEast",
  E: "AnchorEast",
  SE: "AnchorSouthEast",
  S: "AnchorSouth",
  SW: "AnchorSouthWest",
  W: "AnchorWest",
  NW: "AnchorNorthWest",
};

function anchorName(anchor: Anchor, lang: import("../i18n.js").UiLang): string {
  return t(lang, ANCHOR_KEYS[anchor]);
}

/** Right Docked Panel: Properties, Map Appearance, Alignment */
export function PropertiesPanel() {
  const [markEditor, setMarkEditor] = useState<{ symbolId?: string | undefined } | null>(null);
  const tab = useEditor((s) => s.propertiesTab);
  const setTab = useEditor((s) => s.setPropertiesTab);
  const map = useEditor((s) => s.map);
  const selectedStationId = useEditor((s) => s.selectedStationId);
  const selectedStationIds = useEditor((s) => s.selectedStationIds);
  const alignSelectedStations = useEditor((s) => s.alignSelectedStations);
  const distributeSelectedStations = useEditor((s) => s.distributeSelectedStations);
  const duplicateSelectedStations = useEditor((s) => s.duplicateSelectedStations);
  const selectAllStations = useEditor((s) => s.selectAllStations);
  const selectedLineId = useEditor((s) => s.selectedLineId);
  const selectedLabelId = useEditor((s) => s.selectedLabelId);
  const updateLabelText = useEditor((s) => s.updateLabelText);
  const updateLabelStyle = useEditor((s) => s.updateLabelStyle);
  const moveLabel = useEditor((s) => s.moveLabel);
  const duplicateLabel = useEditor((s) => s.duplicateLabel);
  const deleteSelectedLabel = useEditor((s) => s.deleteSelectedLabel);
  const renameStation = useEditor((s) => s.renameStation);
  const setStationKind = useEditor((s) => s.setStationKind);
  const setStationAnchor = useEditor((s) => s.setStationAnchor);
  const resetStationLabelPlacement = useEditor((s) => s.resetStationLabelPlacement);
  const applyAnchorToAllStations = useEditor((s) => s.applyAnchorToAllStations);
  const setStationPosition = useEditor((s) => s.setStationPosition);
  const setStationRotation = useEditor((s) => s.setStationRotation);
  const setStationLabelOffset = useEditor((s) => s.setStationLabelOffset);
  const deleteSelectedStation = useEditor((s) => s.deleteSelectedStation);
  const duplicateStation = useEditor((s) => s.duplicateStation);

  const renameLine = useEditor((s) => s.renameLine);
  const setLineColor = useEditor((s) => s.setLineColor);
  const setLineStyle = useEditor((s) => s.setLineStyle);
  const setLineWidth = useEditor((s) => s.setLineWidth);
  const deleteLine = useEditor((s) => s.deleteLine);
  const duplicateLine = useEditor((s) => s.duplicateLine);

  const setMapBackground = useEditor((s) => s.setMapBackground);
  const setFontSize = useEditor((s) => s.setFontSize);
  const setFontFamily = useEditor((s) => s.setFontFamily);
  const setLabelColor = useEditor((s) => s.setLabelColor);
  const setFontWeight = useEditor((s) => s.setFontWeight);
  const setFontStyle = useEditor((s) => s.setFontStyle);
  const setTextTransform = useEditor((s) => s.setTextTransform);
  const setLetterSpacing = useEditor((s) => s.setLetterSpacing);
  const setStationRadius = useEditor((s) => s.setStationRadius);
  const setGridStep = useEditor((s) => s.setGridStep);
  const cornerRadius = map.style.cornerRadius;
  const setCornerRadius = useEditor((s) => s.setCornerRadius);
  const setLabelLanguage = useEditor((s) => s.setLabelLanguage);
  const avoidLabelOverlaps = useEditor((s) => s.avoidLabelOverlaps);

  const bilingualLabels = useEditor((s) => s.bilingualLabels);
  const toggleBilingual = useEditor((s) => s.toggleBilingual);
  const showLabels = useEditor((s) => s.showLabels);
  const toggleLabels = useEditor((s) => s.toggleLabels);
  const showTransferBadges = useEditor((s) => s.showTransferBadges);
  const toggleTransferBadges = useEditor((s) => s.toggleTransferBadges);
  const showDPad = useEditor((s) => s.showDPad);
  const toggleDPad = useEditor((s) => s.toggleDPad);
  const copyStationAttrs = useEditor((s) => s.copyStationAttrs);
  const pasteStationAttrs = useEditor((s) => s.pasteStationAttrs);
  const autoEnglishName = useEditor((s) => s.autoEnglishName);
  const copiedStationAttrs = useEditor((s) => s.copiedStationAttrs);
  const uiLang = useEditor((s) => s.uiLang);
  const tr = (k: string) => t(uiLang, k);

  const network = useMemo(() => analyzeNetwork(map), [map]);
  const focusStation = useEditor((s) => s.focusStation);
  const focusStations = useEditor((s) => s.focusStations);
  const focusLine = useEditor((s) => s.focusLine);
  const stationNames = (ids: string[]) =>
    ids.slice(0, 4).map((id) => stationDisplayName(map, id, uiLang, tr("Station"))).join(", ") +
    (ids.length > 4 ? ` +${ids.length - 4}` : "");
  const brokenLineIds = [...new Set(network.brokenSegments.map((seg) => seg.lineId))];

  const stationKinds: { value: StationKind; label: string }[] = [
    { value: "normal", label: tr("NormalStop") },
    { value: "interchange", label: tr("InterchangeRing") },
    { value: "terminus", label: tr("TerminusSquare") },
  ];

  const nudgeLabel = (st: Station, dx: number, dy: number) =>
    setStationLabelOffset(st.id, {
      x: (st.labelOffset?.x ?? 0) + dx,
      y: (st.labelOffset?.y ?? 0) + dy,
    });

  const station = selectedStationId ? map.stations[selectedStationId] : undefined;
  const line = selectedLineId ? map.lines[selectedLineId] : undefined;
  const label = selectedLabelId ? map.labels[selectedLabelId] : undefined;
  const multiStation = selectedStationIds.length > 1;

  const handleAlign = (edge: StationAlignEdge) => {
    if (selectedStationIds.length >= 2) {
      alignSelectedStations(edge);
      return;
    }
    if (!station) return;
    const { x, y } = station.position;
    if (edge === "left") setStationPosition(station.id, { x: Math.round(x / 40) * 40, y });
    else if (edge === "center") setStationPosition(station.id, { x: Math.round(x / 20) * 20, y });
    else if (edge === "right") setStationPosition(station.id, { x: Math.ceil(x / 40) * 40, y });
    else if (edge === "top") setStationPosition(station.id, { x, y: Math.round(y / 40) * 40 });
    else if (edge === "middle") setStationPosition(station.id, { x, y: Math.round(y / 20) * 20 });
    else if (edge === "bottom") setStationPosition(station.id, { x, y: Math.ceil(y / 40) * 40 });
  };

  const alignOptions: { edge: StationAlignEdge; label: string; icon: React.ReactNode }[] = [
    { edge: "left", label: tr("AlignLeft"), icon: <AlignLeftIcon /> },
    { edge: "center", label: tr("AlignCenter"), icon: <AlignCenterIcon /> },
    { edge: "right", label: tr("AlignRight"), icon: <AlignRightIcon /> },
    { edge: "top", label: tr("AlignTop"), icon: <AlignTopIcon /> },
    { edge: "middle", label: tr("AlignMiddle"), icon: <AlignCenterIcon /> },
    { edge: "bottom", label: tr("AlignBottom"), icon: <AlignBottomIcon /> },
  ];

  return (
    <aside className="right-panel" aria-label="Properties and Appearance">
      {markEditor && <StationMarkEditor symbol={markEditor.symbolId ? map.stationSymbols?.[markEditor.symbolId] : undefined} stationId={station?.id} onClose={() => setMarkEditor(null)} />}
      {/* Panel Tabs */}
      <div className="panel-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className="panel-tab"
          aria-selected={tab === "props"}
          onClick={() => setTab("props")}
        >
          <SlidersIcon /> <span className="panel-tab-label">{tr("TabProperties")}</span>
        </button>
        <button
          type="button"
          role="tab"
          className="panel-tab"
          aria-selected={tab === "map"}
          onClick={() => setTab("map")}
        >
          <MapIcon /> <span className="panel-tab-label">{tr("TabAppearance")}</span>
        </button>
        <button
          type="button"
          role="tab"
          className="panel-tab"
          aria-selected={tab === "align"}
          onClick={() => setTab("align")}
        >
          <AlignCenterIcon /> <span className="panel-tab-label">{tr("TabAlign")}</span>
        </button>
      </div>

      <div className="panel-content">
        {tab === "props" && (
          <>
            {multiStation && (
              <CollapsibleSection sectionId="multi-selection" title={tr("MultipleStations")} defaultOpen={true}>
                <div className="multi-selection-card" data-multi-count={selectedStationIds.length}>
                  <div className="multi-selection-count">
                    {tr("SelectedStationsCount").replace("{count}", String(selectedStationIds.length))}
                  </div>
                  <p className="multi-selection-hint">{tr("MultiSelectHint")}</p>
                  <div className="multi-selection-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => duplicateSelectedStations()}
                    >
                      <DuplicateIcon /> {tr("Duplicate")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={deleteSelectedStation}
                    >
                      <TrashIcon /> {tr("Delete")}
                    </button>
                  </div>
                  <div className="multi-selection-actions">
                    <button
                      type="button"
                      className="btn btn-tool btn-sm"
                      onClick={() => setTab("align")}
                    >
                      <AlignCenterIcon /> {tr("TabAlign")}
                    </button>
                  </div>
                </div>
              </CollapsibleSection>
            )}

            {station && !multiStation && (
              <>
                <CollapsibleSection sectionId="station-identity" title={tr("StationIdentity")} defaultOpen={true}>
                  <PropRow label={tr("StationNameMain")}>
                    <input
                      type="text"
                      id="nodal-station-name-input"
                      className="prop-input"
                      value={station.name["zh-TW"] ?? station.name["zh"] ?? ""}
                      onChange={(e) => renameStation(station.id, e.target.value, "zh-TW")}
                    />
                  </PropRow>
                  <PropRow label={tr("StationNameSub")}>
                    <input
                      type="text"
                      className="prop-input"
                      placeholder={tr("OptionalStationName")}
                      value={station.name["en"] ?? ""}
                      onChange={(e) => renameStation(station.id, e.target.value, "en")}
                    />
                    {(station.name["zh-TW"] || station.name["zh"]) && (
                      <button
                        type="button"
                        className="btn btn-sm btn-tool"
                        title={tr("AutoTranslateTooltip")}
                        onClick={() => autoEnglishName(station.id)}
                      >
                        <SparklesIcon />
                      </button>
                    )}
                  </PropRow>
                  <PropRow label={tr("StationSymbol")}>
                    <div className="station-symbols" role="group" aria-label={tr("StationSymbol")}>
                      {stationKinds.map((k) => (
                        <button
                          key={k.value}
                          type="button"
                          className="station-symbol-btn"
                          aria-label={k.label}
                          aria-pressed={!station.symbolId && station.kind === k.value}
                          title={k.label}
                          onClick={() => setStationKind(station.id, k.value)}
                        >
                          <svg viewBox="0 0 40 32" aria-hidden="true">
                            <path className="station-symbol-track" d="M2 16H38" />
                            {k.value === "terminus" ? (
                              <rect x="14" y="10" width="12" height="12" rx="1" />
                            ) : (
                              <>
                                {k.value === "interchange" && <circle cx="20" cy="16" r="10" />}
                                <circle cx="20" cy="16" r="6" />
                              </>
                            )}
                          </svg>
                          <span>{k.label}</span>
                        </button>
                      ))}
                    </div>
                  </PropRow>
                </CollapsibleSection>

                <CollapsibleSection sectionId="station-custom-marks" title="Custom Station Marks">
                  <div className="station-custom-marks">
                    <button type="button" className="btn btn-sm" onClick={() => setMarkEditor({})}><PlusIcon />Create station mark</button>
                    {Object.values(map.stationSymbols ?? {}).length ? <div className="station-mark-library" role="group" aria-label="Saved station marks">
                      {Object.values(map.stationSymbols ?? {}).map((symbol) => <button type="button" key={symbol.id} className="station-symbol-btn" title={symbol.name} aria-label={symbol.name} aria-pressed={station.symbolId === symbol.id} onClick={() => useEditor.getState().setStationSymbol(station.id, symbol.id)}><svg viewBox="-32 -32 64 64" aria-hidden="true"><StationSymbolArtwork symbol={symbol} /></svg><span>{symbol.name}</span></button>)}
                    </div> : <p className="mark-editor-hint">Combine shapes or import an SVG, then reuse your mark on any station.</p>}
                    {station.symbolId && <button type="button" className="btn btn-sm" onClick={() => setMarkEditor({ symbolId: station.symbolId })}>Edit selected mark</button>}
                  </div>
                </CollapsibleSection>

                <CollapsibleSection sectionId="station-position" title={tr("TransformPosition")} defaultOpen={true}>
                  <div className="station-coordinate-fields">
                    <PropRow label="X">
                      <NumberField
                        ariaLabel="X"
                        step={10}
                        value={station.position.x}
                        onCommit={(x) => setStationPosition(station.id, { x, y: station.position.y })}
                      />
                    </PropRow>
                    <PropRow label="Y">
                      <NumberField
                        ariaLabel="Y"
                        step={10}
                        value={station.position.y}
                        onCommit={(y) => setStationPosition(station.id, { x: station.position.x, y })}
                      />
                    </PropRow>
                  </div>

                  <PropRow label={tr("Rotate")}>
                    <input
                      type="range"
                      min={0}
                      max={345}
                      step={15}
                      className="prop-slider"
                      value={station.rotation ?? 0}
                      onChange={(e) => setStationRotation(station.id, Number(e.target.value))}
                    />
                    <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 34, textAlign: "right" }}>
                      {station.rotation ?? 0}°
                    </span>
                    <button type="button" className="btn btn-tool btn-sm" title={tr("Reset")} onClick={() => setStationRotation(station.id, 0)}>{tr("Reset")}</button>
                  </PropRow>

                  <div style={{ marginTop: 8, display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => duplicateStation(station.id)}
                    >
                      <DuplicateIcon /> {tr("Duplicate")} (Ctrl+D)
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={deleteSelectedStation}
                      aria-label={tr("Delete")}
                    >
                      <TrashIcon />
                    </button>
                  </div>

                  <div style={{ marginTop: 4, display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-tool btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => copyStationAttrs(station.id)}
                      title={tr("CopyStyle")}
                    >
                      {tr("CopyStyle")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-tool btn-sm"
                      style={{ flex: 1 }}
                      disabled={!copiedStationAttrs}
                      onClick={() => pasteStationAttrs(station.id)}
                      title={tr("PasteStyle")}
                    >
                      {tr("PasteStyle")}
                    </button>
                  </div>
                </CollapsibleSection>

                <CollapsibleSection sectionId="station-label" title={tr("LabelPlacement")} defaultOpen={true}>
                  <div className="label-placement">
                    <div className="anchor-grid" role="group" aria-label={tr("Anchor")}>
                      {ANCHOR_MATRIX.map((row, rIdx) =>
                        row.map((cell, cIdx) => cell ? (
                          <button
                            key={`${rIdx}-${cIdx}`}
                            type="button"
                            className="anchor-btn"
                            aria-pressed={cell === station.labelAnchor}
                            aria-label={`${tr("Anchor")}: ${anchorName(cell, uiLang)}`}
                            onClick={() => setStationAnchor(station.id, cell)}
                            title={`${tr("Anchor")}: ${anchorName(cell, uiLang)}`}
                          >
                            <svg viewBox="0 0 16 16" aria-hidden="true" style={{ transform: `rotate(${ANCHOR_ROTATION[cell] ?? 0}deg)` }}>
                              <path d="M8 12V4M4.5 7.5 8 4l3.5 3.5" />
                            </svg>
                          </button>
                        ) : (
                          <span key={`${rIdx}-${cIdx}`} className="anchor-center" aria-hidden="true"><span /></span>
                        ))
                      )}
                    </div>
                    <div className="label-placement-info">
                      <div className="anchor-current">
                        <span className="prop-label-inline">{tr("Anchor")}</span>
                        <strong>{anchorName(station.labelAnchor, uiLang)}</strong>
                        <span className="anchor-code">{station.labelAnchor}</span>
                      </div>
                      <div className="nudge-pad" role="group" aria-label={tr("NudgeLabel")}>
                        <span className="prop-label-inline">{tr("NudgeLabel")}</span>
                        <div className="nudge-pad-btns">
                          <button type="button" className="anchor-btn nudge-btn" aria-label={`${tr("NudgeX")} -10`} title={`${tr("NudgeX")} -10`} onClick={() => nudgeLabel(station, -10, 0)}>&larr;</button>
                          <button type="button" className="anchor-btn nudge-btn" aria-label={`${tr("NudgeY")} -10`} title={`${tr("NudgeY")} -10`} onClick={() => nudgeLabel(station, 0, -10)}>&uarr;</button>
                          <button type="button" className="anchor-btn nudge-btn" aria-label={`${tr("NudgeY")} +10`} title={`${tr("NudgeY")} +10`} onClick={() => nudgeLabel(station, 0, 10)}>&darr;</button>
                          <button type="button" className="anchor-btn nudge-btn" aria-label={`${tr("NudgeX")} +10`} title={`${tr("NudgeX")} +10`} onClick={() => nudgeLabel(station, 10, 0)}>&rarr;</button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="station-coordinate-fields">
                    <PropRow label={tr("NudgeX")}>
                      <NumberField
                        ariaLabel={tr("NudgeX")}
                        value={station.labelOffset?.x ?? 0}
                        onCommit={(x) => setStationLabelOffset(station.id, { x, y: station.labelOffset?.y ?? 0 })}
                      />
                    </PropRow>
                    <PropRow label={tr("NudgeY")}>
                      <NumberField
                        ariaLabel={tr("NudgeY")}
                        value={station.labelOffset?.y ?? 0}
                        onCommit={(y) => setStationLabelOffset(station.id, { x: station.labelOffset?.x ?? 0, y })}
                      />
                    </PropRow>
                  </div>

                  <div className="label-placement-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-tool"
                      disabled={station.labelAnchor === "N" && !station.labelOffset}
                      onClick={() => resetStationLabelPlacement(station.id)}
                    >
                      {tr("ResetLabelPlacement")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-tool"
                      onClick={() => applyAnchorToAllStations(station.labelAnchor)}
                      title={tr("ApplyAnchorToAllHint")}
                    >
                      {tr("ApplyAnchorToAll")}
                    </button>
                  </div>
                </CollapsibleSection>
              </>
            )}

            {line && (
              <>
                <CollapsibleSection sectionId="line-properties" title={tr("LineProperties")} defaultOpen={true}>
                  <PropRow label={tr("LineName")}>
                    <input
                      type="text"
                      className="prop-input"
                      value={line.name["en"] ?? ""}
                      onChange={(e) => renameLine(line.id, e.target.value, "en")}
                    />
                  </PropRow>
                  <PropRow label={tr("Color")}>
                    <input
                      type="color"
                      value={line.color}
                      onChange={(e) => setLineColor(line.id, e.target.value)}
                      style={{ width: 28, height: 22, border: "none", cursor: "pointer", background: "none" }}
                    />
                    <HexField value={line.color} ariaLabel={tr("Color")} onCommit={(c) => setLineColor(line.id, c)} />
                  </PropRow>

                  <div className="swatch-palette">
                    {TRANSIT_PALETTE.slice(0, 8).map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        className="swatch-chip"
                        style={{ background: p.color }}
                        title={p.name}
                        onClick={() => setLineColor(line.id, p.color)}
                      />
                    ))}
                  </div>
                </CollapsibleSection>

                <CollapsibleSection sectionId="line-stroke" title={tr("StrokeStyling")} defaultOpen={true}>
                  <PropRow label={tr("Style")}>
                    <select
                      className="prop-input"
                      value={line.style}
                      onChange={(e) => setLineStyle(line.id, e.target.value as "solid" | "dashed" | "double")}
                    >
                      <option value="solid">{tr("SolidTrack")}</option>
                      <option value="dashed">{tr("DashedTrack")}</option>
                      <option value="double">{tr("DoubleTrack")}</option>
                    </select>
                  </PropRow>

                  <PropRow label={tr("Width")}>
                    <input
                      type="range"
                      min={3}
                      max={24}
                      step={1}
                      className="prop-slider"
                      value={line.width ?? 10}
                      onChange={(e) => setLineWidth(line.id, Number(e.target.value) || 10)}
                    />
                    <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 28, textAlign: "right" }}>
                      {line.width ?? 10}px
                    </span>
                  </PropRow>

                  <div style={{ marginTop: 10, display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => duplicateLine(line.id)}
                    >
                      <DuplicateIcon /> {tr("Duplicate")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => deleteLine(line.id)}
                    >
                      <TrashIcon /> {tr("DeleteLine")}
                    </button>
                  </div>
                </CollapsibleSection>
              </>
            )}

            {label && (() => {
              const st = label.style ?? {};
              const rawText = displayName(label.text, "", map.style.labelLanguage);
              const fs = st.fontSize ?? map.style.fontSize;
              const ff = st.fontFamily ?? map.style.fontFamily ?? "Noto Sans, sans-serif";
              const fw = st.fontWeight ?? map.style.fontWeight ?? 500;
              const color = st.color ?? map.style.labelColor ?? "#000000";
              const opacity = st.opacity ?? 1;
              const rotation = st.rotation ?? 0;
              const lineHeight = st.lineHeight ?? 1.2;
              const letterSpacing = st.letterSpacing ?? 0;
              const textAlign = st.textAlign ?? "middle";
              const hasBg = Boolean(st.backgroundColor);
              return (
                <>
                  <CollapsibleSection sectionId="label-content" title="Text Content" defaultOpen={true}>
                    <textarea
                      id="nodal-label-text-input"
                      className="prop-input"
                      rows={3}
                      value={rawText}
                      onChange={(e) => updateLabelText(label.id, e.target.value)}
                      placeholder="Enter text (multi-line supported)"
                      style={{ width: "100%", height: "auto", padding: "6px 8px", resize: "vertical", fontFamily: "inherit" }}
                    />
                    <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
                      {(
                        [
                          { val: "start", label: "Left", icon: <AlignLeftIcon /> },
                          { val: "middle", label: "Center", icon: <AlignCenterIcon /> },
                          { val: "end", label: "Right", icon: <AlignRightIcon /> },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          className={`btn btn-sm ${textAlign === opt.val ? "btn-primary" : "btn-tool"}`}
                          style={{ flex: 1, justifyContent: "center" }}
                          onClick={() => updateLabelStyle(label.id, { textAlign: opt.val })}
                          aria-pressed={textAlign === opt.val}
                          title={`Align ${opt.label}`}
                        >
                          {opt.icon}
                        </button>
                      ))}
                    </div>
                  </CollapsibleSection>

                  <CollapsibleSection sectionId="label-typography" title="Typography" defaultOpen={true}>
                    <PropRow label={tr("Font")}>
                      <select
                        className="prop-input"
                        value={ff}
                        onChange={(e) => updateLabelStyle(label.id, { fontFamily: e.target.value })}
                      >
                        <option value="Noto Sans, sans-serif">Noto Sans</option>
                        <option value="'Noto Sans TC', 'Noto Sans', sans-serif">Noto Sans TC</option>
                        <option value="'Noto Sans SC', sans-serif">Noto Sans SC</option>
                        <option value="'Noto Sans JP', sans-serif">Noto Sans JP</option>
                        <option value="'Noto Serif SC', serif">Noto Serif SC</option>
                        <option value="Inter, system-ui, sans-serif">Inter</option>
                        <option value="Roboto, sans-serif">Roboto</option>
                        <option value="'Open Sans', sans-serif">Open Sans</option>
                        <option value="Lato, sans-serif">Lato</option>
                        <option value="Montserrat, sans-serif">Montserrat</option>
                        <option value="'Plus Jakarta Sans', sans-serif">Plus Jakarta Sans</option>
                        <option value="'Space Grotesk', sans-serif">Space Grotesk</option>
                        <option value="'IBM Plex Sans', sans-serif">IBM Plex Sans</option>
                        <option value="'IBM Plex Mono', monospace">IBM Plex Mono</option>
                        <option value="'JetBrains Mono', monospace">JetBrains Mono</option>
                        <option value="'Bebas Neue', sans-serif">Bebas Neue</option>
                        <option value="Oswald, sans-serif">Oswald</option>
                        <option value="Anton, sans-serif">Anton</option>
                        <option value="Poppins, sans-serif">Poppins</option>
                        <option value="Raleway, sans-serif">Raleway</option>
                        <option value="Manrope, sans-serif">Manrope</option>
                        <option value="Merriweather, serif">Merriweather</option>
                        <option value="'Playfair Display', serif">Playfair Display</option>
                        <option value="Georgia, serif">Georgia</option>
                        <option value="system-ui, sans-serif">System</option>
                      </select>
                    </PropRow>

                    <PropRow label={tr("FontSize")}>
                      <input
                        type="range"
                        min={6}
                        max={96}
                        step={1}
                        className="prop-slider"
                        value={fs}
                        onChange={(e) => updateLabelStyle(label.id, { fontSize: Number(e.target.value) })}
                      />
                      <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 34, textAlign: "right" }}>
                        {fs}px
                      </span>
                    </PropRow>

                    <PropRow label={tr("Weight")}>
                      <select
                        className="prop-input"
                        value={String(fw)}
                        onChange={(e) => updateLabelStyle(label.id, { fontWeight: Number(e.target.value) })}
                      >
                        <option value="300">Light (300)</option>
                        <option value="400">Normal (400)</option>
                        <option value="500">Medium (500)</option>
                        <option value="600">Semi-bold (600)</option>
                        <option value="700">Bold (700)</option>
                        <option value="800">Extra-bold (800)</option>
                        <option value="900">Black (900)</option>
                      </select>
                    </PropRow>

                    <PropRow label={tr("FontStyle")}>
                      <select
                        className="prop-input"
                        value={st.fontStyle ?? "normal"}
                        onChange={(e) => updateLabelStyle(label.id, { fontStyle: e.target.value as "normal" | "italic" })}
                      >
                        <option value="normal">Normal</option>
                        <option value="italic">Italic</option>
                      </select>
                    </PropRow>

                    <PropRow label="Decor">
                      <select
                        className="prop-input"
                        value={st.textDecoration ?? "none"}
                        onChange={(e) =>
                          updateLabelStyle(label.id, { textDecoration: e.target.value as "none" | "underline" | "line-through" })
                        }
                      >
                        <option value="none">None</option>
                        <option value="underline">Underline</option>
                        <option value="line-through">Strikethrough</option>
                      </select>
                    </PropRow>

                    <PropRow label={tr("Case")}>
                      <select
                        className="prop-input"
                        value={st.textTransform ?? "none"}
                        onChange={(e) =>
                          updateLabelStyle(label.id, { textTransform: e.target.value as "none" | "uppercase" | "lowercase" })
                        }
                      >
                        <option value="none">None</option>
                        <option value="uppercase">UPPERCASE</option>
                        <option value="lowercase">lowercase</option>
                      </select>
                    </PropRow>

                    <PropRow label={tr("Tracking")}>
                      <input
                        type="range"
                        min={-2}
                        max={16}
                        step={0.5}
                        className="prop-slider"
                        value={letterSpacing}
                        onChange={(e) => updateLabelStyle(label.id, { letterSpacing: Number(e.target.value) })}
                      />
                      <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 34, textAlign: "right" }}>
                        {letterSpacing}
                      </span>
                    </PropRow>

                    <PropRow label="Line H">
                      <input
                        type="range"
                        min={0.8}
                        max={2.4}
                        step={0.05}
                        className="prop-slider"
                        value={lineHeight}
                        onChange={(e) => updateLabelStyle(label.id, { lineHeight: Number(e.target.value) })}
                      />
                      <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 34, textAlign: "right" }}>
                        {lineHeight.toFixed(2)}
                      </span>
                    </PropRow>
                  </CollapsibleSection>

                  <CollapsibleSection sectionId="label-color" title="Color & Outline" defaultOpen={true}>
                    <PropRow label={tr("TextColor")}>
                      <input
                        type="color"
                        value={color}
                        onChange={(e) => updateLabelStyle(label.id, { color: e.target.value })}
                        style={{ width: 28, height: 22, border: "none", cursor: "pointer", background: "none" }}
                      />
                      <HexField value={color} ariaLabel={tr("TextColor")} onCommit={(c) => updateLabelStyle(label.id, { color: c })} />
                    </PropRow>

                    <PropRow label="Opacity">
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        className="prop-slider"
                        value={opacity}
                        onChange={(e) => updateLabelStyle(label.id, { opacity: Number(e.target.value) })}
                      />
                      <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 34, textAlign: "right" }}>
                        {Math.round(opacity * 100)}%
                      </span>
                    </PropRow>

                    <PropRow label="Outline">
                      <input
                        type="color"
                        value={st.strokeColor ?? "#ffffff"}
                        onChange={(e) =>
                          updateLabelStyle(label.id, { strokeColor: e.target.value, strokeWidth: st.strokeWidth || 3 })
                        }
                        style={{ width: 28, height: 22, border: "none", cursor: "pointer", background: "none" }}
                      />
                      <input
                        type="range"
                        min={0}
                        max={12}
                        step={0.5}
                        className="prop-slider"
                        value={st.strokeWidth ?? 0}
                        onChange={(e) => {
                          const w = Number(e.target.value);
                          updateLabelStyle(label.id, {
                            strokeWidth: w,
                            strokeColor: w > 0 ? st.strokeColor ?? "#ffffff" : undefined,
                          });
                        }}
                      />
                      <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 26, textAlign: "right" }}>
                        {st.strokeWidth ?? 0}
                      </span>
                    </PropRow>
                  </CollapsibleSection>

                  <CollapsibleSection sectionId="label-bg" title="Background Box" defaultOpen={false}>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--text-12)", marginBottom: 8, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={hasBg}
                        onChange={(e) => {
                          if (e.target.checked) {
                            updateLabelStyle(label.id, {
                              backgroundColor: st.backgroundColor ?? "#1473e6",
                              backgroundOpacity: st.backgroundOpacity ?? 1,
                              paddingX: st.paddingX ?? 10,
                              paddingY: st.paddingY ?? 4,
                              borderRadius: st.borderRadius ?? 6,
                              color: st.color ?? "#ffffff",
                            });
                          } else {
                            updateLabelStyle(label.id, {
                              backgroundColor: undefined,
                              borderColor: undefined,
                              borderWidth: undefined,
                            });
                          }
                        }}
                      />
                      <span>Enable background pill / box</span>
                    </label>

                    {hasBg && (
                      <>
                        <PropRow label="Fill">
                          <input
                            type="color"
                            value={st.backgroundColor ?? "#1473e6"}
                            onChange={(e) => updateLabelStyle(label.id, { backgroundColor: e.target.value })}
                            style={{ width: 28, height: 22, border: "none", cursor: "pointer", background: "none" }}
                          />
                          <HexField
                            value={st.backgroundColor ?? "#1473e6"}
                            ariaLabel="Background color"
                            onCommit={(c) => updateLabelStyle(label.id, { backgroundColor: c })}
                          />
                        </PropRow>

                        <PropRow label="BG Opac">
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            className="prop-slider"
                            value={st.backgroundOpacity ?? 1}
                            onChange={(e) => updateLabelStyle(label.id, { backgroundOpacity: Number(e.target.value) })}
                          />
                          <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 34, textAlign: "right" }}>
                            {Math.round((st.backgroundOpacity ?? 1) * 100)}%
                          </span>
                        </PropRow>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                          <PropRow label="Pad X">
                            <NumberField
                              ariaLabel="Padding X"
                              value={st.paddingX ?? 8}
                              onCommit={(n) => updateLabelStyle(label.id, { paddingX: Math.max(0, n) })}
                            />
                          </PropRow>
                          <PropRow label="Pad Y">
                            <NumberField
                              ariaLabel="Padding Y"
                              value={st.paddingY ?? 4}
                              onCommit={(n) => updateLabelStyle(label.id, { paddingY: Math.max(0, n) })}
                            />
                          </PropRow>
                        </div>

                        <PropRow label="Radius">
                          <input
                            type="range"
                            min={0}
                            max={32}
                            step={1}
                            className="prop-slider"
                            value={st.borderRadius ?? 6}
                            onChange={(e) => updateLabelStyle(label.id, { borderRadius: Number(e.target.value) })}
                          />
                          <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 28, textAlign: "right" }}>
                            {st.borderRadius ?? 6}
                          </span>
                        </PropRow>

                        <PropRow label="Border">
                          <input
                            type="color"
                            value={st.borderColor ?? "#000000"}
                            onChange={(e) =>
                              updateLabelStyle(label.id, { borderColor: e.target.value, borderWidth: st.borderWidth || 1.5 })
                            }
                            style={{ width: 28, height: 22, border: "none", cursor: "pointer", background: "none" }}
                          />
                          <input
                            type="range"
                            min={0}
                            max={8}
                            step={0.5}
                            className="prop-slider"
                            value={st.borderWidth ?? 0}
                            onChange={(e) => {
                              const w = Number(e.target.value);
                              updateLabelStyle(label.id, {
                                borderWidth: w,
                                borderColor: w > 0 ? st.borderColor ?? "#000000" : undefined,
                              });
                            }}
                          />
                          <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 26, textAlign: "right" }}>
                            {st.borderWidth ?? 0}
                          </span>
                        </PropRow>
                      </>
                    )}
                  </CollapsibleSection>

                  <CollapsibleSection sectionId="label-transform" title={tr("TransformPosition")} defaultOpen={true}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 4 }}>
                      <PropRow label="X">
                        <NumberField
                          step={5}
                          ariaLabel="Text X"
                          value={Math.round(label.position.x)}
                          onCommit={(x) => moveLabel(label.id, { x, y: label.position.y })}
                        />
                      </PropRow>
                      <PropRow label="Y">
                        <NumberField
                          step={5}
                          ariaLabel="Text Y"
                          value={Math.round(label.position.y)}
                          onCommit={(y) => moveLabel(label.id, { x: label.position.x, y })}
                        />
                      </PropRow>
                    </div>

                    <PropRow label={tr("Rotate")}>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={5}
                        className="prop-slider"
                        value={rotation}
                        onChange={(e) => updateLabelStyle(label.id, { rotation: Number(e.target.value) })}
                      />
                      <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 38, textAlign: "right" }}>
                        {rotation}°
                      </span>
                    </PropRow>

                    <div style={{ marginTop: 8, display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ flex: 1 }}
                        onClick={() => duplicateLabel(label.id)}
                      >
                        <DuplicateIcon /> {tr("Duplicate")} (Ctrl+D)
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        aria-label={tr("Delete")}
                        onClick={deleteSelectedLabel}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </CollapsibleSection>
                </>
              );
            })()}

            {!station && !line && !label && (
              <div style={{ padding: "16px 12px", textAlign: "center" }}>
                <p style={{ margin: "0 0 8px", fontSize: "var(--text-13)", fontWeight: 600 }}>
                  {tr("NoSelectionTitle")}
                </p>
                <p style={{ margin: 0, fontSize: "var(--text-12)", color: "var(--color-text-secondary)" }}>
                  {tr("NoSelectionDesc")}
                </p>
                <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 4, textAlign: "left", fontSize: "var(--text-11)", color: "var(--color-text-secondary)" }}>
                  <div><kbd>V</kbd> {tr("ToolSelect")}</div>
                  <div><kbd>A</kbd> {tr("ToolAddStation")}</div>
                  <div><kbd>C</kbd> {tr("ToolConnect")}</div>
                  <div><kbd>H</kbd> {tr("ToolPan")}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-tool btn-sm"
                  style={{ marginTop: 12, width: "100%" }}
                  disabled={Object.keys(map.stations).length === 0}
                  onClick={() => selectAllStations()}
                >
                  {tr("SelectAllStations")}
                </button>
              </div>
            )}
          </>
        )}

        {tab === "map" && (
          <>
            <CollapsibleSection sectionId="map-check" title={tr("MapCheck")} defaultOpen={true}>
              <div className="check-grid">
                <div className="check-stat">
                  <span>{tr("MapCheckStations")}</span>
                  <strong>{network.stationCount}</strong>
                </div>
                <div className="check-stat">
                  <span>{tr("MapCheckLines")}</span>
                  <strong>{network.lineCount}</strong>
                </div>
                <div className="check-stat">
                  <span>{tr("MapCheckSegments")}</span>
                  <strong>{network.segmentCount}</strong>
                </div>
                <div className="check-stat">
                  <span>{tr("MapCheckRouteLength")}</span>
                  <strong>{Math.round(network.routeLength).toLocaleString()}</strong>
                </div>
                <div className="check-stat">
                  <span>{tr("MapCheckTransfers")}</span>
                  <strong>{network.transferStations}</strong>
                </div>
                <div className="check-stat">
                  <span>{tr("MapCheckInterchanges")}</span>
                  <strong>{network.interchangeStations}</strong>
                </div>
                <div className="check-stat">
                  <span>{tr("MapCheckSharedTracks")}</span>
                  <strong>{network.sharedTracks}</strong>
                </div>
                <div className="check-stat">
                  <span>{tr("MapCheckComponents")}</span>
                  <strong>{network.splitParts}</strong>
                </div>
              </div>

              {network.issueCount === 0 ? (
                <div className="check-clear" data-check-clear>
                  <CheckIcon /> <span>{tr("MapCheckAllClear")}</span>
                </div>
              ) : (
                <div className="check-issues">
                  <div className="check-summary">
                    {tr("MapCheckIssues")} <strong>{network.issueCount}</strong>
                  </div>
                  {network.orphanStationIds.length > 0 && (
                    <button
                      type="button"
                      className="check-issue"
                      data-check="orphans"
                      onClick={() => {
                        focusStations(network.orphanStationIds);
                        useEditor.getState().selectStation(network.orphanStationIds[0]!);
                        setTab("props");
                      }}
                    >
                      <span className="check-issue-head">
                        <span>{tr("MapCheckOrphans")}</span>
                        <span className="check-count">{network.orphanStationIds.length}</span>
                      </span>
                      <span className="check-issue-detail">{stationNames(network.orphanStationIds)}</span>
                    </button>
                  )}
                  {network.unnamedStationIds.length > 0 && (
                    <button
                      type="button"
                      className="check-issue"
                      data-check="unnamed"
                      onClick={() => {
                        focusStation(network.unnamedStationIds[0]!);
                        setTab("props");
                      }}
                    >
                      <span className="check-issue-head">
                        <span>{tr("MapCheckUnnamed")}</span>
                        <span className="check-count">{network.unnamedStationIds.length}</span>
                      </span>
                      <span className="check-issue-detail">{stationNames(network.unnamedStationIds)}</span>
                    </button>
                  )}
                  {network.emptyLineIds.length > 0 && (
                    <button
                      type="button"
                      className="check-issue"
                      data-check="empty-lines"
                      onClick={() => {
                        focusLine(network.emptyLineIds[0]!);
                        setTab("props");
                      }}
                    >
                      <span className="check-issue-head">
                        <span>{tr("MapCheckEmptyLines")}</span>
                        <span className="check-count">{network.emptyLineIds.length}</span>
                      </span>
                      <span className="check-issue-detail">
                        {network.emptyLineIds
                          .slice(0, 4)
                          .map((id) => (map.lines[id] ? displayName(map.lines[id]!.name, id, uiLang) : id))
                          .join(", ")}
                      </span>
                    </button>
                  )}
                  {network.brokenSegments.length > 0 && (
                    <button
                      type="button"
                      className="check-issue"
                      data-check="broken"
                      onClick={() => {
                        focusLine(brokenLineIds[0]!);
                        setTab("props");
                      }}
                    >
                      <span className="check-issue-head">
                        <span>{tr("MapCheckBroken")}</span>
                        <span className="check-count">{network.brokenSegments.length}</span>
                      </span>
                      <span className="check-issue-detail">
                        {brokenLineIds
                          .slice(0, 4)
                          .map((id) => (map.lines[id] ? displayName(map.lines[id]!.name, id, uiLang) : id))
                          .join(", ")}
                      </span>
                    </button>
                  )}
                  {network.overlappingStationGroups.length > 0 && (
                    <button
                      type="button"
                      className="check-issue"
                      data-check="overlaps"
                      onClick={() => {
                        const group = network.overlappingStationGroups[0]!;
                        focusStations(group);
                        useEditor.getState().selectStation(group[0]!);
                        setTab("props");
                      }}
                    >
                      <span className="check-issue-head">
                        <span>{tr("MapCheckOverlaps")}</span>
                        <span className="check-count">{network.overlappingStationGroups.length}</span>
                      </span>
                      <span className="check-issue-detail">
                        {network.overlappingStationGroups
                          .slice(0, 3)
                          .map((group) => group.map((id) => stationDisplayName(map, id, uiLang, tr("Station"))).join(" = "))
                          .join("; ")}
                      </span>
                    </button>
                  )}
                  {network.splitParts > 1 && (
                    <button
                      type="button"
                      className="check-issue"
                      data-check="split"
                      onClick={() => {
                        const withLines = network.components.filter((c) => c.lineIds.length > 0);
                        focusStations(withLines.flatMap((c) => c.stationIds));
                      }}
                    >
                      <span className="check-issue-head">
                        <span>{tr("MapCheckSplit")}</span>
                        <span className="check-count">{network.splitParts}</span>
                      </span>
                      <span className="check-issue-detail">{tr("MapCheckParts")}</span>
                    </button>
                  )}
                </div>
              )}
            </CollapsibleSection>

            <CollapsibleSection sectionId="map-template" title={tr("MapTemplate")} defaultOpen={true}>
              <p style={{ margin: "0 0 8px", fontSize: "var(--text-12)", color: "var(--color-text-secondary)" }}>
                {tr("MapTemplateDesc")}
              </p>
              <button
                type="button"
                className="btn btn-sm"
                style={{ width: "100%", justifyContent: "center", marginBottom: 8 }}
                onClick={() => {
                  const tpl = {
                    name: "My template",
                    style: { ...map.style },
                    linePalette: Object.values(map.lines).map((l) => l.color),
                    stationRadius: map.style.stationRadius,
                  };
                  const blob = new Blob([JSON.stringify(tpl, null, 2)], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "nodal-template.json";
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(url);
                }}
              >
                {tr("ExportTemplate")}
              </button>
              <label className="btn btn-sm" style={{ width: "100%", justifyContent: "center", cursor: "pointer" }}>
                {tr("UploadTemplate")}
                <input
                  type="file"
                  accept="application/json,.json"
                  aria-label={tr("UploadTemplate")}
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    try {
                      const { validateTemplate } = await import("@nodal/core");
                      const parsed = JSON.parse(await f.text());
                      const issues = validateTemplate(parsed);
                      if (issues.length) {
                        useEditor.getState().setError("Template invalid: " + issues[0] + ". See docs/TEMPLATES.md.");
                        return;
                      }
                      // Go through the undoable store action, not loadMap,
                      // so applying a template keeps the undo history.
                      useEditor.getState().applyTemplate(parsed);
                    } catch {
                      useEditor.getState().setError("Couldn't read that template. Use a .json file.");
                    }
                  }}
                />
              </label>
            </CollapsibleSection>
            <CollapsibleSection sectionId="map-canvas" title={tr("MapCanvas")} defaultOpen={true}>
              <PropRow label={tr("Background")}>
                <input
                  type="color"
                  value={map.style.background}
                  onChange={(e) => setMapBackground(e.target.value)}
                  style={{ width: 28, height: 22, border: "none", cursor: "pointer", background: "none" }}
                />
                <HexField value={map.style.background} ariaLabel={tr("Background")} onCommit={setMapBackground} />
              </PropRow>

              <PropRow label={tr("GridStep")}>
                <input
                  type="range"
                  min={10}
                  max={80}
                  step={5}
                  className="prop-slider"
                  value={map.style.gridStep}
                  onChange={(e) => setGridStep(Number(e.target.value) || 20)}
                />
                <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 28, textAlign: "right" }}>
                  {map.style.gridStep}
                </span>
              </PropRow>

              <PropRow label={tr("CornerRadius")}>
                <input
                  type="range"
                  min={0}
                  max={45}
                  step={1}
                  className="prop-slider"
                  value={cornerRadius}
                  onChange={(e) => setCornerRadius(Number(e.target.value) || 0)}
                />
                <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 28, textAlign: "right" }}>
                  {cornerRadius}px
                </span>
                <button type="button" className="btn btn-tool btn-sm" title={tr("Reset")} onClick={() => setCornerRadius(36)}>{tr("Reset")}</button>
              </PropRow>
            </CollapsibleSection>

            <CollapsibleSection sectionId="map-typography" title={tr("TypographyDimensions")} defaultOpen={true}>
              <PropRow label={tr("StationSize")}>
                <input
                  type="range"
                  min={3}
                  max={16}
                  step={1}
                  className="prop-slider"
                  value={map.style.stationRadius}
                  onChange={(e) => setStationRadius(Number(e.target.value) || 6)}
                />
                <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 28, textAlign: "right" }}>
                  {map.style.stationRadius}px
                </span>
              </PropRow>

              <PropRow label={tr("FontSize")}>
                <input
                  type="range"
                  min={8}
                  max={24}
                  step={1}
                  className="prop-slider"
                  value={map.style.fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value) || 12)}
                />
                <span style={{ fontSize: "var(--text-11)", fontFamily: "var(--font-mono)", width: 28, textAlign: "right" }}>
                  {map.style.fontSize}pt
                </span>
              </PropRow>

              <PropRow label={tr("PrimaryLanguage")}>
                <select
                  className="prop-input"
                  value={map.style.labelLanguage ?? "en"}
                  onChange={(e) => setLabelLanguage(e.target.value)}
                >
                  <option value="en">English Primary</option>
                  <option value="zh-TW">繁�?中�? Primary</option>
                  <option value="ja">?�本�?Primary</option>
                </select>
              </PropRow>

              <PropRow label={tr("Font")}>
                <select
                  className="prop-input"
                  value={map.style.fontFamily ?? "Noto Sans, sans-serif"}
                  onChange={(e) => setFontFamily(e.target.value)}
                >
                  <option value="Anton, sans-serif">Anton</option>
                  <option value="Archivo, sans-serif">Archivo</option>
                  <option value="Barlow, sans-serif">Barlow</option>
                  <option value="'Bebas Neue', sans-serif">Bebas Neue</option>
                  <option value="'Fira Sans', sans-serif">Fira Sans</option>
                  <option value="'IBM Plex Sans', sans-serif">IBM Plex Sans</option>
                  <option value="'IBM Plex Mono', monospace">IBM Plex Mono</option>
                  <option value="Inter, system-ui, sans-serif">Inter</option>
                  <option value="'JetBrains Mono', monospace">JetBrains Mono</option>
                  <option value="Karla, sans-serif">Karla</option>
                  <option value="Lato, sans-serif">Lato</option>
                  <option value="Manrope, sans-serif">Manrope</option>
                  <option value="Merriweather, serif">Merriweather</option>
                  <option value="Montserrat, sans-serif">Montserrat</option>
                  <option value="Mulish, sans-serif">Mulish</option>
                  <option value="Noto Sans, sans-serif">Noto Sans</option>
                  <option value="'Noto Sans JP', sans-serif">Noto Sans JP</option>
                  <option value="'Noto Sans SC', sans-serif">Noto Sans SC</option>
                  <option value="'Noto Sans TC', 'Noto Sans', sans-serif">Noto Sans TC</option>
                  <option value="'Noto Serif SC', serif">Noto Serif SC</option>
                  <option value="Nunito, sans-serif">Nunito</option>
                  <option value="'Open Sans', sans-serif">Open Sans</option>
                  <option value="Oswald, sans-serif">Oswald</option>
                  <option value="'Playfair Display', serif">Playfair Display</option>
                  <option value="'Plus Jakarta Sans', sans-serif">Plus Jakarta Sans</option>
                  <option value="Poppins, sans-serif">Poppins</option>
                  <option value="'Public Sans', sans-serif">Public Sans</option>
                  <option value="Quicksand, sans-serif">Quicksand</option>
                  <option value="Raleway, sans-serif">Raleway</option>
                  <option value="Roboto, sans-serif">Roboto</option>
                  <option value="Rubik, sans-serif">Rubik</option>
                  <option value="'Source Sans 3', sans-serif">Source Sans 3</option>
                  <option value="'Space Grotesk', sans-serif">Space Grotesk</option>
                  <option value="Ubuntu, sans-serif">Ubuntu</option>
                  <option value="'Work Sans', sans-serif">Work Sans</option>
                  <option value="system-ui, sans-serif">System</option>
                  <option value="Georgia, serif">Georgia (serif)</option>
                </select>
              </PropRow>

              <PropRow label={tr("TextColor")}>
                <input
                  type="color"
                  value={map.style.labelColor ?? "#000000"}
                  onChange={(e) => setLabelColor(e.target.value)}
                  aria-label={tr("TextColor")}
                />
              </PropRow>

              <PropRow label={tr("Weight")}>
                <select className="prop-input" value={String(map.style.fontWeight ?? 500)}
                  onChange={(e) => setFontWeight(Number(e.target.value))}>
                  <option value="400">{tr("FontNormal")}</option>
                  <option value="500">{tr("FontMedium")}</option>
                  <option value="600">{tr("FontSemiBold")}</option>
                  <option value="700">{tr("FontBold")}</option>
                </select>
              </PropRow>

              <PropRow label={tr("FontStyle")}>
                <select className="prop-input" value={map.style.fontStyle ?? "normal"}
                  onChange={(e) => setFontStyle(e.target.value)}>
                  <option value="normal">Normal</option>
                  <option value="italic">Italic</option>
                </select>
              </PropRow>

              <PropRow label={tr("Case")}>
                <select className="prop-input" value={map.style.textTransform ?? "none"}
                  onChange={(e) => setTextTransform(e.target.value)}>
                  <option value="none">None</option>
                  <option value="uppercase">UPPERCASE</option>
                  <option value="lowercase">lowercase</option>
                </select>
              </PropRow>

              <PropRow label={tr("Tracking")}>
                <input type="number" className="prop-input" min={-2} max={8} step={0.5}
                  value={map.style.letterSpacing ?? 0}
                  onChange={(e) => setLetterSpacing(Number(e.target.value) || 0)} />
              </PropRow>

              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ width: "100%" }}
                  onClick={avoidLabelOverlaps}
                >
                  <SparklesIcon /> {tr("AutoResolveOverlaps")}
                </button>
              </div>
            </CollapsibleSection>

            <CollapsibleSection sectionId="map-features" title={tr("TransitDiagramFeatures")} defaultOpen={true}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--text-12)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={showLabels}
                    onChange={toggleLabels}
                  />
                  <span>{tr("ToggleLabels")}</span>
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--text-12)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={bilingualLabels}
                    onChange={toggleBilingual}
                  />
                  <span>{tr("BilingualLabels")}</span>
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--text-12)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={showTransferBadges}
                    onChange={toggleTransferBadges}
                  />
                  <span>{tr("TransferRouteBadges")}</span>
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--text-12)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={showDPad}
                    onChange={toggleDPad}
                  />
                  <span>{tr("CanvasDPadController")}</span>
                </label>
              </div>
            </CollapsibleSection>
          </>
        )}

        {tab === "align" && (
          <CollapsibleSection sectionId="align-tools" title={tr("AlignmentTools")} defaultOpen={true}>
            <div style={{ fontSize: "var(--text-11)", color: "var(--color-text-secondary)", marginBottom: 10 }}>
              {tr("AlignmentDesc")}
            </div>
            <div className="align-selection-summary" data-align-count={selectedStationIds.length}>
              {selectedStationIds.length >= 2
                ? tr("SelectedStationsCount").replace("{count}", String(selectedStationIds.length))
                : tr("AlignSelectMore")}
            </div>
            <div className="align-button-grid" role="group" aria-label={tr("AlignmentTools")}>
              {alignOptions.map(({ edge, label, icon }) => (
                <button
                  key={edge}
                  type="button"
                  className="btn btn-tool"
                  data-align={edge}
                  title={label}
                  disabled={selectedStationIds.length === 0 && !station}
                  onClick={() => handleAlign(edge)}
                >
                  {icon} {label}
                </button>
              ))}
            </div>

            <div className="align-distribute-heading">{tr("Distribute")}</div>
            <div className="align-distribute-grid" role="group" aria-label={tr("Distribute")}>
              <button
                type="button"
                className="btn btn-tool btn-sm"
                data-distribute="x"
                disabled={selectedStationIds.length < 3}
                title={tr("DistributeHorizontalHint")}
                onClick={() => distributeSelectedStations("x")}
              >
                <DistributeHorizontalIcon /> {tr("DistributeHorizontal")}
              </button>
              <button
                type="button"
                className="btn btn-tool btn-sm"
                data-distribute="y"
                disabled={selectedStationIds.length < 3}
                title={tr("DistributeVerticalHint")}
                onClick={() => distributeSelectedStations("y")}
              >
                <DistributeVerticalIcon /> {tr("DistributeVertical")}
              </button>
            </div>

            <div className="align-tips">
              <p>{tr("ShiftKeyTip")}</p>
              <p>{tr("SmartGuidesHint")}</p>
            </div>
          </CollapsibleSection>
        )}
      </div>
    </aside>
  );
}
