import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t } from "../i18n.js";
import { useEditor } from "../store/useEditor.js";
import { ThemePicker } from "./ThemePicker.js";

export type AddonCategory = "all" | "transit" | "localization" | "integrations" | "templates" | "enabled";

export interface AddonMetadata {
  id: string;
  name: string;
  version: string;
  author: string;
  githubUrl?: string;
  category: "transit" | "localization" | "integrations" | "templates";
  source: "core" | "official" | "community";
  desc: string;
  longDesc?: string;
  features?: string[];
  tags: string[];
  defaultEnabled?: boolean;
}

// Loaded online from the addon's repo — nothing bundled.
// Falls back to an empty list offline.
const REMOTE_MANIFESTS = [
  "https://cdn.jsdelivr.net/gh/xft0729/nodal-addon-theme@main/addon.json",
];

type TauriInternals = {
  invoke?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
};

export function isTauriDesktop(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as Window & { __TAURI_INTERNALS__?: TauriInternals };
  return typeof w.__TAURI_INTERNALS__?.invoke === "function";
}

/**
 * Opens the Addon Manager as an external native window on the Windows/desktop
 * Tauri build, or falls back to the in-page modal on the web.
 */
export function openAddonManager(fallbackOpen: () => void): void {
  const w = window as Window & { __TAURI_INTERNALS__?: TauriInternals };
  if (typeof w.__TAURI_INTERNALS__?.invoke === "function") {
    w.__TAURI_INTERNALS__
      .invoke("open_addon_window")
      .catch(() => fallbackOpen());
    return;
  }
  fallbackOpen();
}

function normalizeAddon(raw: unknown): AddonMetadata | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Partial<AddonMetadata>;
  if (!obj.id || !obj.name) return null;
  const validCategories = ["transit", "localization", "integrations", "templates"] as const;
  const validSources = ["core", "official", "community"] as const;
  const out: AddonMetadata = {
    id: String(obj.id),
    name: String(obj.name),
    version: String(obj.version ?? "1.0.0"),
    author: String(obj.author ?? "community").replace(/^@/, ""),
    category: validCategories.includes(obj.category as (typeof validCategories)[number])
      ? (obj.category as AddonMetadata["category"])
      : "integrations",
    source: validSources.includes(obj.source as (typeof validSources)[number])
      ? (obj.source as AddonMetadata["source"])
      : "community",
    desc: String(obj.desc ?? ""),
    tags: Array.isArray(obj.tags) ? obj.tags.map(String) : [],
    defaultEnabled: obj.defaultEnabled !== false,
  };
  if (typeof obj.githubUrl === "string") out.githubUrl = obj.githubUrl;
  if (typeof obj.longDesc === "string") out.longDesc = obj.longDesc;
  if (Array.isArray(obj.features)) out.features = obj.features.map(String);
  return out;
}

function CategoryIcon({ category, size = 18 }: { category: AddonMetadata["category"]; size?: number }) {
  if (category === "transit") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="14" rx="2" />
        <path d="M4 11h16" />
        <path d="M12 4v7" />
        <path d="m8 18-3 3" />
        <path d="m16 18 3 3" />
      </svg>
    );
  }
  if (category === "localization") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
        <path d="M2 12h20" />
      </svg>
    );
  }
  if (category === "templates") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
    </svg>
  );
}

function GitHubMark({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  );
}

export function AddonManager({
  onClose,
  mode = "modal",
}: {
  onClose?: () => void;
  mode?: "modal" | "window";
}) {
  const uiLang = useEditor((s) => s.uiLang);
  const theme = useEditor((s) => s.theme);
  const setTheme = useEditor((s) => s.setTheme);
  const setUiLang = useEditor((s) => s.setUiLang);
  const tr = (k: string) => t(uiLang, k);

  const [enabled, setEnabled] = useState<Record<string, boolean>>(() => {
    try {
      const stored = localStorage.getItem("nodal:addons");
      if (stored) return JSON.parse(stored) as Record<string, boolean>;
    } catch {
      /* ignore */
    }
    return {};
  });

  const [catalog, setCatalog] = useState<AddonMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [activeCategory, setActiveCategory] = useState<AddonCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Sync theme in standalone window mode
  useEffect(() => {
    if (mode !== "window") return;
    document.documentElement.dataset["theme"] = theme;
  }, [mode, theme]);

  // Listen for cross-window localStorage updates (theme, lang, addons)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "nodal:addons" && e.newValue) {
        try {
          setEnabled(JSON.parse(e.newValue) as Record<string, boolean>);
        } catch {
          /* ignore */
        }
      } else if (e.key === "nodal:theme" && e.newValue) {
        setTheme(e.newValue as typeof theme);
      } else if (e.key === "nodal:uillang" && e.newValue) {
        setUiLang(e.newValue as typeof uiLang);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [setTheme, setUiLang]);

  const fetchRegistry = useCallback(async () => {
    setLoading(true);
    setFetchError(false);
    try {
      const results = await Promise.all(
        REMOTE_MANIFESTS.map((url) =>
          fetch(url)
            .then((r) => (r.ok ? r.json() : null))
            .then(normalizeAddon)
            .catch(() => null),
        ),
      );
      const valid = results.filter((a): a is AddonMetadata => a !== null);
      setCatalog(valid);
      if (valid.length === 0) setFetchError(true);
    } catch {
      setCatalog([]);
      setFetchError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRegistry();
  }, [fetchRegistry]);

  // Persist addon toggle changes and notify same-window listeners
  useEffect(() => {
    try {
      localStorage.setItem("nodal:addons", JSON.stringify(enabled));
      window.dispatchEvent(new CustomEvent("nodal:addons-changed"));
    } catch {
      /* ignore */
    }
  }, [enabled]);

  // Keyboard shortcuts: Esc closes modal; Ctrl+K focuses search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mode === "modal" && onClose) {
        onClose();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mode, onClose]);

  const toggle = (id: string) => {
    setEnabled((prev) => ({ ...prev, [id]: prev[id] === false ? true : false }));
  };

  const enableAll = () => {
    const next: Record<string, boolean> = { ...enabled };
    for (const item of catalog) next[item.id] = true;
    setEnabled(next);
  };

  const disableAll = () => {
    const next: Record<string, boolean> = { ...enabled };
    for (const item of catalog) next[item.id] = false;
    setEnabled(next);
  };

  const filteredAddons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((addon) => {
      if (activeCategory === "enabled") {
        if (enabled[addon.id] === false) return false;
      } else if (activeCategory !== "all") {
        if (addon.category !== activeCategory) return false;
      }
      if (q) {
        const hay = [addon.name, addon.desc, addon.author, addon.id, ...addon.tags]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog, activeCategory, searchQuery, enabled]);

  // Keep a sensible selection for the detail pane
  useEffect(() => {
    if (filteredAddons.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !filteredAddons.some((a) => a.id === selectedId)) {
      setSelectedId(filteredAddons[0]!.id);
    }
  }, [filteredAddons, selectedId]);

  const counts = useMemo(() => {
    const c = {
      all: catalog.length,
      transit: 0,
      localization: 0,
      integrations: 0,
      templates: 0,
      enabled: 0,
    };
    for (const a of catalog) {
      c[a.category]++;
      if (enabled[a.id] !== false) c.enabled++;
    }
    return c;
  }, [catalog, enabled]);

  const selectedAddon = filteredAddons.find((a) => a.id === selectedId) ?? null;

  const navItems: { id: AddonCategory; label: string; count: number }[] = [
    { id: "all", label: tr("All"), count: counts.all },
    { id: "enabled", label: tr("ActiveOnly"), count: counts.enabled },
    { id: "transit", label: tr("TransitDesign"), count: counts.transit },
    { id: "localization", label: tr("LocalizationFonts"), count: counts.localization },
    { id: "integrations", label: tr("Integrations"), count: counts.integrations },
    { id: "templates", label: tr("Templates"), count: counts.templates },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeCategory)?.label ?? tr("All");

  const shell = (
    <div className={`ext-win ${mode === "window" ? "is-standalone" : "is-modal"}`}>
      {/* Left Sidebar */}
      <aside className="ext-sidebar" aria-label="Addon categories">
        <div className="ext-brand">
          <div className="ext-brand-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
          </div>
          <div className="ext-brand-text">
            <h2 id="addon-manager-title" className="ext-brand-title">
              {tr("AddonsModalTitle")}
            </h2>
            <span className="ext-brand-meta">
              {counts.enabled} {tr("Of")} {catalog.length} {tr("ActivePacksCount")}
            </span>
          </div>
        </div>

        <div className="ext-search-box">
          <svg className="ext-search-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={searchRef}
            type="text"
            className="ext-search-input"
            placeholder={tr("SearchAddons")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus={mode === "modal"}
          />
          {searchQuery ? (
            <button
              type="button"
              className="ext-search-clear"
              onClick={() => setSearchQuery("")}
              aria-label={tr("ClearFilter")}
            >
              ×
            </button>
          ) : (
            <kbd className="ext-search-kbd" aria-hidden="true">Ctrl+K</kbd>
          )}
        </div>

        <nav className="ext-nav" role="tablist" aria-label="Filter addons">
          <div className="ext-nav-group-label">Browse</div>
          {navItems.slice(0, 2).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === item.id}
              className={`ext-nav-item ${activeCategory === item.id ? "is-active" : ""}`}
              onClick={() => setActiveCategory(item.id)}
            >
              <span className="ext-nav-label">{item.label}</span>
              <span className="ext-nav-count">{item.count}</span>
            </button>
          ))}

          <div className="ext-nav-group-label" style={{ marginTop: 12 }}>Categories</div>
          {navItems.slice(2).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === item.id}
              className={`ext-nav-item ${activeCategory === item.id ? "is-active" : ""}`}
              onClick={() => setActiveCategory(item.id)}
            >
              <span className="ext-nav-label">{item.label}</span>
              <span className="ext-nav-count">{item.count}</span>
            </button>
          ))}
        </nav>

        <div className="ext-sidebar-footer">
          <div className="ext-batch-row">
            <button
              type="button"
              className="ext-text-btn"
              disabled={catalog.length === 0}
              onClick={enableAll}
            >
              {tr("EnableAll")}
            </button>
            <button
              type="button"
              className="ext-text-btn"
              disabled={catalog.length === 0}
              onClick={disableAll}
            >
              {tr("DisableAll")}
            </button>
          </div>
          <span className="ext-sync-note">{tr("SettingsSavedLocally")}</span>
        </div>
      </aside>

      {/* Main Content */}
      <div className="ext-main">
        <header className="ext-topbar">
          <div className="ext-topbar-left">
            <h3 className="ext-section-title">{activeNavLabel}</h3>
            <span className="ext-result-count">{filteredAddons.length}</span>
          </div>
          <div className="ext-topbar-actions">
            <button
              type="button"
              className="btn btn-sm ext-refresh-btn"
              onClick={() => void fetchRegistry()}
              disabled={loading}
              title="Refresh addon registry"
              aria-label="Refresh addon registry"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={loading ? "ext-spin" : undefined}
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <polyline points="21 3 21 9 15 9" />
              </svg>
              <span>Refresh</span>
            </button>
            {mode === "modal" && onClose && (
              <button
                type="button"
                className="ext-close-btn"
                onClick={onClose}
                aria-label={tr("CloseShortcuts")}
                title="Close (Esc)"
              >
                ×
              </button>
            )}
          </div>
        </header>

        <div className="ext-workspace">
          {/* Master List */}
          <div className="ext-list-pane" role="list">
            {loading ? (
              <div className="ext-empty">
                <div className="ext-spinner" aria-hidden="true" />
                <p className="ext-empty-title">Loading registry…</p>
                <p className="ext-empty-sub">Fetching online addons from jsDelivr CDN.</p>
              </div>
            ) : filteredAddons.length === 0 ? (
              <div className="ext-empty">
                <p className="ext-empty-title">{tr("NoAddonsFound")}</p>
                <p className="ext-empty-sub">
                  {searchQuery
                    ? `No results match "${searchQuery}".`
                    : fetchError
                      ? "Unable to reach the addon registry. Check your connection and try again."
                      : "No addons in this category yet."}
                </p>
                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  {(searchQuery || activeCategory !== "all") && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setSearchQuery("");
                        setActiveCategory("all");
                      }}
                    >
                      {tr("ClearFilter")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => void fetchRegistry()}
                  >
                    Retry
                  </button>
                </div>
              </div>
            ) : (
              filteredAddons.map((addon) => {
                const isOn = enabled[addon.id] !== false;
                const isSelected = addon.id === selectedId;
                return (
                  <div
                    key={addon.id}
                    role="listitem"
                    tabIndex={0}
                    aria-current={isSelected ? "true" : undefined}
                    className={`ext-row ${isSelected ? "is-selected" : ""} ${isOn ? "is-enabled" : "is-disabled"}`}
                    onClick={() => setSelectedId(addon.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedId(addon.id);
                      }
                    }}
                  >
                    <div className="ext-row-icon" aria-hidden="true">
                      <CategoryIcon category={addon.category} size={18} />
                    </div>
                    <div className="ext-row-body">
                      <div className="ext-row-top">
                        <span className="ext-row-name">{addon.name}</span>
                        <span className="ext-row-version">v{addon.version}</span>
                      </div>
                      <p className="ext-row-desc">{addon.desc}</p>
                      <div className="ext-row-meta">
                        <span className="ext-row-author">@{addon.author}</span>
                        <span className={`addon-source-tag addon-source-${addon.source}`}>
                          {addon.source}
                        </span>
                      </div>
                    </div>
                    <label
                      className="addon-switch"
                      title={isOn ? "Disable addon" : "Enable addon"}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isOn}
                        onChange={() => toggle(addon.id)}
                        role="switch"
                        aria-checked={isOn}
                        aria-label={`Toggle ${addon.name}`}
                      />
                      <span className="addon-slider" />
                    </label>
                  </div>
                );
              })
            )}
          </div>

          {/* Detail Inspector */}
          <aside className="ext-detail-pane" aria-label="Addon details">
            {selectedAddon ? (
              <>
                <div className="ext-detail-head">
                  <div className="ext-detail-icon" aria-hidden="true">
                    <CategoryIcon category={selectedAddon.category} size={26} />
                  </div>
                  <div className="ext-detail-heading">
                    <div className="ext-detail-title-row">
                      <h4 className="ext-detail-title">{selectedAddon.name}</h4>
                      <span className={`addon-source-tag addon-source-${selectedAddon.source}`}>
                        {selectedAddon.source}
                      </span>
                    </div>
                    <div className="ext-detail-byline">
                      <span>{tr("ByAuthor")} @{selectedAddon.author}</span>
                      <span className="addon-sep">•</span>
                      <span className="ext-row-version">v{selectedAddon.version}</span>
                    </div>
                  </div>
                </div>

                <div className="ext-detail-actions">
                  <button
                    type="button"
                    className={`btn btn-sm ${enabled[selectedAddon.id] !== false ? "" : "btn-primary"}`}
                    onClick={() => toggle(selectedAddon.id)}
                  >
                    {enabled[selectedAddon.id] !== false ? "Disable" : "Enable"}
                  </button>
                  {selectedAddon.githubUrl && (
                    <a
                      href={selectedAddon.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sm ext-github-btn"
                    >
                      <GitHubMark size={13} />
                      <span>GitHub</span>
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                        <path d="M7 17L17 7M17 7H7M17 7V17" />
                      </svg>
                    </a>
                  )}
                </div>

                <div className="ext-detail-section">
                  <h5>Overview</h5>
                  <p className="ext-detail-text">
                    {selectedAddon.longDesc || selectedAddon.desc}
                  </p>
                </div>

                {selectedAddon.features && selectedAddon.features.length > 0 && (
                  <div className="ext-detail-section">
                    <h5>Features</h5>
                    <ul className="ext-feature-list">
                      {selectedAddon.features.map((feat) => (
                        <li key={feat}>{feat}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedAddon.id === "nodal-addon-theme" && enabled[selectedAddon.id] !== false && (
                  <div className="ext-detail-section">
                    <h5>Quick Preview</h5>
                    <div className="ext-theme-preview-row">
                      <span className="ext-theme-preview-label">{tr("WholeAppTheme")}</span>
                      <ThemePicker />
                    </div>
                  </div>
                )}

                {selectedAddon.tags.length > 0 && (
                  <div className="ext-detail-section">
                    <h5>Tags</h5>
                    <div className="addon-tags">
                      {selectedAddon.tags.map((tag) => (
                        <span key={tag} className="addon-tag">#{tag}</span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="ext-detail-meta">
                  <div>
                    <span className="ext-meta-label">{tr("PackageId")}</span>
                    <code>{selectedAddon.id}</code>
                  </div>
                  <div>
                    <span className="ext-meta-label">Category</span>
                    <span>{selectedAddon.category}</span>
                  </div>
                  <div>
                    <span className="ext-meta-label">Status</span>
                    <span>{enabled[selectedAddon.id] !== false ? "Enabled" : "Disabled"}</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="ext-detail-empty">
                <p>Select an addon to inspect its details, features, and source repository.</p>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );

  if (mode === "window") {
    return shell;
  }

  return (
    <div
      className="addon-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="addon-manager-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      {shell}
    </div>
  );
}
