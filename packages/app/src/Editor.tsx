import { useEffect } from "react";
import "./styles/editor.css";
import { MenuBar } from "./components/MenuBar.js";
import { Toolbar } from "./components/Toolbar.js";
import { ToolsDock } from "./components/ToolsDock.js";
import { StartupWindow } from "./components/StartupWindow.js";
import { Canvas } from "./components/Canvas.js";
import { LinesPanel, PropertiesPanel } from "./components/Panels.js";
import { StatusBar } from "./components/StatusBar.js";
import { KeyboardShortcuts } from "./components/KeyboardShortcuts.js";
import { AssetManager } from "./components/AssetManager.js";
import { installAssetRequestListener } from "./assetBridge.js";
import { useEditor, type Theme } from "./store/useEditor.js";
import type { UiLang } from "./i18n.js";

export function Editor() {
  const error = useEditor((s) => s.error);
  const setError = useEditor((s) => s.setError);
  const toast = useEditor((s) => s.toast);
  const clearToast = useEditor((s) => s.clearToast);
  const undo = useEditor((s) => s.undo);
  const theme = useEditor((s) => s.theme);
  const setTheme = useEditor((s) => s.setTheme);
  const setUiLang = useEditor((s) => s.setUiLang);
  const startupOpen = useEditor((s) => s.startupOpen);
  const setStartupOpen = useEditor((s) => s.setStartupOpen);
  const assetManagerOpen = useEditor((s) => s.assetManagerOpen);
  const setAssetManagerOpen = useEditor((s) => s.setAssetManagerOpen);

  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
  }, [theme]);

  // Serve apply/capture requests sent by the standalone Asset Manager window.
  useEffect(() => installAssetRequestListener(), []);

  // Keep theme and language synced when modified from the external Addons window.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "nodal:theme" && e.newValue) {
        setTheme(e.newValue as Theme);
      } else if (e.key === "nodal:uillang" && e.newValue) {
        setUiLang(e.newValue as UiLang);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [setTheme, setUiLang]);

  // Apply the saved UI theme from the online addon on first paint.
  useEffect(() => {
    let savedUi: string | null = null;
    try {
      savedUi = localStorage.getItem("nodal:theme-addon");
    } catch {
      /* storage may be unavailable */
    }
    if (!savedUi) return;
    const themeId = savedUi;
    const url = "https://cdn.jsdelivr.net/gh/xft0729/nodal-addon-theme@main/dist/apply.js";
    (import(/* @vite-ignore */ url) as Promise<{ applyUiTheme?: (id: string) => void }>)
      .then((mod) => mod.applyUiTheme?.(themeId))
      .catch(() => {
        /* offline: stock light/dark stays */
      });
  }, []);

  return (
    <div className="app-shell">
      <MenuBar />
      <Toolbar />
      <ToolsDock />
      <LinesPanel />
      <Canvas />
      <PropertiesPanel />
      <StatusBar />

      {error && (
        <div
          role="alert"
          style={{
            position: "absolute",
            top: "calc(var(--toolbar-h) + var(--menubar-h) + 8px)",
            left: "50%",
            transform: "translateX(-50%)",
            right: 16,
            maxWidth: 640,
            zIndex: 200,
          }}
        >
          <div className="error-banner">
            <span style={{ flex: 1 }}>{error}</span>
            <button type="button" className="btn btn-sm" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => {
              undo();
              clearToast();
            }}
          >
            Undo
          </button>
          <button type="button" onClick={clearToast}>
            Close
          </button>
        </div>
      )}

      {startupOpen && <StartupWindow onClose={() => setStartupOpen(false)} />}
      {assetManagerOpen && <AssetManager onClose={() => setAssetManagerOpen(false)} />}
      <KeyboardShortcuts />
    </div>
  );
}
