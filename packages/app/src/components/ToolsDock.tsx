import type { ReactNode } from "react";
import { t } from "../i18n.js";
import { useEditor, type Tool } from "../store/useEditor.js";
import {
  AddStationIcon,
  AlignLeftIcon,
  CheckCircleIcon,
  ConnectIcon,
  DuplicateIcon,
  EyeIcon,
  EyeOffIcon,
  GridIcon,
  KeyboardIcon,
  LanguagesIcon,
  MapIcon,
  PanIcon,
  RouteIcon,
  RulersIcon,
  SelectIcon,
  SnapIcon,
  SparklesIcon,
  TextToolIcon,
  TransferBadgeIcon,
} from "./Icons.js";

function DockButton({
  label,
  title,
  icon,
  pressed,
  disabled,
  onClick,
}: {
  label: string;
  title?: string;
  icon: ReactNode;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="dock-btn"
      aria-label={label}
      title={title ?? label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {icon}
    </button>
  );
}

/** Clean Nodal-style vertical tool dock with tools, quick actions, view toggles and panels. */
export function ToolsDock() {
  const tool = useEditor((s) => s.tool);
  const setTool = useEditor((s) => s.setTool);
  const showGrid = useEditor((s) => s.showGrid);
  const toggleGrid = useEditor((s) => s.toggleGrid);
  const snapToGrid = useEditor((s) => s.snapToGrid);
  const toggleSnap = useEditor((s) => s.toggleSnap);
  const showRulers = useEditor((s) => s.showRulers);
  const toggleRulers = useEditor((s) => s.toggleRulers);
  const showMiniMap = useEditor((s) => s.showMiniMap);
  const toggleMiniMap = useEditor((s) => s.toggleMiniMap);
  const showLabels = useEditor((s) => s.showLabels);
  const toggleLabels = useEditor((s) => s.toggleLabels);
  const bilingualLabels = useEditor((s) => s.bilingualLabels);
  const toggleBilingual = useEditor((s) => s.toggleBilingual);
  const showTransferBadges = useEditor((s) => s.showTransferBadges);
  const toggleTransferBadges = useEditor((s) => s.toggleTransferBadges);
  const selectedStationId = useEditor((s) => s.selectedStationId);
  const selectedStationIds = useEditor((s) => s.selectedStationIds);
  const duplicateSelectedStations = useEditor((s) => s.duplicateSelectedStations);
  const avoidLabelOverlaps = useEditor((s) => s.avoidLabelOverlaps);
  const propertiesTab = useEditor((s) => s.propertiesTab);
  const setPropertiesTab = useEditor((s) => s.setPropertiesTab);
  const setSectionOpen = useEditor((s) => s.setSectionOpen);
  const journeyOpen = useEditor((s) => s.journeyOpen);
  const openJourney = useEditor((s) => s.openJourney);
  const closeJourney = useEditor((s) => s.closeJourney);
  const setShortcutsOpen = useEditor((s) => s.setShortcutsOpen);
  const uiLang = useEditor((s) => s.uiLang);
  const tr = (k: string) => t(uiLang, k);

  const tools: { id: Tool; label: string; icon: ReactNode }[] = [
    { id: "select", label: `${tr("ToolSelect")} (V)`, icon: <SelectIcon /> },
    { id: "add-station", label: `${tr("ToolAddStation")} (A)`, icon: <AddStationIcon /> },
    { id: "connect", label: `${tr("ToolConnect")} (C)`, icon: <ConnectIcon /> },
    { id: "pan", label: `${tr("ToolPan")} (H)`, icon: <PanIcon /> },
    { id: "measure", label: `${tr("ToolMeasure")} (M)`, icon: <RulersIcon /> },
    { id: "label", label: `${tr("ToolLabel")} (T)`, icon: <TextToolIcon /> },
  ];

  const hasSelection = selectedStationIds.length > 0 || Boolean(selectedStationId);

  return (
    <nav className="tools-dock" aria-label="Tools">
      <div className="dock-group" role="group" aria-label={tr("DockDrawTools")}>
        {tools.map((item) => (
          <DockButton
            key={item.id}
            label={item.label}
            title={item.label}
            pressed={tool === item.id}
            icon={item.icon}
            onClick={() => setTool(item.id)}
          />
        ))}
      </div>

      <div className="dock-sep" aria-hidden="true" />

      <div className="dock-group" role="group" aria-label={tr("DockActions")}>
        <DockButton
          label={`${tr("DuplicateSelection")} (Ctrl+D)`}
          icon={<DuplicateIcon />}
          disabled={!hasSelection}
          onClick={() => {
            if (hasSelection) duplicateSelectedStations();
          }}
        />
        <DockButton
          label={tr("AlignmentTools")}
          icon={<AlignLeftIcon />}
          pressed={propertiesTab === "align"}
          onClick={() => {
            setPropertiesTab("align");
            setSectionOpen("align-tools", true);
          }}
        />
        <DockButton
          label={tr("AutoResolveOverlaps")}
          icon={<SparklesIcon />}
          onClick={avoidLabelOverlaps}
        />
      </div>

      <div className="dock-sep" aria-hidden="true" />

      <div className="dock-group" role="group" aria-label={tr("DockViewOptions")}>
        <DockButton
          label={`${tr("ToggleGrid")} (Ctrl+')`}
          icon={<GridIcon />}
          pressed={showGrid}
          onClick={toggleGrid}
        />
        <DockButton
          label={`${tr("ToggleSnap")} (Ctrl+;)`}
          icon={<SnapIcon />}
          pressed={snapToGrid}
          onClick={toggleSnap}
        />
        <DockButton
          label={`${tr("ToggleRulers")} (Ctrl+R)`}
          icon={<RulersIcon />}
          pressed={showRulers}
          onClick={toggleRulers}
        />
        <DockButton
          label={tr("ToggleMiniMap")}
          icon={<MapIcon />}
          pressed={showMiniMap}
          onClick={toggleMiniMap}
        />
        <DockButton
          label={`${tr("ToggleLabels")} (L)`}
          icon={showLabels ? <EyeIcon /> : <EyeOffIcon />}
          pressed={showLabels}
          onClick={toggleLabels}
        />
        <DockButton
          label={tr("ToggleBilingual")}
          icon={<LanguagesIcon />}
          pressed={bilingualLabels}
          onClick={toggleBilingual}
        />
        <DockButton
          label={tr("ToggleTransferBadges")}
          icon={<TransferBadgeIcon />}
          pressed={showTransferBadges}
          onClick={toggleTransferBadges}
        />
      </div>

      <div className="dock-sep" aria-hidden="true" />

      <div className="dock-group" role="group" aria-label={tr("DockMapTools")}>
        <DockButton
          label={`${tr("JourneyOpen")} (J)`}
          icon={<RouteIcon />}
          pressed={journeyOpen}
          onClick={() => {
            if (journeyOpen) closeJourney();
            else openJourney();
          }}
        />
        <DockButton
          label={tr("MapCheck")}
          icon={<CheckCircleIcon />}
          pressed={propertiesTab === "map"}
          onClick={() => {
            setPropertiesTab("map");
            setSectionOpen("map-check", true);
          }}
        />
        <DockButton
          label={`${tr("KeyboardShortcutsTitle")} (?)`}
          icon={<KeyboardIcon />}
          onClick={() => setShortcutsOpen(true)}
        />
      </div>
    </nav>
  );
}
