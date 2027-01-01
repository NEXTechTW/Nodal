import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  anchorBaseline,
  chainPointsWithMeta,
  computeParallelOffsets,
  findJourney,
  lineChains,
  displayName,
  roundedSvgPath,
  snapPositionsToGuides,
  stationLabelLines,
  type Line,
  type Station,
  type StationLabelLine,
  type StationMove,
  type StationSymbol,
  type Vec2,
} from "@nodal/core";
import { useEditor } from "../store/useEditor.js";
import { StationSymbolArtwork } from "./StationSymbolArtwork.js";
import { JourneyPlanner } from "./JourneyPlanner.js";
import { t } from "../i18n.js";
import { TRANSIT_PALETTE } from "../palette.js";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu.js";
import {
  AddStationIcon,
  AlignBottomIcon,
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  AlignTopIcon,
  CloseIcon,
  CompassIcon,
  ConnectIcon,
  CopyIcon,
  DistributeHorizontalIcon,
  DistributeVerticalIcon,
  DuplicateIcon,
  EyeIcon,
  EyeOffIcon,
  GridIcon,
  MapIcon,
  PaletteIcon,
  PasteIcon,
  RouteIcon,
  RulersIcon,
  SnapIcon,
  SparklesIcon,
  TrashIcon,
  UndoIcon,
  RedoIcon,
} from "./Icons.js";

interface DragState {
  kind: "pan" | "move" | "move-label" | "connect" | "marquee" | "none";
  startClient: Vec2;
  startViewport: { x: number; y: number };
  stationId: string | null;
  labelId?: string | null;
  startStationPos: Vec2 | null;
  currentMap: Vec2 | null;
  moved: boolean;
  dragIds?: string[];
  startPositions?: Record<string, Vec2>;
  currentPositions?: Record<string, Vec2>;
  marqueeStart?: Vec2;
  marqueeAdditive?: boolean;
  baseSelection?: string[];
  pointerId?: number | null;
}

const RULER_SIZE = 16;

function emptyDrag(): DragState {
  return {
    kind: "none",
    startClient: { x: 0, y: 0 },
    startViewport: { x: 0, y: 0 },
    stationId: null,
    startStationPos: null,
    currentMap: null,
    moved: false,
  };
}

function toMapCoords(client: Vec2, rect: DOMRect, vp: { x: number; y: number; k: number }): Vec2 {
  return { x: (client.x - rect.left - vp.x) / vp.k, y: (client.y - rect.top - vp.y) / vp.k };
}

/** Mini-map navigator. */
const MiniMap = memo(function MiniMap({
  stations,
  lines,
  viewport,
  setViewport,
  canvasWidth,
  canvasHeight,
}: {
  stations: ReturnType<typeof useEditor.getState>["map"]["stations"];
  lines: ReturnType<typeof useEditor.getState>["map"]["lines"];
  viewport: { x: number; y: number; k: number };
  setViewport: (v: Partial<{ x: number; y: number; k: number }>) => void;
  canvasWidth: number;
  canvasHeight: number;
}) {
  const toggleMiniMap = useEditor((s) => s.toggleMiniMap);
  const hiddenLineIds = useEditor((s) => s.hiddenLineIds);
  const stationList = Object.values(stations);

  // Derive bounding box
  let minX = -400, minY = -300, maxX = 400, maxY = 300;
  if (stationList.length > 0) {
    minX = Math.min(...stationList.map((s) => s.position.x)) - 100;
    minY = Math.min(...stationList.map((s) => s.position.y)) - 100;
    maxX = Math.max(...stationList.map((s) => s.position.x)) + 100;
    maxY = Math.max(...stationList.map((s) => s.position.y)) + 100;
  }
  const mapW = Math.max(200, maxX - minX);
  const mapH = Math.max(140, maxY - minY);

  // Viewport rect in map coordinates
  const vw = canvasWidth;
  const vh = canvasHeight;
  const vpMapX = -viewport.x / viewport.k;
  const vpMapY = -viewport.y / viewport.k;
  const vpMapW = vw / viewport.k;
  const vpMapH = vh / viewport.k;

  const onMiniMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    // The SVG uses the default preserveAspectRatio="xMidYMid meet": content
    // is scaled uniformly and centered, not stretched edge to edge.
    const scale = Math.min(rect.width / mapW, rect.height / mapH);
    const offsetX = (rect.width - mapW * scale) / 2;
    const offsetY = (rect.height - mapH * scale) / 2;
    const targetMapX = minX + (e.clientX - rect.left - offsetX) / scale;
    const targetMapY = minY + (e.clientY - rect.top - offsetY) / scale;
    setViewport({
      x: vw / 2 - targetMapX * viewport.k,
      y: vh / 2 - targetMapY * viewport.k,
    });
  };

  return (
    <div className="mini-map" role="region" aria-label="Navigator Overview">
      <div className="mini-map-header">
        <span>Navigator</span>
        <button
          type="button"
          className="btn btn-tool"
          style={{ width: 16, height: 16, padding: 0 }}
          onClick={toggleMiniMap}
          aria-label="Close Navigator"
        >
          <CloseIcon />
        </button>
      </div>
      <svg
        className="mini-map-svg"
        viewBox={`${minX} ${minY} ${mapW} ${mapH}`}
        onClick={onMiniMapClick}
      >
        {/* Simplified lines */}
        {Object.values(lines).filter((l) => !hiddenLineIds[l.id]).map((l) =>
          l.segments.map((s, idx) => {
            const a = stations[s.from];
            const b = stations[s.to];
            if (!a || !b) return null;
            return (
              <line
                key={`${l.id}-${idx}`}
                x1={a.position.x}
                y1={a.position.y}
                x2={b.position.x}
                y2={b.position.y}
                stroke={l.color}
                strokeWidth={5}
                strokeLinecap="round"
              />
            );
          })
        )}
        {/* Simplified station dots */}
        {stationList.map((s) => (
          <circle
            key={s.id}
            cx={s.position.x}
            cy={s.position.y}
            r={5}
            fill="#ffffff"
            stroke="#1e1e1e"
            strokeWidth={1.5}
          />
        ))}
        {/* Viewport frame box */}
        <rect
          x={vpMapX}
          y={vpMapY}
          width={vpMapW}
          height={vpMapH}
          fill="rgba(55, 138, 221, 0.15)"
          stroke="var(--color-accent)"
          strokeWidth={Math.max(2, mapW / 80)}
        />
      </svg>
    </div>
  );
});

const EMPTY_LABELS: StationLabelLine[] = [];
const EMPTY_LINES: Line[] = [];

type StationTextStyle = {
  fontFamily: string;
  fontWeight: number;
  fontStyle: string;
  letterSpacing: number;
  labelColor: string;
  textTransform: string;
};

/** One station marker. Memoized so dragging one station leaves the rest alone. */
const StationMarker = memo(function StationMarker({
  station,
  pos,
  radius,
  stroke,
  selected,
  hovered,
  connectTool,
  labels,
  lines,
  showTransferBadges,
  zoom,
  text,
  symbol,
  journeyDimmed,
  onMenu,
  onRename,
}: {
  station: Station;
  pos: Vec2;
  radius: number;
  stroke: string;
  selected: boolean;
  hovered: boolean;
  connectTool: boolean;
  labels: StationLabelLine[];
  lines: Line[];
  showTransferBadges: boolean;
  zoom: number;
  text: StationTextStyle;
  symbol: StationSymbol | undefined;
  journeyDimmed: boolean;
  onMenu: (id: string, e: React.MouseEvent) => void;
  onRename: (id: string) => void;
}) {
  const selectionExtent =
    (symbol ? radius * 2.5 : radius + (station.kind === "interchange" ? 7 : 2)) + 5 / zoom;
  const handleSize = 4 / zoom;
  const sw = 2.5;

  return (
    <g
      transform={`translate(${pos.x} ${pos.y}) rotate(${station.rotation ?? 0})`}
      data-station={station.id}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onMenu(station.id, e);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onRename(station.id);
      }}
      opacity={journeyDimmed ? 0.28 : 1}
      style={{
        cursor: connectTool ? "crosshair" : "pointer",
        transition: "opacity 160ms ease",
      }}
    >
      {symbol ? <circle r={radius * 2.5} fill="transparent" /> : <circle r={radius + 5} fill="#ffffff" />}
      {/* Keep editor selection chrome separate from the map symbol. */}
      {hovered && !selected && (
        <circle
          r={selectionExtent}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      )}
      {selected && (
        <g className="station-selection" pointerEvents="none">
          <rect
            x={-selectionExtent}
            y={-selectionExtent}
            width={selectionExtent * 2}
            height={selectionExtent * 2}
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
          {[-1, 1].flatMap((x) => [-1, 1].map((y) => (
            <rect
              key={`${x}-${y}`}
              x={x * selectionExtent - handleSize / 2}
              y={y * selectionExtent - handleSize / 2}
              width={handleSize}
              height={handleSize}
              fill="var(--color-bg-surface)"
              vectorEffect="non-scaling-stroke"
            />
          )))}
        </g>
      )}

      {symbol ? <g className="station-custom-artwork" transform={`scale(${radius / 12})`} color={stroke}><StationSymbolArtwork symbol={symbol} /></g> : station.kind === "interchange" ? (
        <>
          <circle r={radius + 6} fill="none" stroke={stroke} strokeWidth={2} />
          <circle r={radius} fill="#ffffff" stroke={stroke} strokeWidth={sw} />
        </>
      ) : station.kind === "terminus" ? (
        <rect
          x={-radius}
          y={-radius}
          width={radius * 2}
          height={radius * 2}
          rx={2}
          fill="#ffffff"
          stroke={stroke}
          strokeWidth={sw}
        />
      ) : (
        <circle r={radius} fill="#ffffff" stroke={stroke} strokeWidth={sw} />
      )}

      {/* Station Label & Bilingual Support */}
      {labels.map((line, lineIndex) => {
        const raw = line.text;
        const label =
          text.textTransform === "uppercase"
            ? raw.toUpperCase()
            : text.textTransform === "lowercase"
              ? raw.toLowerCase()
              : raw;
        return (
          <text
            key={lineIndex}
            x={line.x}
            y={line.y}
            textAnchor={line.textAnchor}
            dominantBaseline={anchorBaseline(station.labelAnchor)}
            fontFamily={text.fontFamily}
            fontSize={line.fontSize}
            fontWeight={lineIndex === 0 ? text.fontWeight : 400}
            fontStyle={text.fontStyle}
            letterSpacing={text.letterSpacing}
            style={{
              pointerEvents: "none",
              fill: lineIndex === 1 ? "var(--color-text-secondary)" : text.labelColor,
            }}
          >
            {label}
          </text>
        );
      })}

      {/* Transfer Line Bullet Badges (RMP / Real Metro Style) */}
      {showTransferBadges && lines.length > 0 && (lines.length >= 2 || station.kind === "interchange") && (() => {
        const badgeY = radius + 10 + (station.labelAnchor.includes("S") ? 18 : 0);
        const badgeW = 16;
        const totalW = lines.length * (badgeW + 3) - 3;
        const startX = -totalW / 2;

        return (
          <g transform={`translate(0, ${badgeY})`} style={{ pointerEvents: "none" }}>
            {lines.map((l, lIdx) => {
              const bx = startX + lIdx * (badgeW + 3);
              const code = (displayName(l.name, "L")).slice(0, 2).toUpperCase();
              return (
                <g key={l.id} transform={`translate(${bx}, 0)`}>
                  <rect x={0} y={0} width={badgeW} height={11} rx={3} fill={l.color} />
                  <text
                    x={badgeW / 2}
                    y={8.5}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={7.5}
                    fontFamily="var(--font-mono)"
                    fontWeight={700}
                  >
                    {code}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })()}
    </g>
  );
});

/** RMP-style floating canvas navigation & action D-Pad controller */
function DPadController({
  panBy,
  zoomFit,
  selectedStationId,
  deleteSelectedStation,
  duplicateSelection,
}: {
  panBy: (dx: number, dy: number) => void;
  zoomFit: () => void;
  selectedStationId: string | null;
  deleteSelectedStation: () => void;
  duplicateSelection: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const step = 80;

  if (collapsed) {
    return (
      <button
        type="button"
        className="dpad-toggle-btn"
        onClick={() => setCollapsed(false)}
        title="Show Canvas Controller"
        aria-label="Show Canvas Controller"
      >
        <CompassIcon />
      </button>
    );
  }

  return (
    <div className="dpad-wrap" role="region" aria-label="Canvas Controller">
      <div className="dpad-cross">
        <button
          type="button"
          className="dpad-btn dpad-up"
          onClick={() => panBy(0, step)}
          title="Pan Up"
          aria-label="Pan Up"
        >
          ▲
        </button>
        <button
          type="button"
          className="dpad-btn dpad-left"
          onClick={() => panBy(step, 0)}
          title="Pan Left"
          aria-label="Pan Left"
        >
          ◀
        </button>
        <button
          type="button"
          className="dpad-btn dpad-center"
          onClick={zoomFit}
          title="Fit Canvas View (F)"
          aria-label="Fit Canvas View"
        >
          ●
        </button>
        <button
          type="button"
          className="dpad-btn dpad-right"
          onClick={() => panBy(-step, 0)}
          title="Pan Right"
          aria-label="Pan Right"
        >
          ▶
        </button>
        <button
          type="button"
          className="dpad-btn dpad-down"
          onClick={() => panBy(0, -step)}
          title="Pan Down"
          aria-label="Pan Down"
        >
          ▼
        </button>
      </div>

      <div className="dpad-actions">
        <button
          type="button"
          className="dpad-action-btn"
          disabled={!selectedStationId}
          onClick={duplicateSelection}
          title="Duplicate Station (Ctrl+D)"
        >
          <DuplicateIcon />
        </button>
        <button
          type="button"
          className="dpad-action-btn dpad-delete"
          disabled={!selectedStationId}
          onClick={deleteSelectedStation}
          title="Delete Station"
        >
          <TrashIcon />
        </button>
        <button
          type="button"
          className="dpad-action-btn"
          onClick={() => setCollapsed(true)}
          title="Minimize Controller"
        >
          ×
        </button>
      </div>
    </div>
  );
}

export function Canvas() {
  const map = useEditor((s) => s.map);
  const tool = useEditor((s) => s.tool);
  const viewport = useEditor((s) => s.viewport);
  const setViewport = useEditor((s) => s.setViewport);
  const selectedStationId = useEditor((s) => s.selectedStationId);
  const selectedStationIds = useEditor((s) => s.selectedStationIds);
  const selectedLabelId = useEditor((s) => s.selectedLabelId);
  const selectLabel = useEditor((s) => s.selectLabel);
  const moveLabel = useEditor((s) => s.moveLabel);
  const activeLineId = useEditor((s) => s.activeLineId);
  const addStation = useEditor((s) => s.addStation);
  const moveStations = useEditor((s) => s.moveStations);
  const selectStation = useEditor((s) => s.selectStation);
  const toggleStationSelection = useEditor((s) => s.toggleStationSelection);
  const selectStations = useEditor((s) => s.selectStations);
  const duplicateSelectedStations = useEditor((s) => s.duplicateSelectedStations);
  const alignSelectedStations = useEditor((s) => s.alignSelectedStations);
  const distributeSelectedStations = useEditor((s) => s.distributeSelectedStations);
  const connectStations = useEditor((s) => s.connectStations);
  const setTool = useEditor((s) => s.setTool);
  const setToast = useEditor((s) => s.setToast);
  const showGrid = useEditor((s) => s.showGrid);
  const snapToGrid = useEditor((s) => s.snapToGrid);
  const showRulers = useEditor((s) => s.showRulers);
  const showMiniMap = useEditor((s) => s.showMiniMap);
  const toggleGrid = useEditor((s) => s.toggleGrid);
  const toggleSnap = useEditor((s) => s.toggleSnap);
  const toggleRulers = useEditor((s) => s.toggleRulers);
  const setShortcutsOpen = useEditor((s) => s.setShortcutsOpen);
  const zoomFit = useEditor((s) => s.zoomFit);
  const zoomIn = useEditor((s) => s.zoomIn);
  const zoomOut = useEditor((s) => s.zoomOut);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const setCursorPos = useEditor((s) => s.setCursorPos);
  const hiddenLineIds = useEditor((s) => s.hiddenLineIds);
  const measureFrom = useEditor((s) => s.measureFrom);
  const measureTo = useEditor((s) => s.measureTo);
  const journeyOpen = useEditor((s) => s.journeyOpen);
  const journeyFrom = useEditor((s) => s.journeyFrom);
  const journeyTo = useEditor((s) => s.journeyTo);
  const planJourneyFrom = useEditor((s) => s.planJourneyFrom);
  const planJourneyTo = useEditor((s) => s.planJourneyTo);
  const bilingualLabels = useEditor((s) => s.bilingualLabels);
  const showLabels = useEditor((s) => s.showLabels);
  const toggleLabels = useEditor((s) => s.toggleLabels);
  const showTransferBadges = useEditor((s) => s.showTransferBadges);
  const showDPad = useEditor((s) => s.showDPad);
  const panBy = useEditor((s) => s.panBy);
  const copyStationAttrs = useEditor((s) => s.copyStationAttrs);
  const pasteStationAttrs = useEditor((s) => s.pasteStationAttrs);
  const autoEnglishName = useEditor((s) => s.autoEnglishName);
  const copiedStationAttrs = useEditor((s) => s.copiedStationAttrs);
  const deleteSelectedStation = useEditor((s) => s.deleteSelectedStation);
  const selectedLineId = useEditor((s) => s.selectedLineId);
  const selectLine = useEditor((s) => s.selectLine);
  const setActiveLine = useEditor((s) => s.setActiveLine);
  const setLineColor = useEditor((s) => s.setLineColor);
  const setLineWidth = useEditor((s) => s.setLineWidth);
  const setLineStyle = useEditor((s) => s.setLineStyle);
  const deleteLine = useEditor((s) => s.deleteLine);
  const toggleLineVisibility = useEditor((s) => s.toggleLineVisibility);
  const toggleMiniMap = useEditor((s) => s.toggleMiniMap);
  const toggleBilingual = useEditor((s) => s.toggleBilingual);
  const avoidLabelOverlaps = useEditor((s) => s.avoidLabelOverlaps);
  const canUndo = useEditor((s) => s.stack.canUndo);
  const canRedo = useEditor((s) => s.stack.canRedo);
  const uiLang = useEditor((s) => s.uiLang);
  const tr = (key: string) => t(uiLang, key);

  type CanvasMenu =
    | { kind: "station"; id: string; x: number; y: number }
    | { kind: "line"; id: string; x: number; y: number }
    | { kind: "canvas"; x: number; y: number; point: Vec2 };

  const [menu, setMenu] = useState<CanvasMenu | null>(null);
  const menuRef = useRef<CanvasMenu | null>(null);
  menuRef.current = menu;

  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRect = useRef<DOMRect | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 600 });
  const dragRef = useRef<DragState>(emptyDrag());

  const [connectPreview, setConnectPreview] = useState<Vec2 | null>(null);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [dragStationPos, setDragStationPos] = useState<Record<string, Vec2>>({});
  const [dragLabelPos, setDragLabelPos] = useState<Record<string, Vec2>>({});
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const [marqueeRect, setMarqueeRect] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [shiftDown, setShiftDown] = useState(false);
  const [hoverStation, setHoverStation] = useState<string | null>(null);
  const [cursorScreen, setCursorScreen] = useState<Vec2>({ x: 0, y: 0 });

  const cancelDrag = useCallback(() => {
    dragRef.current = emptyDrag();
    setDragStationPos({});
    setDragLabelPos({});
    setGuides({ x: null, y: null });
    setMarqueeRect(null);
    setConnectPreview(null);
  }, []);

  const stationCount = Object.keys(map.stations).length;
  const selectedStationSet = useMemo(() => new Set(selectedStationIds), [selectedStationIds]);

  // Geometry only changes when the map or corner radius changes, so keep it
  // out of the pointer-move hot path. Corner radius lives in map.style, the
  // same value the export uses.
  const cornerRadius = map.style.cornerRadius;
  const parallel = useMemo(() => computeParallelOffsets(map).bySegment, [map]);
  // While dragging, overlay the live position so lines follow the station
  // instead of detaching until pointer-up commits the move.
  const effectiveMap = useMemo(() => {
    const entries = Object.entries(dragStationPos);
    if (!entries.length) return map;
    const stations = { ...map.stations };
    for (const [id, position] of entries) {
      if (stations[id]) stations[id] = { ...stations[id], position };
    }
    return { ...map, stations };
  }, [map, dragStationPos]);
  const selectionBounds = useMemo(() => {
    if (selectedStationIds.length < 2) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const id of selectedStationIds) {
      const station = effectiveMap.stations[id];
      if (!station) continue;
      minX = Math.min(minX, station.position.x);
      minY = Math.min(minY, station.position.y);
      maxX = Math.max(maxX, station.position.x);
      maxY = Math.max(maxY, station.position.y);
    }
    if (!Number.isFinite(minX)) return null;
    const pad = map.style.stationRadius + 14;
    return {
      x: minX - pad,
      y: minY - pad,
      width: maxX - minX + pad * 2,
      height: maxY - minY + pad * 2,
    };
  }, [effectiveMap, selectedStationIds, map.style.stationRadius]);
  const linePaths = useMemo(() => {
    const paths: Record<string, string[]> = {};
    for (const line of Object.values(effectiveMap.lines)) {
      paths[line.id] = lineChains(effectiveMap, line.id)
        .map((chain) => {
          const { points, stationIndices } = chainPointsWithMeta(effectiveMap, chain, line.id, parallel, { octilinear: true });
          return points.length < 2 ? null : roundedSvgPath(points, cornerRadius, stationIndices);
        })
        .filter((d): d is string => Boolean(d));
    }
    return paths;
  }, [effectiveMap, cornerRadius, parallel]);

  // Journey preview: route only depends on the live map topology and endpoints.
  const activeJourneyFrom = journeyFrom && map.stations[journeyFrom] ? journeyFrom : null;
  const activeJourneyTo = journeyTo && map.stations[journeyTo] ? journeyTo : null;
  const journeyResult = useMemo(() => {
    if (!journeyOpen || !activeJourneyFrom || !activeJourneyTo) return null;
    return findJourney(map, activeJourneyFrom, activeJourneyTo);
  }, [journeyOpen, activeJourneyFrom, activeJourneyTo, map]);
  const journeyActive = Boolean(journeyResult?.found && journeyResult.legs.length > 0);
  const journeyLineIds = useMemo(() => {
    const ids = new Set<string>();
    if (journeyResult?.found) {
      for (const leg of journeyResult.legs) {
        if (leg.kind === "ride") ids.add(leg.lineId);
      }
    }
    return ids;
  }, [journeyResult]);
  const journeyStationIds = useMemo(
    () => new Set(journeyResult?.found ? journeyResult.stations : []),
    [journeyResult],
  );
  // Routed geometry for the legs actually ridden, sliced from the same chains
  // used to draw the lines so the glow and flow sit exactly on the track.
  const journeyPaths = useMemo(() => {
    if (!journeyActive || !journeyResult) return [];
    const chainCache = new Map<
      string,
      { chain: string[]; points: Vec2[]; stationPoints: number[] }[]
    >();
    const getChains = (lineId: string) => {
      let cached = chainCache.get(lineId);
      if (!cached) {
        const line = effectiveMap.lines[lineId];
        cached = line
          ? lineChains(effectiveMap, lineId).map((chain) => {
              const geo = chainPointsWithMeta(effectiveMap, chain, lineId, parallel, { octilinear: true });
              const stationPoints = [...geo.stationIndices];
              const intact =
                chain.every((id) => Boolean(effectiveMap.stations[id])) &&
                stationPoints.length === chain.length;
              return { chain, points: geo.points, stationPoints: intact ? stationPoints : [] };
            })
          : [];
        chainCache.set(lineId, cached);
      }
      return cached;
    };
    const out: { key: string; lineId: string; color: string; width: number; d: string }[] = [];
    let piece = 0;
    for (const leg of journeyResult.legs) {
      if (leg.kind !== "ride") continue;
      const line = effectiveMap.lines[leg.lineId];
      if (!line) continue;
      const chains = getChains(leg.lineId);
      const width = line.width ?? 10;
      for (let i = 0; i < leg.stations.length - 1; i++) {
        const u = leg.stations[i]!;
        const v = leg.stations[i + 1]!;
        for (const entry of chains) {
          if (entry.stationPoints.length === 0) continue;
          const iu = entry.chain.indexOf(u);
          const iv = entry.chain.indexOf(v);
          if (iu < 0 || iv < 0 || Math.abs(iu - iv) !== 1) continue;
          const a = entry.stationPoints[Math.min(iu, iv)];
          const b = entry.stationPoints[Math.max(iu, iv)];
          if (a === undefined || b === undefined || b <= a) break;
          const slice = entry.points.slice(a, b + 1);
          if (slice.length < 2) break;
          const d = roundedSvgPath(slice, cornerRadius);
          if (d) out.push({ key: `${leg.lineId}-${i}-${piece++}`, lineId: leg.lineId, color: line.color, width, d });
          break;
        }
      }
    }
    return out;
  }, [journeyActive, journeyResult, effectiveMap, parallel, cornerRadius]);

  // One pass over the lines keeps the per-station lookups out of the render.
  const stationIndex = useMemo(() => {
    const colors: Record<string, string> = {};
    const visibleLines: Record<string, Line[]> = {};
    for (const line of Object.values(map.lines)) {
      const touched = new Set<string>();
      for (const seg of line.segments) {
        touched.add(seg.from);
        touched.add(seg.to);
      }
      for (const id of touched) {
        colors[id] ??= line.color;
        if (!hiddenLineIds[line.id]) (visibleLines[id] ??= []).push(line);
      }
    }
    return { colors, visibleLines };
  }, [map, hiddenLineIds]);

  // Label geometry is stored relative to the station so dragging only moves
  // the station group.
  const stationLabels = useMemo(() => {
    const labels: Record<string, StationLabelLine[]> = {};
    for (const station of Object.values(map.stations)) {
      labels[station.id] = stationLabelLines(station, map, station.labelAnchor, bilingualLabels).map(
        (line) => ({
          ...line,
          x: line.x - station.position.x,
          y: line.y - station.position.y,
        }),
      );
    }
    return labels;
  }, [map, bilingualLabels]);

  const stationTextStyle = useMemo<StationTextStyle>(
    () => ({
      fontFamily: map.style.fontFamily ?? "Noto Sans, sans-serif",
      fontWeight: map.style.fontWeight ?? 500,
      fontStyle: map.style.fontStyle ?? "normal",
      letterSpacing: map.style.letterSpacing ?? 0,
      labelColor: map.style.labelColor ?? "#000000",
      textTransform: map.style.textTransform ?? "none",
    }),
    [map.style],
  );

  // Global Keyboard Shortcuts (Nodal Standards: V, A, C, H, F, Ctrl+Z, Ctrl+D, Ctrl+', Ctrl+;, etc.)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.defaultPrevented) return;
      if (useEditor.getState().shortcutsOpen) return;
      if (menuRef.current) return;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      // Space activates focused buttons, links, tabs and menu items. Never
      // steal it for temporary pan while one of those has focus.
      if (
        e.key === " " &&
        target?.closest?.(`button, a, [role='button'], [role='menuitem'], [role='tab'], summary`)
      ) {
        return;
      }

      const k = e.key.toLowerCase();
      const ctrlOrCmd = e.ctrlKey || e.metaKey;

      if (ctrlOrCmd) {
        if (k === "z") {
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
          return;
        }
        if (k === "y") {
          e.preventDefault();
          redo();
          return;
        }
        if (k === "a") {
          e.preventDefault();
          useEditor.getState().selectAllStations();
          return;
        }
        if (k === "d") {
          e.preventDefault();
          const s = useEditor.getState();
          if (s.selectedStationIds.length > 0 || s.selectedStationId) s.duplicateSelectedStations();
          else if (s.selectedLabelId) s.duplicateLabel(s.selectedLabelId);
          return;
        }
        if (k === "'") {
          e.preventDefault();
          toggleGrid();
          return;
        }
        if (k === ";") {
          e.preventDefault();
          toggleSnap();
          return;
        }
        if (k === "r") {
          e.preventDefault();
          toggleRulers();
          return;
        }
        if (k === "=" || k === "+") {
          e.preventDefault();
          zoomIn();
          return;
        }
        if (k === "-") {
          e.preventDefault();
          zoomOut();
          return;
        }
        // Unhandled Ctrl/Cmd combos (Ctrl+C/V/A/F...) belong to the browser
        // or OS; never fall through into the single-letter tool shortcuts.
        return;
      }

      if (k === "v") setTool("select");
      else if (k === "a") setTool("add-station");
      else if (k === "c") setTool("connect");
      else if (k === "h") setTool("pan");
      else if (k === "m") setTool("measure");
      else if (k === "t") setTool("label");
      else if (k === "l") toggleLabels();
      else if (["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        const s = useEditor.getState();
        const step = e.shiftKey ? 20 : 5;
        const dx = k === "arrowleft" ? -step : k === "arrowright" ? step : 0;
        const dy = k === "arrowup" ? -step : k === "arrowdown" ? step : 0;
        const stationIds = s.selectedStationIds.length
          ? s.selectedStationIds
          : s.selectedStationId
            ? [s.selectedStationId]
            : [];
        if (stationIds.some((id) => Boolean(s.map.stations[id]))) {
          s.nudgeSelectedStations(dx, dy);
          e.preventDefault();
        } else if (s.selectedLabelId) {
          const lb = s.map.labels[s.selectedLabelId];
          if (lb) {
            s.moveLabel(s.selectedLabelId, { x: lb.position.x + dx, y: lb.position.y + dy });
            e.preventDefault();
          }
        }
      }
      else if (k === "f") zoomFit();
      else if (k === "j") {
        const s = useEditor.getState();
        if (s.journeyOpen) s.closeJourney();
        else s.openJourney();
      }
      else if (k === "?" || e.key === "F1") {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (k === "delete" || k === "backspace") {
        const s = useEditor.getState();
        if (s.selectedStationIds.length > 0 || s.selectedStationId) s.deleteSelectedStation();
        else if (s.selectedLabelId) s.deleteSelectedLabel();
      } else if (k === "escape") {
        selectStation(null);
        selectLabel(null);
        useEditor.getState().selectLine(null);
        setConnectFrom(null);
        useEditor.getState().setMeasurePoints(null, null);
        if (useEditor.getState().journeyOpen) useEditor.getState().closeJourney();
        // Cancel everything in flight: a station/connect drag must not
        // continue (or commit on pointer-up) after Escape.
        cancelDrag();
      } else if (e.key === " ") {
        setSpaceDown(true);
        e.preventDefault();
      } else if (e.key === "Shift") {
        setShiftDown(true);
      }
    };

    const onUp = (e: KeyboardEvent) => {
      if (e.key === " ") setSpaceDown(false);
      if (e.key === "Shift") setShiftDown(false);
    };
    // If the window loses focus mid-press, the keyup may never arrive here;
    // clear the stuck modifier instead of staying in pan/axis-lock forever.
    const onBlur = () => {
      setSpaceDown(false);
      setShiftDown(false);
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onBlur);
    };
  }, [setTool, selectStation, selectLabel, undo, redo, toggleGrid, toggleSnap, toggleRulers, toggleLabels, zoomFit, zoomIn, zoomOut, setShortcutsOpen, cancelDrag]);

  // Leaving the connect tool drops any armed start station.
  useEffect(() => {
    if (tool !== "connect") {
      setConnectFrom(null);
      setConnectPreview(null);
    }
  }, [tool]);

  // A deleted station cannot stay armed as the start of a connection.
  useEffect(() => {
    if (connectFrom && !map.stations[connectFrom]) {
      setConnectFrom(null);
      setConnectPreview(null);
    }
  }, [connectFrom, map.stations]);

  // Losing focus or hiding the window mid-drag must not leave a stuck drag.
  useEffect(() => {
    const onBlur = () => cancelDrag();
    const onVisibility = () => {
      if (document.hidden) cancelDrag();
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [cancelDrag]);

  // Cache the canvas rect so pointer moves do not force a layout read.
  const measureCanvas = useCallback(() => {
    const rect = svgRef.current?.getBoundingClientRect() ?? null;
    canvasRect.current = rect;
    if (rect) {
      setCanvasSize((prev) =>
        prev.width === rect.width && prev.height === rect.height
          ? prev
          : { width: rect.width, height: rect.height },
      );
    }
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    measureCanvas();
    const observer = new ResizeObserver(measureCanvas);
    observer.observe(svg);
    window.addEventListener("resize", measureCanvas);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measureCanvas);
    };
  }, [measureCanvas]);

  const getRectMap = useCallback(
    (client: Vec2): Vec2 => {
      const rect = canvasRect.current ?? svgRef.current?.getBoundingClientRect();
      return rect ? toMapCoords(client, rect, viewport) : client;
    },
    [viewport],
  );

  const openStationMenu = useCallback((id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const state = useEditor.getState();
    if (!state.selectedStationIds.includes(id)) state.selectStation(id);
    setMenu({ kind: "station", id, x: e.clientX, y: e.clientY });
  }, []);

  const renameStationFromCanvas = useCallback((id: string) => {
    const state = useEditor.getState();
    state.selectStation(id);
    state.setPropertiesTab("props");
    state.setSectionOpen("station-identity", true);
    setTimeout(() => {
      const input = document.getElementById("nodal-station-name-input") as HTMLInputElement | null;
      if (input) {
        input.focus();
        input.select();
      }
    }, 30);
  }, []);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 2) return;
    measureCanvas();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const client = { x: e.clientX, y: e.clientY };
    const mapPt = getRectMap(client);

    // Station hit test
    const hit = hitStation(mapPt, map.stations, 16 / viewport.k, map.style.stationRadius * 2.5);
    const effectivePan = tool === "pan" || spaceDown || e.button === 1;

    // Measure and Label act on the clicked point itself, even on a station.
    if (tool === "measure" && !effectivePan) {
      const s = useEditor.getState();
      if (!s.measureFrom || s.measureTo) {
        s.setMeasurePoints(mapPt, null);
      } else {
        s.setMeasurePoints(s.measureFrom, mapPt);
        const d = Math.hypot(mapPt.x - s.measureFrom.x, mapPt.y - s.measureFrom.y);
        s.setToast(`${d.toFixed(0)} units`);
      }
      return;
    }

    if (tool === "label" && !effectivePan) {
      const snapped = snapToGrid ? gridSnap(mapPt, map.style.gridStep / 2) : mapPt;
      useEditor.getState().addStandaloneLabel(snapped, "New text");
      useEditor.getState().setSectionOpen("label-content", true);
      setTool("select");
      setTimeout(() => {
        const ta = document.getElementById("nodal-label-text-input") as HTMLTextAreaElement | null;
        if (ta) {
          ta.focus();
          ta.select();
        }
      }, 30);
      return;
    }

    if (!effectivePan && hit && (tool === "select" || tool === "connect")) {
      if (tool === "connect") {
        if (!activeLineId) {
          setToast("Add or select a line first.");
          return;
        }
        // Click-click connecting: a previous click (or the station toolbar)
        // already chose the start station, so this click completes it.
        if (connectFrom && hit.id !== connectFrom) {
          connectStations(activeLineId, connectFrom, hit.id);
          setConnectFrom(null);
          return;
        }
        if (connectFrom && hit.id === connectFrom) {
          // Clicking the start station again cancels instead of moving it.
          setConnectFrom(null);
          return;
        }
        setConnectFrom(hit.id);
        dragRef.current = {
          kind: "connect",
          startClient: client,
          startViewport: { x: viewport.x, y: viewport.y },
          stationId: hit.id,
          startStationPos: null,
          currentMap: mapPt,
          moved: false,
          pointerId: e.pointerId,
        };
        return;
      }
      if (e.shiftKey) {
        toggleStationSelection(hit.id);
        return;
      }
      const state = useEditor.getState();
      const currentSelection = state.selectedStationIds.filter((id) => Boolean(map.stations[id]));
      const alreadySelected = currentSelection.includes(hit.id);
      const dragIds = alreadySelected ? currentSelection : [hit.id];
      if (!alreadySelected) selectStation(hit.id);
      const startPositions: Record<string, Vec2> = {};
      for (const id of dragIds) {
        const station = map.stations[id];
        if (station) startPositions[id] = { ...station.position };
      }
      if (!startPositions[hit.id]) return;
      const currentPositions: Record<string, Vec2> = {};
      for (const [id, position] of Object.entries(startPositions)) {
        currentPositions[id] = { ...position };
      }
      dragRef.current = {
        kind: "move",
        startClient: client,
        startViewport: { x: viewport.x, y: viewport.y },
        stationId: hit.id,
        startStationPos: { ...startPositions[hit.id]! },
        currentMap: mapPt,
        moved: false,
        dragIds,
        startPositions,
        currentPositions,
        pointerId: e.pointerId,
      };
      return;
    }

    if (tool === "add-station" && !effectivePan) {
      const pos = snapToGrid ? gridSnap(mapPt, map.style.gridStep) : mapPt;
      // addStation selects the new station; keep it selected so its settings
      // stay open instead of immediately clearing the selection.
      addStation(pos);
      return;
    }

    if (tool === "select" && !effectivePan) {
      dragRef.current = {
        kind: "marquee",
        startClient: client,
        startViewport: { x: viewport.x, y: viewport.y },
        stationId: null,
        startStationPos: null,
        currentMap: mapPt,
        moved: false,
        marqueeStart: { ...mapPt },
        marqueeAdditive: e.shiftKey,
        baseSelection: useEditor.getState().selectedStationIds,
        pointerId: e.pointerId,
      };
      return;
    }

    // Pan
    dragRef.current = {
      kind: "pan",
      startClient: client,
      startViewport: { x: viewport.x, y: viewport.y },
      stationId: null,
      startStationPos: null,
      currentMap: mapPt,
      moved: false,
      pointerId: e.pointerId,
    };
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const client = { x: e.clientX, y: e.clientY };
    const mapPt = getRectMap(client);
    const d = dragRef.current;
    if (d.kind !== "none" && d.pointerId != null && d.pointerId !== e.pointerId) return;

    const cursor = { x: Math.round(mapPt.x), y: Math.round(mapPt.y) };
    const previousCursor = useEditor.getState().cursorPos;
    if (
      !previousCursor ||
      previousCursor.x !== cursor.x ||
      previousCursor.y !== cursor.y
    ) {
      setCursorPos(cursor);
    }

    if (showRulers) {
      const rect = canvasRect.current ?? svgRef.current?.getBoundingClientRect();
      if (rect) {
        const next = {
          x: Math.max(0, client.x - rect.left - RULER_SIZE),
          y: Math.max(0, client.y - rect.top - RULER_SIZE),
        };
        setCursorScreen((prev) =>
          prev.x === next.x && prev.y === next.y ? prev : next,
        );
      }
    }

    const hit = hitStation(mapPt, map.stations, 16 / viewport.k, map.style.stationRadius * 2.5);
    setHoverStation((prev) => {
      const next = hit?.id ?? null;
      return prev === next ? prev : next;
    });

    if (d.kind === "pan") {
      const dx = client.x - d.startClient.x;
      const dy = client.y - d.startClient.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) {
        setViewport({ x: d.startViewport.x + dx, y: d.startViewport.y + dy });
        d.moved = true;
      }
    } else if (d.kind === "move" && d.stationId && d.startPositions) {
      if (!d.moved && Math.abs(client.x - d.startClient.x) + Math.abs(client.y - d.startClient.y) < 3) {
        return;
      }
      d.moved = true;
      let dxMap = (client.x - d.startClient.x) / viewport.k;
      let dyMap = (client.y - d.startClient.y) / viewport.k;

      // Shift lock: keep the larger drag axis, drop the other.
      if (shiftDown) {
        if (Math.abs(dxMap) > Math.abs(dyMap)) dyMap = 0;
        else dxMap = 0;
      }

      const anchorStart = d.startPositions[d.stationId];
      if (!anchorStart) return;
      if (snapToGrid) {
        const snapped = gridSnap(
          { x: anchorStart.x + dxMap, y: anchorStart.y + dyMap },
          map.style.gridStep / 2,
        );
        dxMap = snapped.x - anchorStart.x;
        dyMap = snapped.y - anchorStart.y;
      }

      const nextPositions: Record<string, Vec2> = {};
      for (const [id, start] of Object.entries(d.startPositions)) {
        nextPositions[id] = { x: start.x + dxMap, y: start.y + dyMap };
      }

      if (!snapToGrid) {
        const others = Object.values(map.stations)
          .filter((station) => !(station.id in d.startPositions!))
          .map((station) => station.position);
        const snap = snapPositionsToGuides(nextPositions, others, 6 / viewport.k);
        if (snap.dx !== 0 || snap.dy !== 0) {
          for (const id of Object.keys(nextPositions)) {
            const point = nextPositions[id]!;
            nextPositions[id] = { x: point.x + snap.dx, y: point.y + snap.dy };
          }
        }
        setGuides((prev) =>
          prev.x === snap.x && prev.y === snap.y ? prev : { x: snap.x, y: snap.y },
        );
      } else {
        setGuides((prev) => (prev.x === null && prev.y === null ? prev : { x: null, y: null }));
      }

      setDragStationPos(nextPositions);
      d.currentPositions = nextPositions;
      d.currentMap = nextPositions[d.stationId] ?? null;
    } else if (d.kind === "marquee" && d.marqueeStart) {
      if (!d.moved && Math.abs(client.x - d.startClient.x) + Math.abs(client.y - d.startClient.y) < 3) {
        return;
      }
      d.moved = true;
      d.currentMap = mapPt;
      setMarqueeRect({
        x: Math.min(d.marqueeStart.x, mapPt.x),
        y: Math.min(d.marqueeStart.y, mapPt.y),
        width: Math.abs(mapPt.x - d.marqueeStart.x),
        height: Math.abs(mapPt.y - d.marqueeStart.y),
      });
    } else if (d.kind === "move-label" && d.labelId && d.startStationPos) {
      if (!d.moved && Math.abs(client.x - d.startClient.x) + Math.abs(client.y - d.startClient.y) < 3) {
        return;
      }
      d.moved = true;
      let dxMap = (client.x - d.startClient.x) / viewport.k;
      let dyMap = (client.y - d.startClient.y) / viewport.k;
      if (shiftDown) {
        if (Math.abs(dxMap) > Math.abs(dyMap)) dyMap = 0;
        else dxMap = 0;
      }
      let pos = { x: d.startStationPos.x + dxMap, y: d.startStationPos.y + dyMap };
      if (snapToGrid) pos = gridSnap(pos, map.style.gridStep / 2);
      setDragLabelPos({ [d.labelId]: pos });
      d.currentMap = pos;
    } else if (d.kind === "connect" || (connectFrom && tool === "connect")) {
      if (Math.abs(client.x - d.startClient.x) + Math.abs(client.y - d.startClient.y) > 3) {
        d.moved = true;
      }
      setConnectPreview(mapPt);
    }
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (d.kind !== "none" && d.pointerId != null && d.pointerId !== e.pointerId) return;
    const client = { x: e.clientX, y: e.clientY };
    const mapPt = getRectMap(client);

    if (d.kind === "move" && d.stationId) {
      if (d.moved && d.currentPositions && d.startPositions) {
        const moves: StationMove[] = [];
        for (const [id, from] of Object.entries(d.startPositions)) {
          const to = d.currentPositions[id];
          if (!to) continue;
          if (to.x === from.x && to.y === from.y) continue;
          moves.push({ id, from: { ...from }, to: { ...to } });
        }
        if (moves.length > 0) moveStations(moves);
      } else if (!d.moved) {
        const state = useEditor.getState();
        // Clicking one member of a multi-selection narrows it to that station.
        if (state.selectedStationIds.length > 1) selectStation(d.stationId);
      }
      setDragStationPos({});
      setGuides({ x: null, y: null });
    } else if (d.kind === "marquee" && d.marqueeStart) {
      if (d.moved) {
        const minX = Math.min(d.marqueeStart.x, mapPt.x);
        const maxX = Math.max(d.marqueeStart.x, mapPt.x);
        const minY = Math.min(d.marqueeStart.y, mapPt.y);
        const maxY = Math.max(d.marqueeStart.y, mapPt.y);
        const hits = Object.values(map.stations)
          .filter(
            (station) =>
              station.position.x >= minX &&
              station.position.x <= maxX &&
              station.position.y >= minY &&
              station.position.y <= maxY,
          )
          .map((station) => station.id);
        if (d.marqueeAdditive) {
          selectStations([...new Set([...(d.baseSelection ?? []), ...hits])]);
        } else {
          selectStations(hits);
        }
      } else {
        selectStation(null);
      }
      setMarqueeRect(null);
    } else if (d.kind === "move-label" && d.labelId && d.currentMap) {
      if (d.moved) {
        const final = snapToGrid ? gridSnap(d.currentMap, map.style.gridStep / 2) : d.currentMap;
        moveLabel(d.labelId, final);
      }
      setDragLabelPos({});
      selectLabel(d.labelId);
    } else if (d.kind === "connect" && d.stationId && activeLineId) {
      const hit = hitStation(mapPt, map.stations, 16 / viewport.k, map.style.stationRadius * 2.5);
      if (hit && hit.id !== d.stationId) {
        // Dragged A to B, or the release of the completing click in
        // click-click mode (already handled on pointer-down).
        connectStations(activeLineId, d.stationId, hit.id);
        setConnectFrom(null);
      } else if (d.moved) {
        // Dragged but released on empty space or the start station: cancel.
        setConnectFrom(null);
      }
      // A plain click (not moved) keeps connectFrom armed so the next click
      // on another station completes the connection.
      setConnectPreview(null);
    } else if (d.kind === "pan" && !d.moved) {
      if (tool === "select") selectStation(null);
    }

    cancelDrag();
  };

  const onPointerCancel = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (d.kind !== "none" && d.pointerId != null && d.pointerId !== e.pointerId) return;
    cancelDrag();
  };

  // Wheel zoom must preventDefault, so it cannot be React's passive listener.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      // deltaMode: 0 = pixels, 1 = lines (Firefox), 2 = pages. Normalize so
      // a wheel notch zooms by a similar step everywhere.
      const unit = e.deltaMode === 1 ? 0.04 : e.deltaMode === 2 ? 0.5 : 0.0012;
      const factor = Math.exp(-e.deltaY * unit);
      const vp = useEditor.getState().viewport;
      const k = Math.min(5, Math.max(0.15, vp.k * factor));
      const rect = canvasRect.current ?? svg.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const mapX = (cx - vp.x) / vp.k;
      const mapY = (cy - vp.y) / vp.k;
      useEditor.getState().setViewport({ k, x: cx - mapX * k, y: cy - mapY * k });
    };
    svg.addEventListener("wheel", handler, { passive: false });
    return () => svg.removeEventListener("wheel", handler);
  }, []);

  const fromPos = connectFrom ? map.stations[connectFrom]?.position : null;
  const selectedStation = selectedStationId ? map.stations[selectedStationId] : null;

  const menuItems: ContextMenuItem[] = (() => {
    if (!menu) return [];

    if (menu.kind === "station") {
      const station = map.stations[menu.id];
      if (!station) return [];
      const hasChinese = Boolean(station.name["zh-TW"] || station.name["zh"]);
      const multiSelected =
        selectedStationIds.length > 1 && selectedStationIds.includes(station.id);
      return [
        {
          id: "title",
          header: true,
          label: multiSelected
            ? tr("SelectedStationsCount").replace("{count}", String(selectedStationIds.length))
            : displayName(station.name, tr("Station"), uiLang),
        },
        {
          id: "duplicate",
          label: multiSelected ? tr("DuplicateSelection") : tr("Duplicate"),
          icon: <DuplicateIcon />,
          shortcut: "Ctrl+D",
          onSelect: () => {
            duplicateSelectedStations();
          },
        },
        {
          id: "connect",
          label: tr("ToolConnect"),
          icon: <ConnectIcon />,
          shortcut: "C",
          onSelect: () => {
            setTool("connect");
            setConnectFrom(station.id);
          },
        },
        {
          id: "journey-from",
          separatorBefore: true,
          label: tr("JourneyFromHere"),
          icon: <RouteIcon />,
          onSelect: () => planJourneyFrom(station.id),
        },
        {
          id: "journey-to",
          label: tr("JourneyToHere"),
          icon: <RouteIcon />,
          onSelect: () => planJourneyTo(station.id),
        },
        {
          id: "copy-style",
          separatorBefore: true,
          label: tr("CopyStyle"),
          icon: <CopyIcon />,
          onSelect: () => copyStationAttrs(station.id),
        },
        {
          id: "paste-style",
          label: tr("PasteStyle"),
          icon: <PasteIcon />,
          disabled: !copiedStationAttrs,
          onSelect: () => pasteStationAttrs(station.id),
        },
        {
          id: "auto-english",
          label: tr("AutoEnglishName"),
          icon: <SparklesIcon />,
          disabled: !hasChinese,
          onSelect: () => autoEnglishName(station.id),
        },
        {
          id: "delete",
          separatorBefore: true,
          danger: true,
          label: multiSelected ? tr("DeleteSelected") : tr("Delete"),
          icon: <TrashIcon />,
          shortcut: "Del",
          onSelect: deleteSelectedStation,
        },
      ];
    }

    if (menu.kind === "line") {
      const line = map.lines[menu.id];
      if (!line) return [];
      const hidden = Boolean(hiddenLineIds[line.id]);
      const width = line.width ?? 10;
      return [
        { id: "title", header: true, label: displayName(line.name, tr("Line"), uiLang) },
        {
          id: "color",
          label: tr("Color"),
          icon: <PaletteIcon />,
          submenu: TRANSIT_PALETTE.slice(0, 8).map((preset) => ({
            id: `color-${preset.color}`,
            label: preset.name,
            swatch: preset.color,
            checked: line.color.toUpperCase() === preset.color.toUpperCase(),
            onSelect: () => setLineColor(line.id, preset.color),
          })),
        },
        {
          id: "width",
          label: tr("Width"),
          submenu: [4, 6, 8, 10, 12, 16].map((value) => ({
            id: `width-${value}`,
            label: `${value} px`,
            checked: width === value,
            onSelect: () => setLineWidth(line.id, value),
          })),
        },
        {
          id: "style",
          label: tr("Style"),
          submenu: [
            { id: "style-solid", label: tr("SolidTrack"), checked: line.style === "solid", onSelect: () => setLineStyle(line.id, "solid") },
            { id: "style-dashed", label: tr("DashedTrack"), checked: line.style === "dashed", onSelect: () => setLineStyle(line.id, "dashed") },
            { id: "style-double", label: tr("DoubleTrack"), checked: line.style === "double", onSelect: () => setLineStyle(line.id, "double") },
          ],
        },
        {
          id: "visibility",
          separatorBefore: true,
          label: hidden ? tr("ShowLine") : tr("HideLine"),
          icon: hidden ? <EyeIcon /> : <EyeOffIcon />,
          onSelect: () => toggleLineVisibility(line.id),
        },
        {
          id: "delete-line",
          danger: true,
          label: tr("DeleteLine"),
          icon: <TrashIcon />,
          onSelect: () => deleteLine(line.id),
        },
      ];
    }

    return [
      {
        id: "add-station",
        label: tr("AddStationHere"),
        icon: <AddStationIcon />,
        onSelect: () => {
          const pos = snapToGrid ? gridSnap(menu.point, map.style.gridStep) : menu.point;
          addStation(pos);
        },
      },
      {
        id: "arrange-labels",
        label: tr("AutoResolveOverlaps"),
        icon: <SparklesIcon />,
        onSelect: avoidLabelOverlaps,
      },
      {
        id: "undo",
        separatorBefore: true,
        label: tr("Undo"),
        icon: <UndoIcon />,
        shortcut: "Ctrl+Z",
        disabled: !canUndo,
        onSelect: undo,
      },
      {
        id: "redo",
        label: tr("Redo"),
        icon: <RedoIcon />,
        shortcut: "Ctrl+Shift+Z",
        disabled: !canRedo,
        onSelect: redo,
      },
      {
        id: "grid",
        separatorBefore: true,
        label: tr("ToggleGrid"),
        icon: <GridIcon />,
        checked: showGrid,
        onSelect: toggleGrid,
      },
      {
        id: "snap",
        label: tr("ToggleSnap"),
        icon: <SnapIcon />,
        checked: snapToGrid,
        onSelect: toggleSnap,
      },
      {
        id: "rulers",
        label: tr("ToggleRulers"),
        icon: <RulersIcon />,
        checked: showRulers,
        onSelect: toggleRulers,
      },
      {
        id: "navigator",
        label: tr("ToggleMiniMap"),
        icon: <CompassIcon />,
        checked: showMiniMap,
        onSelect: toggleMiniMap,
      },
      {
        id: "bilingual",
        label: tr("ToggleBilingual"),
        icon: <EyeIcon />,
        checked: bilingualLabels,
        onSelect: toggleBilingual,
      },
      {
        id: "fit",
        separatorBefore: true,
        label: tr("FitView"),
        icon: <MapIcon />,
        shortcut: "F",
        onSelect: zoomFit,
      },
    ];
  })();

  const menuLabel = !menu
    ? ""
    : menu.kind === "station"
      ? tr("Station")
      : menu.kind === "line"
        ? tr("Line")
        : tr("Map");

  return (
    <main className="canvas-wrap" aria-label="Map canvas">
      {/* Canvas Rulers (Top & Left) */}
      {showRulers && (
        <>
          <div className="canvas-ruler-corner" />
          <svg className="canvas-ruler-top" aria-hidden="true">
            <line x1={cursorScreen.x} y1={0} x2={cursorScreen.x} y2={18} stroke="var(--color-accent)" strokeWidth={1.5} />
            {Array.from({ length: 40 }).map((_, i) => (
              <line key={i} x1={i * 50} y1={10} x2={i * 50} y2={18} stroke="var(--color-border-strong)" strokeWidth={1} />
            ))}
          </svg>
          <svg className="canvas-ruler-left" aria-hidden="true">
            <line x1={0} y1={cursorScreen.y} x2={18} y2={cursorScreen.y} stroke="var(--color-accent)" strokeWidth={1.5} />
            {Array.from({ length: 30 }).map((_, i) => (
              <line key={i} x1={10} y1={i * 50} x2={18} y2={i * 50} stroke="var(--color-border-strong)" strokeWidth={1} />
            ))}
          </svg>
        </>
      )}

      <svg
        ref={svgRef}
        className="canvas-svg"
        data-tool={spaceDown ? "pan" : tool}
        role="application"
        aria-label="Transit map canvas"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onLostPointerCapture={onPointerCancel}
        onContextMenu={(e) => {
          e.preventDefault();
          selectStation(null);
          selectLine(null);
          setMenu({
            kind: "canvas",
            x: e.clientX,
            y: e.clientY,
            point: getRectMap({ x: e.clientX, y: e.clientY }),
          });
        }}
        onPointerLeave={() => {
          setConnectPreview(null);
          setCursorPos(null);
          setHoverStation(null);
          setCursorScreen((prev) => (prev.x === 0 && prev.y === 0 ? prev : { x: 0, y: 0 }));
        }}
      >
        {/* Background Grid Pattern */}
        <defs>
          <pattern
            id="canvas-grid"
            width={map.style.gridStep}
            height={map.style.gridStep}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M ${map.style.gridStep} 0 L 0 0 0 ${map.style.gridStep}`}
              fill="none"
              stroke="var(--canvas-grid)"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        <g transform={`translate(${viewport.x} ${viewport.y}) scale(${viewport.k})`}>
          {/* Background surface & Grid */}
          <rect
            x={-6000}
            y={-6000}
            width={12000}
            height={12000}
            fill={map.style.background}
          />
          {showGrid && (
            <rect
              x={-6000}
              y={-6000}
              width={12000}
              height={12000}
              fill="url(#canvas-grid)"
              pointerEvents="none"
            />
          )}

          {/* Transit Lines: one rounded path per continuous chain */}
          {Object.values(map.lines).map((line) => {
            if (hiddenLineIds[line.id]) return null;
            const paths = linePaths[line.id] ?? [];
            const w = line.width ?? 10;
            const selected = line.id === selectedLineId;
            return (
              <g
                key={line.id}
                data-line={line.id}
                className={journeyActive && !journeyLineIds.has(line.id) ? "line-group line-dimmed" : "line-group"}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveLine(line.id);
                  selectLine(line.id);
                  setMenu({ kind: "line", id: line.id, x: e.clientX, y: e.clientY });
                }}
                style={{ cursor: "context-menu" }}
              >
                {paths.map((d, ci) => {
                  if (line.style === "double") {
                    return (
                      <g key={ci}>
                        {selected && (
                          <path d={d} fill="none" stroke="var(--color-accent)" strokeWidth={w + 10} strokeLinecap="round" strokeLinejoin="round" opacity={0.28} pointerEvents="none" />
                        )}
                        <path d={d} fill="none" stroke={line.color} strokeWidth={w + 6} strokeLinecap="round" strokeLinejoin="round" />
                        <path d={d} fill="none" stroke="#ffffff" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
                        <path d={d} fill="none" stroke={line.color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
                      </g>
                    );
                  }
                  return (
                    <g key={ci}>
                      {selected && (
                        <path d={d} fill="none" stroke="var(--color-accent)" strokeWidth={w + 6} strokeLinecap="round" strokeLinejoin="round" opacity={0.28} pointerEvents="none" />
                      )}
                      <path
                        d={d}
                        fill="none"
                        stroke={line.color}
                        strokeWidth={w}
                        strokeLinecap="butt"
                        strokeLinejoin="round"
                        strokeDasharray={line.style === "dashed" ? "12 8" : undefined}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Live Connect Preview Drag Line */}
          {fromPos && connectPreview && (
            <path
              d={`M ${fromPos.x} ${fromPos.y} L ${connectPreview.x} ${connectPreview.y}`}
              stroke="var(--color-accent)"
              strokeWidth={3.5}
              strokeDasharray="6 6"
              strokeLinecap="round"
              pointerEvents="none"
            />
          )}

          {/* Journey preview route: glow on the ridden tracks plus a moving flow */}
          {journeyActive && journeyPaths.length > 0 && (
            <g className="journey-overlay" pointerEvents="none" aria-hidden="true">
              {journeyPaths.map((piece) => (
                <g key={piece.key} data-journey-line={piece.lineId}>
                  <path
                    d={piece.d}
                    fill="none"
                    stroke={piece.color}
                    strokeWidth={piece.width + 14}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.26}
                  />
                  <path
                    className="journey-flow"
                    d={piece.d}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={Math.max(2.4, piece.width * 0.4)}
                    strokeLinecap="butt"
                    strokeLinejoin="round"
                    strokeDasharray="10 18"
                  />
                </g>
              ))}
            </g>
          )}

          {selectionBounds && (
            <rect
              className="selection-bounds"
              x={selectionBounds.x}
              y={selectionBounds.y}
              width={selectionBounds.width}
              height={selectionBounds.height}
              fill="var(--color-accent)"
              fillOpacity={0.06}
              stroke="var(--color-accent)"
              strokeWidth={1.25 / viewport.k}
              strokeDasharray={`${5 / viewport.k} ${4 / viewport.k}`}
              pointerEvents="none"
            />
          )}

          {/* Transit Stations */}
          {Object.values(map.stations).map((s) => (
            <StationMarker
              key={s.id}
              station={s}
              pos={dragStationPos[s.id] ?? s.position}
              radius={map.style.stationRadius}
              stroke={stationIndex.colors[s.id] ?? "#1e1e1e"}
              selected={selectedStationSet.has(s.id)}
              hovered={s.id === hoverStation}
              connectTool={tool === "connect"}
              labels={showLabels ? stationLabels[s.id] ?? EMPTY_LABELS : EMPTY_LABELS}
              lines={stationIndex.visibleLines[s.id] ?? EMPTY_LINES}
              showTransferBadges={showTransferBadges}
              zoom={viewport.k}
              text={stationTextStyle}
              symbol={s.symbolId ? map.stationSymbols?.[s.symbolId] : undefined}
              journeyDimmed={journeyActive && !journeyStationIds.has(s.id)}
              onMenu={openStationMenu}
              onRename={renameStationFromCanvas}
            />
          ))}

          {/* Journey start and end rings sit above the station markers */}
          {journeyActive && journeyResult && (
            <g className="journey-endpoints" pointerEvents="none" aria-hidden="true">
              {effectiveMap.stations[journeyResult.from] && (
                <JourneyEndpoint station={effectiveMap.stations[journeyResult.from]!} radius={map.style.stationRadius} kind="start" />
              )}
              {effectiveMap.stations[journeyResult.to] && (
                <JourneyEndpoint station={effectiveMap.stations[journeyResult.to]!} radius={map.style.stationRadius} kind="end" />
              )}
            </g>
          )}

          {/* Transfer footpaths (dashed) */}
          {Object.values(map.transfers ?? {}).map((tr) => {
            const a = effectiveMap.stations[tr.from];
            const b = effectiveMap.stations[tr.to];
            if (!a || !b) return null;
            const labelText = showLabels && tr.label ? displayName(tr.label, "", map.style.labelLanguage) : "";
            return (
              <g key={tr.id} style={{ pointerEvents: "none" }}>
                <line
                  x1={a.position.x}
                  y1={a.position.y}
                  x2={b.position.x}
                  y2={b.position.y}
                  stroke="var(--color-text-secondary)"
                  strokeWidth={3}
                  strokeDasharray="8 6"
                  strokeLinecap="round"
                />
                {labelText && (
                  <text
                    x={(a.position.x + b.position.x) / 2}
                    y={(a.position.y + b.position.y) / 2 - 6}
                    textAnchor="middle"
                    fontFamily={map.style.fontFamily ?? "Noto Sans, sans-serif"}
                    fontSize={map.style.fontSize - 2}
                    strokeWidth={3}
                    paintOrder="stroke"
                    style={{ fill: "var(--color-text)", stroke: map.style.background }}
                  >
                    {labelText}
                  </text>
                )}
              </g>
            );
          })}

          {/* Standalone labels (rich customizable text) */}
          {showLabels && Object.values(map.labels).map((lb) => {
            const raw = displayName(lb.text, "", map.style.labelLanguage);
            if (!raw.trim()) return null;
            const pos = dragLabelPos[lb.id] ?? lb.position;
            const st = lb.style ?? {};
            const fontSize = st.fontSize ?? map.style.fontSize;
            const fontFamily = st.fontFamily ?? map.style.fontFamily ?? "Noto Sans, sans-serif";
            const fontWeight = st.fontWeight ?? map.style.fontWeight ?? 500;
            const fontStyle = st.fontStyle ?? "normal";
            const textDecoration = st.textDecoration && st.textDecoration !== "none" ? st.textDecoration : undefined;
            const textTransform = st.textTransform ?? "none";
            const transformed =
              textTransform === "uppercase" ? raw.toUpperCase() : textTransform === "lowercase" ? raw.toLowerCase() : raw;
            const lines = transformed.split(/\r?\n/);
            const lineHeight = fontSize * (st.lineHeight ?? 1.2);
            const totalH = lines.length * lineHeight;
            const textAlign = st.textAlign ?? "middle";
            const fill = st.color ?? map.style.labelColor ?? "#000000";
            const opacity = st.opacity ?? 1;
            const letterSpacing = st.letterSpacing ?? 0;
            const rot = st.rotation ? `rotate(${st.rotation} ${pos.x} ${pos.y})` : undefined;
            const maxW = Math.max(
              ...lines.map((ln) => ln.length * fontSize * 0.65 + Math.max(0, ln.length - 1) * letterSpacing),
              fontSize,
            );
            const padX = st.paddingX ?? 8;
            const padY = st.paddingY ?? 4;
            const boxW = maxW + padX * 2;
            const boxH = totalH + padY * 2;
            const bx =
              textAlign === "start" ? pos.x - padX : textAlign === "end" ? pos.x - maxW - padX : pos.x - boxW / 2;
            const by = pos.y - boxH / 2;
            const firstY = pos.y - totalH / 2 + lineHeight / 2;
            const isSel = selectedLabelId === lb.id;

            return (
              <g
                key={lb.id}
                transform={rot}
                opacity={opacity}
                style={{ cursor: tool === "pan" || spaceDown ? "grab" : "move" }}
                onPointerDown={(e) => {
                  if (e.button !== 0 || tool !== "select" || spaceDown) return;
                  e.stopPropagation();
                  (e.currentTarget as Element).closest("svg")?.setPointerCapture?.(e.pointerId);
                  selectLabel(lb.id);
                  dragRef.current = {
                    kind: "move-label",
                    startClient: { x: e.clientX, y: e.clientY },
                    startViewport: { x: viewport.x, y: viewport.y },
                    stationId: null,
                    labelId: lb.id,
                    startStationPos: { ...lb.position },
                    currentMap: { ...lb.position },
                    moved: false,
                    pointerId: e.pointerId,
                  };
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  selectLabel(lb.id);
                  useEditor.getState().setPropertiesTab("props");
                  useEditor.getState().setSectionOpen("label-content", true);
                  setTimeout(() => {
                    const ta = document.getElementById("nodal-label-text-input") as HTMLTextAreaElement | null;
                    if (ta) {
                      ta.focus();
                      ta.select();
                    }
                  }, 30);
                }}
              >
                {st.backgroundColor && (
                  <rect
                    x={bx}
                    y={by}
                    width={boxW}
                    height={boxH}
                    rx={st.borderRadius ?? 6}
                    fill={st.backgroundColor}
                    fillOpacity={st.backgroundOpacity ?? 1}
                    stroke={st.borderColor && (st.borderWidth ?? 0) > 0 ? st.borderColor : undefined}
                    strokeWidth={st.borderWidth && st.borderWidth > 0 ? st.borderWidth : undefined}
                  />
                )}
                {isSel && (
                  <rect
                    x={bx - 4}
                    y={by - 4}
                    width={boxW + 8}
                    height={boxH + 8}
                    rx={4}
                    fill="none"
                    stroke="var(--color-accent)"
                    strokeWidth={1.5 / viewport.k}
                    strokeDasharray={`${4 / viewport.k} ${3 / viewport.k}`}
                    style={{ pointerEvents: "none" }}
                  />
                )}
                <text
                  textAnchor={textAlign}
                  dominantBaseline="central"
                  fontFamily={fontFamily}
                  fontSize={fontSize}
                  fontWeight={fontWeight}
                  fontStyle={fontStyle}
                  textDecoration={textDecoration}
                  letterSpacing={letterSpacing || undefined}
                  fill={fill}
                  stroke={st.strokeColor && (st.strokeWidth ?? 0) > 0 ? st.strokeColor : undefined}
                  strokeWidth={st.strokeWidth && st.strokeWidth > 0 ? st.strokeWidth : undefined}
                  strokeLinejoin="round"
                  paintOrder={st.strokeColor && (st.strokeWidth ?? 0) > 0 ? "stroke fill" : undefined}
                >
                  {lines.map((ln, i) => (
                    <tspan key={i} x={pos.x} y={firstY + i * lineHeight}>
                      {ln}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}

          {/* Measure overlay */}
          {measureFrom && tool === "measure" && (
            <g style={{ pointerEvents: "none" }}>
              <circle cx={measureFrom.x} cy={measureFrom.y} r={4} fill="var(--color-accent)" />
              {measureTo && (
                <>
                  <circle cx={measureTo.x} cy={measureTo.y} r={4} fill="var(--color-accent)" />
                  <line x1={measureFrom.x} y1={measureFrom.y} x2={measureTo.x} y2={measureTo.y} stroke="var(--color-accent)" strokeWidth={2} strokeDasharray="6 4" />
                  <text x={(measureFrom.x + measureTo.x) / 2} y={(measureFrom.y + measureTo.y) / 2 - 8} textAnchor="middle" fontSize={12} style={{ fill: "var(--color-accent)" }}>
                    {Math.hypot(measureTo.x - measureFrom.x, measureTo.y - measureFrom.y).toFixed(0)} units
                  </text>
                </>
              )}
            </g>
          )}

          {/* Line Labels */}
          {showLabels && Object.values(map.lines).map((line) => {
            if (hiddenLineIds[line.id]) return null;
            if (!displayName(line.name, "", map.style.labelLanguage).trim()) return null;
            const seg = line.segments[0];
            if (!seg) return null;
            const a = effectiveMap.stations[seg.from];
            const b = effectiveMap.stations[seg.to];
            if (!a || !b) return null;
            const mid = {
              x: (a.position.x + b.position.x) / 2,
              y: (a.position.y + b.position.y) / 2 - 10,
            };
            return (
              <text
                key={`lbl-${line.id}`}
                className={journeyActive && !journeyLineIds.has(line.id) ? "line-label-dimmed" : undefined}
                x={mid.x}
                y={mid.y}
                textAnchor="middle"
                fontFamily={map.style.fontFamily ?? "Noto Sans, sans-serif"}
                fontSize={map.style.fontSize - 1}
                fontWeight={600}
                strokeWidth={3}
                paintOrder="stroke"
                style={{
                  pointerEvents: "none",
                  fill: map.style.labelColor ?? "#000000",
                  stroke: map.style.background,
                }}
              >
                {displayName(line.name, "Line", map.style.labelLanguage)}
              </text>
            );
          })}

          {/* Smart alignment guides while dragging */}
          {guides.x !== null && (
            <line
              className="smart-guide smart-guide-vertical"
              data-guide="x"
              x1={guides.x}
              y1={-6000}
              x2={guides.x}
              y2={6000}
              stroke="var(--color-accent)"
              strokeWidth={1 / viewport.k}
              strokeDasharray={`${4 / viewport.k} ${4 / viewport.k}`}
              pointerEvents="none"
            />
          )}
          {guides.y !== null && (
            <line
              className="smart-guide smart-guide-horizontal"
              data-guide="y"
              x1={-6000}
              y1={guides.y}
              x2={6000}
              y2={guides.y}
              stroke="var(--color-accent)"
              strokeWidth={1 / viewport.k}
              strokeDasharray={`${4 / viewport.k} ${4 / viewport.k}`}
              pointerEvents="none"
            />
          )}

          {/* Marquee selection rectangle */}
          {marqueeRect && (
            <rect
              className="selection-marquee"
              x={marqueeRect.x}
              y={marqueeRect.y}
              width={marqueeRect.width}
              height={marqueeRect.height}
              fill="var(--color-accent)"
              fillOpacity={0.08}
              stroke="var(--color-accent)"
              strokeWidth={1.5 / viewport.k}
              strokeDasharray={`${6 / viewport.k} ${4 / viewport.k}`}
              pointerEvents="none"
            />
          )}
        </g>
      </svg>

      {menu && menuItems.length > 0 && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          label={menuLabel}
          items={menuItems}
          onClose={() => setMenu(null)}
        />
      )}

      {/* Journey planner overlay */}
      {journeyOpen && <JourneyPlanner result={journeyResult} />}

      {/* Floating contextual toolbar */}
      {selectedStationIds.length > 1 ? (
        <div
          className="ctx-toolbar"
          role="toolbar"
          aria-label={tr("SelectedStationsActions")}
          data-multi-selection={selectedStationIds.length}
        >
          <span className="ctx-label">
            {tr("SelectedStationsCount").replace("{count}", String(selectedStationIds.length))}
          </span>
          <div className="ctx-sep" />
          <button
            type="button"
            className="ctx-btn"
            onClick={() => duplicateSelectedStations()}
            title={`${tr("DuplicateSelection")} (Ctrl+D)`}
            aria-label={tr("Duplicate")}
          >
            <DuplicateIcon />
          </button>
          <div className="ctx-sep" />
          <button
            type="button"
            className="ctx-btn"
            onClick={() => alignSelectedStations("left")}
            title={tr("AlignLeft")}
            aria-label={tr("AlignLeft")}
          >
            <AlignLeftIcon />
          </button>
          <button
            type="button"
            className="ctx-btn"
            onClick={() => alignSelectedStations("center")}
            title={tr("AlignCenter")}
            aria-label={tr("AlignCenter")}
          >
            <AlignCenterIcon />
          </button>
          <button
            type="button"
            className="ctx-btn"
            onClick={() => alignSelectedStations("right")}
            title={tr("AlignRight")}
            aria-label={tr("AlignRight")}
          >
            <AlignRightIcon />
          </button>
          <button
            type="button"
            className="ctx-btn"
            onClick={() => alignSelectedStations("top")}
            title={tr("AlignTop")}
            aria-label={tr("AlignTop")}
          >
            <AlignTopIcon />
          </button>
          <button
            type="button"
            className="ctx-btn"
            onClick={() => alignSelectedStations("middle")}
            title={tr("AlignMiddle")}
            aria-label={tr("AlignMiddle")}
          >
            <AlignCenterIcon />
          </button>
          <button
            type="button"
            className="ctx-btn"
            onClick={() => alignSelectedStations("bottom")}
            title={tr("AlignBottom")}
            aria-label={tr("AlignBottom")}
          >
            <AlignBottomIcon />
          </button>
          {selectedStationIds.length >= 3 && (
            <>
              <div className="ctx-sep" />
              <button
                type="button"
                className="ctx-btn"
                onClick={() => distributeSelectedStations("x")}
                title={tr("DistributeHorizontalHint")}
                aria-label={tr("DistributeHorizontal")}
              >
                <DistributeHorizontalIcon />
              </button>
              <button
                type="button"
                className="ctx-btn"
                onClick={() => distributeSelectedStations("y")}
                title={tr("DistributeVerticalHint")}
                aria-label={tr("DistributeVertical")}
              >
                <DistributeVerticalIcon />
              </button>
            </>
          )}
          <div className="ctx-sep" />
          <button
            type="button"
            className="ctx-btn ctx-btn-danger"
            onClick={deleteSelectedStation}
            title={`${tr("DeleteSelected")} (Del)`}
            aria-label={tr("Delete")}
          >
            <TrashIcon />
          </button>
        </div>
      ) : selectedStation ? (
        <div className="ctx-toolbar" role="toolbar" aria-label="Selected Station Actions">
          <span className="ctx-label">
            {displayName(selectedStation.name, tr("Station"), uiLang)}
          </span>
          <div className="ctx-sep" />
          <button
            type="button"
            className="ctx-btn"
            onClick={() => duplicateSelectedStations()}
            title="Duplicate Station (Ctrl+D)"
            aria-label="Duplicate"
          >
            <DuplicateIcon />
          </button>
          <button
            type="button"
            className="ctx-btn"
            onClick={() => {
              setTool("connect");
              setConnectFrom(selectedStation.id);
            }}
            title="Connect Line (C)"
            aria-label="Connect"
          >
            <ConnectIcon />
          </button>
          <div className="ctx-sep" />
          <button
            type="button"
            className="ctx-btn"
            onClick={() => copyStationAttrs(selectedStation.id)}
            title="Copy Station Style"
            aria-label="Copy Style"
          >
            Copy
          </button>
          {copiedStationAttrs && (
            <button
              type="button"
              className="ctx-btn"
              onClick={() => pasteStationAttrs(selectedStation.id)}
              title="Paste Station Style"
              aria-label="Paste Style"
            >
              Paste
            </button>
          )}
          {(selectedStation.name["zh-TW"] || selectedStation.name["zh"]) && (
            <button
              type="button"
              className="ctx-btn"
              onClick={() => autoEnglishName(selectedStation.id)}
              title="Auto Translate to English"
              aria-label="Auto English"
            >
              <SparklesIcon />
            </button>
          )}
          <div className="ctx-sep" />
          <button
            type="button"
            className="ctx-btn ctx-btn-danger"
            onClick={deleteSelectedStation}
            title="Delete Station (Del)"
            aria-label="Delete"
          >
            <TrashIcon />
          </button>
        </div>
      ) : null}

      {/* RMP-Style On-Canvas Navigation D-Pad */}
      {showDPad && (
        <DPadController
          panBy={panBy}
          zoomFit={zoomFit}
          selectedStationId={selectedStationId}
          deleteSelectedStation={deleteSelectedStation}
          duplicateSelection={() => {
            duplicateSelectedStations();
          }}
        />
      )}

      {/* Mini-Map / Navigator */}
      {showMiniMap && (
        <MiniMap
          stations={map.stations}
          lines={map.lines}
          viewport={viewport}
          setViewport={setViewport}
          canvasWidth={canvasSize.width}
          canvasHeight={canvasSize.height}
        />
      )}

      {/* Help Tip Overlay */}
      {stationCount === 0 && (
        <div className="canvas-hint" role="status">
          Click anywhere with the Add Station tool (A) to place your first transit hub
        </div>
      )}
    </main>
  );
}

function JourneyEndpoint({
  station,
  radius,
  kind,
}: {
  station: Station;
  radius: number;
  kind: "start" | "end";
}) {
  const r = radius + 11;
  const bx = r * 0.72;
  const by = -r * 0.72;
  const fill = kind === "start" ? "var(--color-accent)" : "var(--color-success)";
  return (
    <g
      className={`journey-endpoint journey-endpoint-${kind}`}
      data-journey-endpoint={kind}
      transform={`translate(${station.position.x} ${station.position.y})`}
    >
      <circle r={r} fill="none" stroke={fill} strokeWidth={3} />
      <circle cx={bx} cy={by} r={9} fill={fill} stroke="var(--color-bg-surface)" strokeWidth={2} />
      <text
        x={bx}
        y={by + 0.5}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={11}
        fontWeight={700}
        fill="#ffffff"
        fontFamily="var(--font-mono)"
      >
        {kind === "start" ? "A" : "B"}
      </text>
    </g>
  );
}

function gridSnap(p: Vec2, step: number): Vec2 {
  if (step <= 0) return p;
  return { x: Math.round(p.x / step) * step, y: Math.round(p.y / step) * step };
}

function hitStation(
  p: Vec2,
  stations: Record<string, { id: string; position: Vec2; symbolId?: string }>,
  tol: number,
  symbolRadius: number
): { id: string; position: Vec2 } | null {
  let best: { id: string; position: Vec2; d: number } | null = null;
  for (const s of Object.values(stations)) {
    const d = Math.hypot(p.x - s.position.x, p.y - s.position.y);
    if (d <= Math.max(tol, s.symbolId ? symbolRadius : 14) && (!best || d < best.d)) {
      best = { id: s.id, position: s.position, d };
    }
  }
  return best;
}
