import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { emptyMap, type StationSymbol, type StationTemplate } from "@nodal/core";
import { t, type UiLang } from "../i18n.js";
import { tauriInvoke } from "../externalLinks.js";
import {
  ASSET_CHANGED_EVENT,
  ASSET_STORAGE_KEY,
  DEFAULT_PALETTE_COLORS,
  MAX_LIBRARY_ASSETS,
  MAX_PALETTE_COLORS,
  createMarkAsset,
  createPaletteAsset,
  createTemplateAsset,
  defaultStationSymbol,
  emptyTemplateAsset,
  loadAssetLibrary,
  mergeAssetLibraries,
  normalizeAssetName,
  normalizePaletteColors,
  parseImportedAssets,
  saveAssetLibrary,
  serializeLibrary,
  type AssetKind,
  type LibraryAsset,
  type MarkAsset,
  type TemplateAsset,
} from "../assetLibrary.js";
import {
  executeAssetAction,
  requestAssetAction,
  type AssetAction,
} from "../assetBridge.js";
import { useEditor, type Theme } from "../store/useEditor.js";
import { StationMarkEditor } from "./StationMarkEditor.js";
import { StationSymbolArtwork } from "./StationSymbolArtwork.js";
import {
  AssetsIcon,
  CloseIcon,
  ExportIcon,
  LoadIcon,
  PlusIcon,
  TrashIcon,
} from "./Icons.js";

export type AssetManagerMode = "modal" | "window";
type AssetFilter = "all" | AssetKind;
type StatusTone = "success" | "error" | "info";

interface StatusNotice {
  code: string;
  tone: StatusTone;
  count?: number;
}

const DEFAULT_STYLE = emptyMap().style;
const MAX_IMPORT_BYTES = 2_000_000;
const TEMPLATE_NUMBER_FIELDS = {
  fontSize: { min: 1, max: 200, step: 1 },
  cornerRadius: { min: 0, max: 500, step: 1 },
  stationRadius: { min: 1, max: 100, step: 1 },
} as const;

/**
 * Open the Asset Manager as a native window in the desktop build, or fall
 * back to the in-page modal in the browser build.
 */
export function openAssetManager(fallbackOpen: () => void): void {
  const pending = tauriInvoke("open_asset_window");
  if (!pending) {
    fallbackOpen();
    return;
  }
  pending.catch(() => fallbackOpen());
}

function assetMessage(lang: UiLang, code: string, count?: number): string {
  const text = t(lang, code);
  return count === undefined ? text : text.replace("{count}", String(count));
}

function toColorInput(color: string): string {
  const hex = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) return hex.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{8}$/.test(hex)) return hex.slice(0, 7).toLowerCase();
  return "#000000";
}

function uniqueColor(colors: string[]): string {
  const used = new Set(colors.map((color) => color.toLowerCase()));
  for (const color of DEFAULT_PALETTE_COLORS) {
    if (!used.has(color.toLowerCase())) return color;
  }
  for (let i = 0; i < 512; i += 1) {
    const value = (colors.length * 131 + i * 977) % 0xffffff;
    const color = `#${value.toString(16).padStart(6, "0")}`;
    if (!used.has(color)) return color;
  }
  return "#000000";
}

function safeFilename(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
  return cleaned || "asset";
}

function downloadJson(filename: string, text: string): void {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function templateStyleOf(asset: TemplateAsset) {
  const style = asset.template.style ?? {};
  return {
    background: style.background ?? DEFAULT_STYLE.background,
    labelColor: style.labelColor ?? DEFAULT_STYLE.labelColor ?? "#000000",
    fontSize: style.fontSize ?? DEFAULT_STYLE.fontSize,
    cornerRadius: style.cornerRadius ?? DEFAULT_STYLE.cornerRadius,
    stationRadius:
      asset.template.stationRadius ?? style.stationRadius ?? DEFAULT_STYLE.stationRadius,
    fontFamily: style.fontFamily ?? DEFAULT_STYLE.fontFamily ?? "sans-serif",
    fontWeight: style.fontWeight ?? DEFAULT_STYLE.fontWeight ?? 500,
    fontStyle: style.fontStyle ?? DEFAULT_STYLE.fontStyle ?? "normal",
    letterSpacing: style.letterSpacing ?? DEFAULT_STYLE.letterSpacing ?? 0,
    textTransform: style.textTransform ?? DEFAULT_STYLE.textTransform ?? "none",
  };
}

function templateLineColors(asset: TemplateAsset): string[] {
  return asset.template.linePalette?.length
    ? asset.template.linePalette
    : DEFAULT_PALETTE_COLORS;
}

function kindLabel(lang: UiLang, kind: AssetKind): string {
  return t(
    lang,
    kind === "mark" ? "AssetMarks" : kind === "palette" ? "AssetPalettes" : "AssetTemplates",
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onCommit(value: number): void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => {
    setDraft(String(value));
  }, [value]);
  const commit = () => {
    const parsed = Number(draft);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };
  return (
    <label className="asset-field">
      <span>{label}</span>
      <input
        type="number"
        className="prop-input"
        min={min}
        max={max}
        step={step}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setDraft(String(value));
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

function PaletteSwatchEditor({
  colors,
  lang,
  minColors = 1,
  onChange,
}: {
  colors: string[];
  lang: UiLang;
  minColors?: number;
  onChange(colors: string[]): void;
}) {
  const tr = (key: string) => t(lang, key);
  return (
    <div className="asset-swatch-editor">
      <div className="asset-swatches">
        {colors.map((color, index) => (
          <div className="asset-swatch-row" key={index}>
            <input
              type="color"
              value={toColorInput(color)}
              aria-label={`${tr("Color")} ${index + 1}`}
              onChange={(event) => {
                const next = [...colors];
                next[index] = event.target.value;
                onChange(next);
              }}
            />
            <code>{color}</code>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              disabled={colors.length <= minColors}
              aria-label={`${tr("AssetRemoveColor")} ${index + 1}`}
              onClick={() => onChange(colors.filter((_, itemIndex) => itemIndex !== index))}
            >
              <TrashIcon width={13} height={13} />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="btn btn-sm asset-add-color"
        disabled={colors.length >= MAX_PALETTE_COLORS}
        onClick={() => onChange([...colors, uniqueColor(colors)])}
      >
        <PlusIcon width={12} height={12} /> {tr("AssetAddColor")}
      </button>
    </div>
  );
}

function AssetKindIcon({ asset }: { asset: LibraryAsset }) {
  if (asset.kind === "mark") {
    return (
      <svg viewBox="-32 -32 64 64" className="asset-mini-mark" aria-hidden="true">
        <StationSymbolArtwork symbol={asset.symbol} />
      </svg>
    );
  }
  if (asset.kind === "palette") {
    return (
      <span className="asset-mini-swatches" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <span
            key={index}
            style={{ background: asset.colors[index % asset.colors.length] ?? "#000000" }}
          />
        ))}
      </span>
    );
  }
  const style = templateStyleOf(asset);
  return (
    <span
      className="asset-mini-template"
      style={{ background: style.background }}
      aria-hidden="true"
    >
      {templateLineColors(asset)
        .slice(0, 3)
        .map((color, index) => (
          <span key={index} style={{ background: color }} />
        ))}
    </span>
  );
}

function TemplatePreview({ asset, label }: { asset: TemplateAsset; label: string }) {
  const style = templateStyleOf(asset);
  const colors = templateLineColors(asset);
  const primary = colors[0] ?? "#1473e6";
  const secondary = colors[1] ?? primary;
  const tertiary = colors[2] ?? secondary;
  const radius = Math.max(2, Math.min(14, style.stationRadius));
  const transform =
    style.textTransform === "uppercase" || style.textTransform === "lowercase"
      ? style.textTransform
      : "none";
  return (
    <svg className="asset-template-preview" viewBox="0 0 320 160" role="img" aria-label={label}>
      <rect width="320" height="160" fill={style.background} />
      <path
        d="M18 116h72l38-38h104l32 38h40"
        fill="none"
        stroke={primary}
        strokeWidth={10}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M92 14v42l34 26h88l34-34h56"
        fill="none"
        stroke={secondary}
        strokeWidth={8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M38 14v52l32 36h42"
        fill="none"
        stroke={tertiary}
        strokeWidth={7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {[
        [90, 116],
        [128, 78],
        [232, 78],
        [90, 56],
        [126, 82],
        [250, 48],
      ].map(([x, y], index) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r={radius}
          fill={style.background}
          stroke={style.labelColor}
          strokeWidth={2}
        />
      ))}
      <text
        x="16"
        y="149"
        fill={style.labelColor}
        fontSize={Math.max(10, Math.min(22, style.fontSize))}
        fontFamily={style.fontFamily}
        fontWeight={style.fontWeight}
        fontStyle={style.fontStyle === "italic" ? "italic" : "normal"}
        letterSpacing={style.letterSpacing}
        style={{ textTransform: transform }}
      >
        {label}
      </text>
    </svg>
  );
}

export function AssetManager({
  onClose,
  mode = "modal",
}: {
  onClose?: () => void;
  mode?: AssetManagerMode;
}) {
  const uiLang = useEditor((s) => s.uiLang);
  const theme = useEditor((s) => s.theme);
  const setTheme = useEditor((s) => s.setTheme);
  const setUiLang = useEditor((s) => s.setUiLang);
  const tr = (key: string) => t(uiLang, key);

  const [assets, setAssets] = useState<LibraryAsset[]>(() => loadAssetLibrary());
  const assetsRef = useRef(assets);
  const [activeKind, setActiveKind] = useState<AssetFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingMark, setEditingMark] = useState<{
    asset: MarkAsset | null;
    symbol: StationSymbol;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusNotice | null>(null);
  const [busy, setBusy] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => {
    const next = loadAssetLibrary();
    assetsRef.current = next;
    setAssets(next);
  }, []);

  const commitAssets = useCallback((next: LibraryAsset[]) => {
    const saved = saveAssetLibrary(next);
    assetsRef.current = saved;
    setAssets(saved);
    return saved;
  }, []);

  const updateAsset = useCallback(
    (id: string, update: (asset: LibraryAsset) => LibraryAsset) => {
      const current = assetsRef.current;
      const next = current.map((asset) => (asset.id === id ? update(asset) : asset));
      commitAssets(next);
    },
    [commitAssets],
  );

  useEffect(() => {
    if (mode === "window") {
      document.documentElement.dataset["theme"] = theme;
    }
  }, [mode, theme]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === ASSET_STORAGE_KEY) {
        refresh();
      } else if (event.key === "nodal:theme" && event.newValue) {
        setTheme(event.newValue as Theme);
      } else if (event.key === "nodal:uillang" && event.newValue) {
        setUiLang(event.newValue as UiLang);
      }
    };
    const onLocalChange = () => refresh();
    window.addEventListener("storage", onStorage);
    window.addEventListener(ASSET_CHANGED_EVENT, onLocalChange);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(ASSET_CHANGED_EVENT, onLocalChange);
    };
  }, [refresh, setTheme, setUiLang]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || editingMark) return;
      if (event.key === "Escape" && mode === "modal" && onClose) {
        onClose();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, onClose, editingMark]);

  const counts = useMemo(
    () => ({
      all: assets.length,
      mark: assets.filter((asset) => asset.kind === "mark").length,
      palette: assets.filter((asset) => asset.kind === "palette").length,
      template: assets.filter((asset) => asset.kind === "template").length,
    }),
    [assets],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return assets.filter((asset) => {
      if (activeKind !== "all" && asset.kind !== activeKind) return false;
      if (!query) return true;
      const details =
        asset.kind === "mark"
          ? asset.symbol.name
          : asset.kind === "palette"
            ? asset.colors.join(" ")
            : [asset.template.name, asset.template.description ?? "", (asset.template.linePalette ?? []).join(" ")].join(
                " ",
              );
      return [asset.name, asset.kind, details].join(" ").toLowerCase().includes(query);
    });
  }, [assets, activeKind, search]);

  useEffect(() => {
    if (filtered.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !filtered.some((asset) => asset.id === selectedId)) {
      setSelectedId(filtered[0]!.id);
    }
  }, [filtered, selectedId]);

  const selected = assets.find((asset) => asset.id === selectedId) ?? null;
  const selectedDescription =
    selected?.kind === "template" ? (selected.template.description ?? "") : "";

  useEffect(() => {
    setNameDraft(selected?.name ?? "");
    setDescriptionDraft(selectedDescription);
    setConfirmDelete(null);
  }, [selected?.id, selected?.name, selectedDescription]);

  const navItems: { id: AssetFilter; label: string; count: number }[] = [
    { id: "all", label: tr("All"), count: counts.all },
    { id: "mark", label: tr("AssetMarks"), count: counts.mark },
    { id: "palette", label: tr("AssetPalettes"), count: counts.palette },
    { id: "template", label: tr("AssetTemplates"), count: counts.template },
  ];
  const activeNavLabel = navItems.find((item) => item.id === activeKind)?.label ?? tr("All");

  const addNewAsset = (asset: LibraryAsset) => {
    if (assetsRef.current.length >= MAX_LIBRARY_ASSETS) {
      setStatus({ code: "AssetActionFailed", tone: "error" });
      return;
    }
    commitAssets([...assetsRef.current, asset]);
    setSearch("");
    setActiveKind(asset.kind);
    setSelectedId(asset.id);
    setStatus({ code: "AssetSaved", tone: "success" });
  };

  const createNewMark = () => {
    setSearch("");
    setActiveKind("mark");
    setEditingMark({
      asset: null,
      symbol: defaultStationSymbol(t(uiLang, "AssetNewMarkName")),
    });
  };

  const createNewPalette = () => {
    addNewAsset(createPaletteAsset(t(uiLang, "AssetNewPaletteName")));
  };

  const createNewTemplate = () => {
    addNewAsset(emptyTemplateAsset(t(uiLang, "AssetNewTemplateName")));
  };

  const handleCapture = async (target: AssetKind) => {
    if (busy) return;
    setBusy(true);
    try {
      const action: AssetAction = { type: "capture-map", target };
      const result =
        mode === "window" ? await requestAssetAction(action) : executeAssetAction(action);
      setStatus({ code: result.code, tone: result.ok ? "success" : "error" });
      if (result.ok) {
        const next = loadAssetLibrary();
        assetsRef.current = next;
        setAssets(next);
        const firstId = result.assetIds?.[0];
        if (firstId) {
          setSearch("");
          setActiveKind(target);
          setSelectedId(firstId);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async () => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      const action: AssetAction =
        selected.kind === "mark"
          ? { type: "apply-mark", symbol: selected.symbol }
          : selected.kind === "palette"
            ? { type: "apply-palette", name: selected.name, colors: selected.colors }
            : { type: "apply-template", template: selected.template };
      const result =
        mode === "window" ? await requestAssetAction(action) : executeAssetAction(action);
      setStatus({ code: result.code, tone: result.ok ? "success" : "error" });
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = () => {
    if (!selected) return;
    const copyName = `${selected.name} (${tr("AssetCopySuffix")})`;
    const copy: LibraryAsset =
      selected.kind === "mark"
        ? createMarkAsset(copyName, selected.symbol)
        : selected.kind === "palette"
          ? createPaletteAsset(copyName, selected.colors)
          : createTemplateAsset(copyName, selected.template);
    addNewAsset(copy);
  };

  const handleDelete = () => {
    if (!selected) return;
    if (confirmDelete !== selected.id) {
      setConfirmDelete(selected.id);
      return;
    }
    const next = assetsRef.current.filter((asset) => asset.id !== selected.id);
    commitAssets(next);
    setConfirmDelete(null);
    setStatus({ code: "AssetDeleted", tone: "success" });
  };

  const handleExportLibrary = () => {
    if (assetsRef.current.length === 0) return;
    downloadJson("nodal-assets.json", serializeLibrary(assetsRef.current));
    setStatus({ code: "AssetExportDone", tone: "success" });
  };

  const handleExportSelected = () => {
    if (!selected) return;
    downloadJson(
      `${safeFilename(selected.name)}.json`,
      serializeLibrary([selected]),
    );
    setStatus({ code: "AssetExportDone", tone: "success" });
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setStatus({ code: "AssetImportFailed", tone: "error" });
      return;
    }
    try {
      const fallbackName = file.name.replace(/\.[^.]+$/, "").trim();
      const imported = parseImportedAssets(await file.text(), fallbackName);
      if (imported.length === 0) {
        setStatus({ code: "AssetImportFailed", tone: "error" });
        return;
      }
      const merged = mergeAssetLibraries(assetsRef.current, imported);
      if (merged.added.length === 0) {
        setStatus({ code: "AssetImportFailed", tone: "error" });
        return;
      }
      commitAssets(merged.assets);
      setSearch("");
      setActiveKind(merged.added[0]!.kind);
      setSelectedId(merged.added[0]!.id);
      setStatus({ code: "AssetImportDone", count: merged.added.length, tone: "success" });
    } catch {
      setStatus({ code: "AssetImportFailed", tone: "error" });
    }
  };

  const commitName = () => {
    if (!selected) return;
    const clean = normalizeAssetName(nameDraft);
    if (!clean) {
      setNameDraft(selected.name);
      return;
    }
    if (clean === selected.name) {
      setNameDraft(selected.name);
      return;
    }
    updateAsset(selected.id, (asset) => ({ ...asset, name: clean }));
    setStatus({ code: "AssetSaved", tone: "success" });
  };

  const commitDescription = () => {
    if (!selected || selected.kind !== "template") return;
    const clean = descriptionDraft.trim().slice(0, 300);
    const current = selected.template.description ?? "";
    if (clean === current) {
      setDescriptionDraft(current);
      return;
    }
    updateAsset(selected.id, (asset) => {
      if (asset.kind !== "template") return asset;
      const template: StationTemplate = { ...asset.template };
      if (clean) template.description = clean;
      else delete template.description;
      return { ...asset, template };
    });
    setStatus({ code: "AssetSaved", tone: "success" });
  };

  const updateTemplate = (
    asset: TemplateAsset,
    update: (template: StationTemplate) => StationTemplate,
  ) => {
    updateAsset(asset.id, (current) =>
      current.kind === "template" ? { ...current, template: update(current.template) } : current,
    );
    setStatus({ code: "AssetSaved", tone: "success" });
  };

  const updateTemplateStyle = (
    asset: TemplateAsset,
    patch: Partial<NonNullable<StationTemplate["style"]>>,
  ) => {
    updateTemplate(asset, (template) => ({
      ...template,
      style: { ...(template.style ?? {}), ...patch },
    }));
  };

  const updateTemplateLineColors = (asset: TemplateAsset, colors: string[]) => {
    const clean = normalizePaletteColors(colors);
    updateAsset(asset.id, (current) => {
      if (current.kind !== "template") return current;
      const template: StationTemplate = { ...current.template };
      if (clean.length) template.linePalette = clean;
      else delete template.linePalette;
      return { ...current, template };
    });
    setStatus({ code: "AssetSaved", tone: "success" });
  };

  const openMarkEditor = (asset: MarkAsset) => {
    setEditingMark({ asset, symbol: asset.symbol });
  };

  const handleMarkSave = (symbol: StationSymbol) => {
    if (!editingMark) return;
    const existing = editingMark.asset;
    const savedAsset = createMarkAsset(symbol.name, symbol, existing ? existing.id : undefined);
    const current = assetsRef.current;
    const exists = current.some((asset) => asset.id === savedAsset.id);
    if (!exists && current.length >= MAX_LIBRARY_ASSETS) {
      setStatus({ code: "AssetActionFailed", tone: "error" });
      return;
    }
    commitAssets(
      exists
        ? current.map((asset) => (asset.id === savedAsset.id ? savedAsset : asset))
        : [...current, savedAsset],
    );
    setSearch("");
    setActiveKind("mark");
    setSelectedId(savedAsset.id);
    setStatus({ code: "AssetSaved", tone: "success" });
  };

  const renderDetail = () => {
    if (!selected) {
      return <div className="ext-detail-empty">{tr("AssetSelectPrompt")}</div>;
    }
    const confirming = confirmDelete === selected.id;
    return (
      <>
        <div className="ext-detail-head">
          <div className="ext-detail-icon asset-detail-icon" aria-hidden="true">
            <AssetKindIcon asset={selected} />
          </div>
          <div className="ext-detail-heading">
            <div className="ext-detail-title-row">
              <h4 className="ext-detail-title">{selected.name}</h4>
            </div>
            <div className="ext-detail-byline">
              <span>{kindLabel(uiLang, selected.kind)}</span>
            </div>
          </div>
        </div>

        <div className="asset-detail-actions">
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={busy}
            onClick={() => void handleApply()}
          >
            {tr("AssetApply")}
          </button>
          {selected.kind === "mark" && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => openMarkEditor(selected)}
            >
              {tr("AssetEditMark")}
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={handleDuplicate}>
            {tr("Duplicate")}
          </button>
          <button type="button" className="btn btn-sm" onClick={handleExportSelected}>
            <ExportIcon width={13} height={13} /> {tr("Export")}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${confirming ? "btn-danger" : ""}`}
            onClick={handleDelete}
          >
            <TrashIcon width={13} height={13} />{" "}
            {confirming ? tr("AssetConfirmDelete") : tr("Delete")}
          </button>
        </div>

        <label className="asset-field">
          <span>{tr("AssetName")}</span>
          <input
            className="prop-input"
            value={nameDraft}
            maxLength={100}
            onChange={(event) => setNameDraft(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              } else if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                setNameDraft(selected.name);
                event.currentTarget.blur();
              }
            }}
          />
        </label>

        {selected.kind === "mark" && (
          <div className="ext-detail-section">
            <h5>{tr("AssetPreview")}</h5>
            <div className="asset-mark-stage">
              <svg
                viewBox="-32 -32 64 64"
                role="img"
                aria-label={selected.name}
              >
                <StationSymbolArtwork symbol={selected.symbol} />
              </svg>
            </div>
            <p className="asset-hint">
              {assetMessage(uiLang, "AssetLayerCount", selected.symbol.layers.length)}
            </p>
            <p className="asset-hint">{tr("AssetApplyMarkHint")}</p>
          </div>
        )}

        {selected.kind === "palette" && (
          <div className="ext-detail-section">
            <h5>{tr("AssetColors")}</h5>
            <div className="asset-palette-strip" aria-hidden="true">
              {selected.colors.map((color, index) => (
                <span key={index} style={{ background: color }} />
              ))}
            </div>
            <PaletteSwatchEditor
              colors={selected.colors}
              lang={uiLang}
              onChange={(colors) => {
                const clean = normalizePaletteColors(colors);
                if (clean.length === 0) return;
                updateAsset(selected.id, (asset) =>
                  asset.kind === "palette" ? { ...asset, colors: clean } : asset,
                );
                setStatus({ code: "AssetSaved", tone: "success" });
              }}
            />
            <p className="asset-hint">
              {assetMessage(uiLang, "AssetColorCount", selected.colors.length)}
            </p>
            <p className="asset-hint">{tr("AssetApplyPaletteHint")}</p>
          </div>
        )}

        {selected.kind === "template" && (
          <>
            <div className="ext-detail-section">
              <h5>{tr("AssetPreview")}</h5>
              <TemplatePreview asset={selected} label={tr("AssetPreview")} />
              <p className="asset-hint">{tr("AssetApplyTemplateHint")}</p>
            </div>

            <div className="ext-detail-section">
              <h5>{tr("AssetTemplateStyle")}</h5>
              <div className="asset-fields">
                <label className="asset-field">
                  <span>{tr("Background")}</span>
                  <div className="asset-color-input">
                    <input
                      type="color"
                      value={toColorInput(templateStyleOf(selected).background)}
                      aria-label={tr("Background")}
                      onChange={(event) =>
                        updateTemplateStyle(selected, { background: event.target.value })
                      }
                    />
                    <code>{templateStyleOf(selected).background}</code>
                  </div>
                </label>
                <label className="asset-field">
                  <span>{tr("TextColor")}</span>
                  <div className="asset-color-input">
                    <input
                      type="color"
                      value={toColorInput(templateStyleOf(selected).labelColor)}
                      aria-label={tr("TextColor")}
                      onChange={(event) =>
                        updateTemplateStyle(selected, { labelColor: event.target.value })
                      }
                    />
                    <code>{templateStyleOf(selected).labelColor}</code>
                  </div>
                </label>
                <NumberField
                  label={tr("FontSize")}
                  value={templateStyleOf(selected).fontSize}
                  min={TEMPLATE_NUMBER_FIELDS.fontSize.min}
                  max={TEMPLATE_NUMBER_FIELDS.fontSize.max}
                  step={TEMPLATE_NUMBER_FIELDS.fontSize.step}
                  onCommit={(value) => updateTemplateStyle(selected, { fontSize: value })}
                />
                <NumberField
                  label={tr("CornerRadius")}
                  value={templateStyleOf(selected).cornerRadius}
                  min={TEMPLATE_NUMBER_FIELDS.cornerRadius.min}
                  max={TEMPLATE_NUMBER_FIELDS.cornerRadius.max}
                  step={TEMPLATE_NUMBER_FIELDS.cornerRadius.step}
                  onCommit={(value) => updateTemplateStyle(selected, { cornerRadius: value })}
                />
                <NumberField
                  label={tr("StationSize")}
                  value={templateStyleOf(selected).stationRadius}
                  min={TEMPLATE_NUMBER_FIELDS.stationRadius.min}
                  max={TEMPLATE_NUMBER_FIELDS.stationRadius.max}
                  step={TEMPLATE_NUMBER_FIELDS.stationRadius.step}
                  onCommit={(value) =>
                    updateTemplate(selected, (template) => ({
                      ...template,
                      stationRadius: value,
                    }))
                  }
                />
              </div>
              <label className="asset-field">
                <span>{tr("AssetDescription")}</span>
                <textarea
                  className="prop-input"
                  rows={2}
                  maxLength={300}
                  aria-label={tr("AssetDescription")}
                  placeholder={tr("AssetTemplateDescriptionPlaceholder")}
                  value={descriptionDraft}
                  onChange={(event) => setDescriptionDraft(event.target.value)}
                  onBlur={commitDescription}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault();
                      event.stopPropagation();
                      setDescriptionDraft(selectedDescription);
                      event.currentTarget.blur();
                    }
                  }}
                />
              </label>
            </div>

            <div className="ext-detail-section">
              <h5>{tr("AssetLinePalette")}</h5>
              <PaletteSwatchEditor
                colors={selected.template.linePalette ?? []}
                lang={uiLang}
                minColors={0}
                onChange={(colors) => updateTemplateLineColors(selected, colors)}
              />
            </div>
          </>
        )}
      </>
    );
  };

  const shell = (
    <div className={`ext-win asset-win ${mode === "window" ? "is-standalone" : "is-modal"}`}>
      <aside className="ext-sidebar" aria-label={tr("AssetBrowse")}>
        <div className="ext-brand">
          <div className="ext-brand-icon" aria-hidden="true">
            <AssetsIcon width={17} height={17} />
          </div>
          <div className="ext-brand-text">
            <h2 id="asset-manager-title" className="ext-brand-title">
              {tr("AssetManagerTitle")}
            </h2>
            <span className="ext-brand-meta">{assetMessage(uiLang, "AssetCount", assets.length)}</span>
          </div>
        </div>

        <div className="ext-search-box">
          <svg
            className="ext-search-icon"
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={searchRef}
            type="search"
            className="ext-search-input"
            aria-label={tr("AssetSearch")}
            placeholder={tr("AssetSearch")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            autoFocus={mode === "modal"}
          />
          {search ? (
            <button
              type="button"
              className="ext-search-clear"
              aria-label={tr("ClearFilter")}
              onClick={() => setSearch("")}
            >
              <CloseIcon width={12} height={12} />
            </button>
          ) : (
            <kbd className="ext-search-kbd" aria-hidden="true">
              Ctrl+K
            </kbd>
          )}
        </div>

        <nav className="ext-nav" role="tablist" aria-label={tr("AssetBrowse")}>
          <div className="ext-nav-group-label">{tr("AssetBrowse")}</div>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeKind === item.id}
              className={`ext-nav-item ${activeKind === item.id ? "is-active" : ""}`}
              onClick={() => {
                setActiveKind(item.id);
                setConfirmDelete(null);
              }}
            >
              <span className="ext-nav-label">{item.label}</span>
              <span className="ext-nav-count">{item.count}</span>
            </button>
          ))}

          <div className="ext-nav-group-label" style={{ marginTop: 12 }}>
            {tr("AssetCreate")}
          </div>
          <button
            type="button"
            className="ext-nav-item asset-side-action"
            onClick={createNewMark}
          >
            <PlusIcon width={13} height={13} />
            <span className="ext-nav-label">{tr("AssetNewMark")}</span>
          </button>
          <button
            type="button"
            className="ext-nav-item asset-side-action"
            onClick={createNewPalette}
          >
            <PlusIcon width={13} height={13} />
            <span className="ext-nav-label">{tr("AssetNewPalette")}</span>
          </button>
          <button
            type="button"
            className="ext-nav-item asset-side-action"
            onClick={createNewTemplate}
          >
            <PlusIcon width={13} height={13} />
            <span className="ext-nav-label">{tr("AssetNewTemplate")}</span>
          </button>

          <div className="ext-nav-group-label" style={{ marginTop: 12 }}>
            {tr("AssetFromMap")}
          </div>
          <p className="asset-side-note">{tr("AssetFromMapHint")}</p>
          <button
            type="button"
            className="ext-nav-item asset-side-action"
            disabled={busy}
            onClick={() => void handleCapture("mark")}
          >
            <span className="ext-nav-label">{tr("AssetCaptureMarks")}</span>
          </button>
          <button
            type="button"
            className="ext-nav-item asset-side-action"
            disabled={busy}
            onClick={() => void handleCapture("palette")}
          >
            <span className="ext-nav-label">{tr("AssetCapturePalette")}</span>
          </button>
          <button
            type="button"
            className="ext-nav-item asset-side-action"
            disabled={busy}
            onClick={() => void handleCapture("template")}
          >
            <span className="ext-nav-label">{tr("AssetCaptureTemplate")}</span>
          </button>
        </nav>

        <div className="ext-sidebar-footer">
          <div className="ext-batch-row">
            <button
              type="button"
              className="ext-text-btn asset-text-btn"
              onClick={() => fileRef.current?.click()}
            >
              <LoadIcon width={12} height={12} /> {tr("AssetImport")}
            </button>
            <button
              type="button"
              className="ext-text-btn asset-text-btn"
              disabled={assets.length === 0}
              onClick={handleExportLibrary}
            >
              <ExportIcon width={12} height={12} /> {tr("AssetExportLibrary")}
            </button>
          </div>
          <span className="ext-sync-note">{tr("AssetStoredNote")}</span>
        </div>
      </aside>

      <div className="ext-main">
        <header className="ext-topbar">
          <div className="ext-topbar-left">
            <h3 className="ext-section-title">{activeNavLabel}</h3>
            <span className="ext-result-count">{filtered.length}</span>
          </div>
          <div className="ext-topbar-actions">
            {mode === "modal" && onClose && (
              <button
                type="button"
                className="ext-close-btn"
                onClick={onClose}
                aria-label={tr("Close")}
                title={tr("Close")}
              >
                <CloseIcon width={15} height={15} />
              </button>
            )}
          </div>
        </header>

        {status && (
          <div
            className={`asset-status is-${status.tone}`}
            role={status.tone === "error" ? "alert" : "status"}
          >
            {assetMessage(uiLang, status.code, status.count)}
          </div>
        )}

        <div className="ext-workspace">
          <div className="ext-list-pane asset-list-pane" role="listbox" aria-label={tr("AssetListLabel")}>
            {filtered.length === 0 ? (
              <div className="ext-empty">
                <div className="asset-empty-icon" aria-hidden="true">
                  <AssetsIcon width={22} height={22} />
                </div>
                <p className="ext-empty-title">
                  {tr(assets.length === 0 ? "AssetEmptyTitle" : "AssetNoResults")}
                </p>
                <p className="ext-empty-sub">
                  {tr(assets.length === 0 ? "AssetEmptySub" : "AssetNoResultsSub")}
                </p>
                {assets.length === 0 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ marginTop: 12 }}
                    onClick={createNewMark}
                  >
                    {tr("AssetNewMark")}
                  </button>
                )}
              </div>
            ) : (
              filtered.map((asset) => {
                const isSelected = asset.id === selectedId;
                const meta =
                  asset.kind === "mark"
                    ? assetMessage(uiLang, "AssetLayerCount", asset.symbol.layers.length)
                    : asset.kind === "palette"
                      ? assetMessage(uiLang, "AssetColorCount", asset.colors.length)
                      : asset.template.description || tr("AssetTemplates");
                return (
                  <button
                    key={asset.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`ext-row asset-row ${isSelected ? "is-selected" : ""}`}
                    onClick={() => {
                      setSelectedId(asset.id);
                      setConfirmDelete(null);
                    }}
                  >
                    <span className="ext-row-icon" aria-hidden="true">
                      <AssetKindIcon asset={asset} />
                    </span>
                    <span className="ext-row-body">
                      <span className="ext-row-top">
                        <span className="ext-row-name">{asset.name}</span>
                      </span>
                      <span className="asset-row-meta">{meta}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <aside className="ext-detail-pane" aria-label={tr("AssetPreview")}>
            {renderDetail()}
          </aside>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        aria-label={tr("AssetImportFile")}
        hidden
        onChange={(event) => void handleImport(event)}
      />

      {editingMark && (
        <StationMarkEditor
          symbol={editingMark.symbol}
          onClose={() => setEditingMark(null)}
          onSave={handleMarkSave}
        />
      )}
    </div>
  );

  if (mode === "window") return shell;

  return (
    <div
      className="addon-modal-backdrop asset-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-manager-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && onClose) onClose();
      }}
    >
      {shell}
    </div>
  );
}
