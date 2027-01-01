import { useEffect, useRef, useState } from "react";
import { parseMapFile } from "@nodal/core";
import { downloadPNG, downloadSVG, printPDF, toSVGString } from "@nodal/renderer";
import { t } from "../i18n.js";
import { UI_THEMES, useEditor } from "../store/useEditor.js";
import { exampleMap } from "../example.js";
import { LogoImage } from "./LogoImage.js";
import { openAddonManager } from "./AddonManager.js";
import { openAssetManager } from "./AssetManager.js";
import { openExternal } from "../externalLinks.js";
import { isThemeAddonEnabled } from "./ThemePicker.js";

type Item =
  | { label: string; action: () => void; disabled?: boolean; shortcut?: string }
  | { divider: true };

/** Nodal Native Main Menu Bar */
export function MenuBar() {
  const map = useEditor((s) => s.map);
  const canUndo = useEditor((s) => s.stack.canUndo);
  const canRedo = useEditor((s) => s.stack.canRedo);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const setError = useEditor((s) => s.setError);
  const loadMap = useEditor((s) => s.loadMap);
  const newMap = useEditor((s) => s.newMap);
  const setToast = useEditor((s) => s.setToast);
  const theme = useEditor((s) => s.theme);
  const setTheme = useEditor((s) => s.setTheme);
  const toggleTheme = useEditor((s) => s.toggleTheme);
  const avoidLabels = useEditor((s) => s.avoidLabelOverlaps);
  const toggleGrid = useEditor((s) => s.toggleGrid);
  const toggleSnap = useEditor((s) => s.toggleSnap);
  const toggleRulers = useEditor((s) => s.toggleRulers);
  const toggleLabels = useEditor((s) => s.toggleLabels);
  const toggleMiniMap = useEditor((s) => s.toggleMiniMap);
  const toggleBilingual = useEditor((s) => s.toggleBilingual);
  const toggleTransferBadges = useEditor((s) => s.toggleTransferBadges);
  const toggleDPad = useEditor((s) => s.toggleDPad);
  const zoomIn = useEditor((s) => s.zoomIn);
  const zoomOut = useEditor((s) => s.zoomOut);
  const zoomFit = useEditor((s) => s.zoomFit);
  const setShortcutsOpen = useEditor((s) => s.setShortcutsOpen);
  const selectedStationId = useEditor((s) => s.selectedStationId);
  const selectedStationIds = useEditor((s) => s.selectedStationIds);
  const duplicateSelectedStations = useEditor((s) => s.duplicateSelectedStations);
  const deleteSelectedStation = useEditor((s) => s.deleteSelectedStation);
  const selectAllStations = useEditor((s) => s.selectAllStations);
  const uiLang = useEditor((s) => s.uiLang);
  const setUiLang = useEditor((s) => s.setUiLang);

  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const barRef = useRef<HTMLElement>(null);
  const [themeAddonOn, setThemeAddonOn] = useState(() => isThemeAddonEnabled());

  useEffect(() => {
    const onChange = () => setThemeAddonOn(isThemeAddonEnabled());
    window.addEventListener("storage", onChange);
    window.addEventListener("nodal:addons-changed", onChange);
    return () => {
      window.removeEventListener("storage", onChange);
      window.removeEventListener("nodal:addons-changed", onChange);
    };
  }, []);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const saveJSON = () => {
    const blob = new Blob([JSON.stringify(map, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${map.meta.title || "map"}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setToast(L("MapSavedAsJSON"));
  };

  const exportOpts = () => ({ bilingualLabels: useEditor.getState().bilingualLabels });

  const exportSVG = () => {
    downloadSVG(toSVGString(map, exportOpts()), `${map.meta.title || "map"}.svg`);
    setToast(L("SVGExported"));
  };

  const exportAnimatedSVG = () => {
    downloadSVG(
      toSVGString(map, { ...exportOpts(), animate: true }),
      `${map.meta.title || "map"}-animated.svg`,
    );
    setToast(L("AnimatedSVGExported"));
  };

  const exportPNG = () => {
    downloadPNG(map, map.meta.title || "map", exportOpts())
      .then(() => setToast(L("PNGExported")))
      .catch((e) => setError(e instanceof Error ? e.message : "PNG export failed"));
  };

  const exportPDF = () => {
    try {
      printPDF(map, exportOpts());
      setToast(L("PDFExported"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF export failed");
    }
  };

  const L = (k: string) => t(uiLang, k);
  const menus: { label: string; items: Item[] }[] = [
    {
      label: L("File"),
      items: [
        { label: L("NewMap"), action: newMap, shortcut: "Ctrl+N" },
        { divider: true },
        { label: L("Save"), action: saveJSON, shortcut: "Ctrl+S" },
        { label: L("LoadJSON"), action: () => fileRef.current?.click(), shortcut: "Ctrl+O" },
        { divider: true },
        { label: L("ExportSVG"), action: exportSVG },
        { label: L("ExportAnimatedSVG"), action: exportAnimatedSVG },
        { label: L("PNG"), action: exportPNG },
        { label: L("PDF"), action: exportPDF },
      ],
    },
    {
      label: L("Edit"),
      items: [
        { label: L("Undo"), action: undo, disabled: !canUndo, shortcut: "Ctrl+Z" },
        { label: L("Redo"), action: redo, disabled: !canRedo, shortcut: "Ctrl+Shift+Z" },
        { divider: true },
        {
          label: L("SelectAllStations"),
          action: selectAllStations,
          disabled: Object.keys(map.stations).length === 0,
          shortcut: "Ctrl+A",
        },
        { divider: true },
        {
          label: selectedStationIds.length > 1 ? L("DuplicateSelection") : L("DuplicateStation"),
          action: () => {
            if (selectedStationIds.length > 0 || selectedStationId) duplicateSelectedStations();
          },
          disabled: !selectedStationId,
          shortcut: "Ctrl+D",
        },
        {
          label: L("DeleteSelected"),
          action: deleteSelectedStation,
          disabled: !selectedStationId,
          shortcut: "Del",
        },
      ],
    },
    {
      label: L("Map"),
      items: [
        { label: L("JourneyPlanner"), action: () => useEditor.getState().openJourney(), shortcut: "J" },
        {
          label: L("MapCheck"),
          action: () => {
            const s = useEditor.getState();
            s.setPropertiesTab("map");
            s.setSectionOpen("map-check", true);
          },
        },
        { divider: true },
        { label: L("AutoResolveOverlaps"), action: avoidLabels },
        { divider: true },
        {
          label: L("LoadLumenCity"),
          action: () => {
            loadMap(exampleMap());
            setToast(L("ExampleMapLoaded"));
          },
        },
      ],
    },
    {
      label: L("View"),
      items: [
        { label: L("ToggleGrid"), action: toggleGrid, shortcut: "Ctrl+'" },
        { label: L("ToggleSnap"), action: toggleSnap, shortcut: "Ctrl+;" },
        { label: L("ToggleRulers"), action: toggleRulers, shortcut: "Ctrl+R" },
        { label: L("ToggleLabels"), action: toggleLabels, shortcut: "L" },
        { label: L("ToggleMiniMap"), action: toggleMiniMap },
        { label: L("ToggleBilingual"), action: toggleBilingual },
        { label: L("ToggleTransferBadges"), action: toggleTransferBadges },
        { label: L("ToggleDPad"), action: toggleDPad },
        { divider: true },
        { label: L("ZoomIn"), action: zoomIn, shortcut: "Ctrl++" },
        { label: L("ZoomOut"), action: zoomOut, shortcut: "Ctrl+-" },
        { label: L("FitView"), action: zoomFit, shortcut: "F" },
      ],
    },
    {
      label: L("Language"),
      items: [
        { label: "English", action: () => setUiLang("en") },
        { label: "繁體中文", action: () => setUiLang("zh-Hant") },
        { label: "简体中文", action: () => setUiLang("zh-Hans") },
        { label: "العربية", action: () => setUiLang("ar") },
        { label: "日本語", action: () => setUiLang("ja") },
        { label: "한국어", action: () => setUiLang("ko") },
        { label: "Русский", action: () => setUiLang("ru") },
        { divider: true },
        {
          label: `${L("Language")}: ${uiLang}`,
          action: () => {},
          disabled: true,
        },
      ],
    },
    {
      label: L("Window"),
      items: [
        {
          label: `${L("AppTheme")}: ${theme}`,
          action: toggleTheme,
        },
        { divider: true },
        ...(themeAddonOn ? UI_THEMES : UI_THEMES.filter((u) => u.id === "light" || u.id === "dark")).map((t) => ({
          label: `${t.name}${theme === t.id ? " ✓" : ""}`,
          action: () => setTheme(t.id),
        })),
        { divider: true },
        {
          label: L("AssetManagerTitle"),
          action: () => openAssetManager(() => useEditor.getState().setAssetManagerOpen(true)),
        },
        {
          label: L("AddonManager"),
          action: () => openAddonManager(() => useEditor.getState().setAddonManagerOpen(true)),
        },
        {
          label: L("ResetStartup"),
          action: () => useEditor.getState().setStartupOpen(true),
        },
      ],
    },
    {
      label: L("Translate"),
      items: [
        {
          label: L("CrowdinProject"),
          action: () => openExternal("https://crowdin.com/project/nodal"),
        },
        {
          label: L("TranslationSources"),
          action: () => openExternal("https://github.com/NEXTechTW/Nodal/blob/main/packages/app/src/locales/en.json"),
        },
      ],
    },
    {
      label: L("Help"),
      items: [
        { label: L("KeyboardShortcuts"), action: () => setShortcutsOpen(true), shortcut: "F1 / ?" },
        { divider: true },
        {
          label: L("OnlineDocs"),
          action: () => openExternal("https://github.com/NEXTechTW/Nodal/blob/main/docs/TUTORIAL.md"),
        },
        {
          label: L("JsonFormatSpec"),
          action: () => openExternal("https://github.com/NEXTechTW/Nodal/blob/main/docs/FORMAT.md"),
        },
        {
          label: L("GitHubRepo"),
          action: () => openExternal("https://github.com/NEXTechTW/Nodal"),
        },
      ],
    },
  ];

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const text = await f.text();
      loadMap(parseMapFile(text));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load that file.");
    }
  };

  return (
    <nav ref={barRef} className="menubar" aria-label="Menu bar">
      {/* Brand logo */}
      <div className="menu-logo">
        <LogoImage height={14} />
      </div>

      {menus.map((m) => (
        <div key={m.label} className="menu-wrap">
          <button
            type="button"
            className="menu-btn"
            aria-haspopup="menu"
            aria-expanded={open === m.label}
            onClick={() => setOpen(open === m.label ? null : m.label)}
          >
            {m.label}
          </button>
          {open === m.label && (
            <div className="menu-pop" role="menu" aria-label={`${m.label} menu`}>
              {m.items.map((it, idx) => {
                if ("divider" in it) {
                  return <div key={`div-${idx}`} className="menu-divider" />;
                }
                return (
                  <button
                    key={it.label}
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    disabled={it.disabled}
                    onClick={() => {
                      setOpen(null);
                      it.action();
                    }}
                  >
                    <span>{it.label}</span>
                    {it.shortcut && <span className="menu-shortcut">{it.shortcut}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ))}
      <span style={{ flex: 1 }} aria-hidden="true" />
      <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Load map JSON file" hidden onChange={onFile} />
    </nav>
  );
}
