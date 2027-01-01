import { useEffect, useRef } from "react";
import { t } from "../i18n.js";
import { useEditor } from "../store/useEditor.js";
import { CloseIcon, KeyboardIcon } from "./Icons.js";

export function KeyboardShortcuts() {
  const shortcutsOpen = useEditor((s) => s.shortcutsOpen);
  const setShortcutsOpen = useEditor((s) => s.setShortcutsOpen);
  const uiLang = useEditor((s) => s.uiLang);
  const tr = (k: string) => t(uiLang, k);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!shortcutsOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setShortcutsOpen(false);
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        const panel = panelRef.current;
        const focusables = panel
          ? Array.from(
              panel.querySelectorAll<HTMLElement>(
                'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
              ),
            )
          : [];
        if (focusables.length === 0) return;
        const index = focusables.indexOf(document.activeElement as HTMLElement);
        const direction = e.shiftKey ? -1 : 1;
        const next =
          index < 0
            ? e.shiftKey
              ? focusables.length - 1
              : 0
            : (index + direction + focusables.length) % focusables.length;
        focusables[next]!.focus();
        return;
      }
      // The modal owns the keyboard while open so editor shortcuts do not
      // fire behind it. Default button activation still works.
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (previous && previous.isConnected) previous.focus();
      else document.querySelector<SVGSVGElement>(".canvas-svg")?.focus();
    };
  }, [shortcutsOpen, setShortcutsOpen]);

  if (!shortcutsOpen) return null;

  const shortcuts: { key: string; desc: string; category: string }[] = [
    { key: "V", desc: tr("ToolSelect"), category: tr("View") },
    { key: "A", desc: tr("ToolAddStation"), category: tr("View") },
    { key: "C", desc: tr("ToolConnect"), category: tr("View") },
    { key: "H", desc: tr("ToolPan"), category: tr("View") },
    { key: "M", desc: tr("ToolMeasure"), category: tr("View") },
    { key: "T", desc: tr("ToolLabel"), category: tr("View") },
    { key: "L", desc: tr("ToggleLabels"), category: tr("View") },
    { key: "Shift + Click", desc: tr("ShortcutShiftClick"), category: tr("Edit") },
    { key: "Drag", desc: tr("ShortcutMarquee"), category: tr("Edit") },
    { key: "Arrow Keys", desc: tr("ShortcutNudge"), category: tr("Edit") },
    { key: "Ctrl + A", desc: tr("SelectAllStations"), category: tr("Edit") },
    { key: "Space + Drag", desc: tr("ToolHelpPan"), category: tr("View") },
    { key: "Scroll Wheel", desc: `${tr("ZoomIn")} / ${tr("ZoomOut")}`, category: tr("View") },
    { key: "Ctrl + + / -", desc: `${tr("ZoomIn")} / ${tr("ZoomOut")}`, category: tr("View") },
    { key: "F", desc: tr("FitView"), category: tr("View") },
    { key: "J", desc: tr("JourneyOpen"), category: tr("View") },
    { key: "Ctrl + Z", desc: tr("Undo"), category: tr("Edit") },
    { key: "Ctrl + Shift + Z", desc: tr("Redo"), category: tr("Edit") },
    { key: "Ctrl + D", desc: tr("DuplicateSelection"), category: tr("Edit") },
    { key: "Delete / Backspace", desc: tr("DeleteSelected"), category: tr("Edit") },
    { key: "Esc", desc: tr("NoSelection"), category: tr("Edit") },
    { key: "Ctrl + '", desc: tr("ToggleGrid"), category: tr("View") },
    { key: "Ctrl + ;", desc: tr("ToggleSnap"), category: tr("View") },
    { key: "Ctrl + R", desc: tr("ToggleRulers"), category: tr("View") },
    { key: "?", desc: tr("KeyboardShortcutsTitle"), category: tr("View") },
  ];

  return (
    <div
      className="kbd-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={tr("KeyboardShortcutsTitle")}
      onClick={() => setShortcutsOpen(false)}
    >
      <div className="kbd-panel" ref={panelRef} onClick={(e) => e.stopPropagation()}>
        <div className="kbd-head">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <KeyboardIcon />
            <h2 className="kbd-title">{tr("KeyboardShortcutsTitle")}</h2>
          </div>
          <button
            type="button"
            ref={closeButtonRef}
            className="btn btn-tool icon-btn"
            onClick={() => setShortcutsOpen(false)}
            aria-label={tr("CloseShortcuts")}
          >
            <CloseIcon />
          </button>
        </div>

        <table className="kbd-table">
          <thead>
            <tr style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-11)", textTransform: "uppercase" }}>
              <th style={{ textAlign: "left", padding: "4px 8px" }}>{tr("KeyCol")}</th>
              <th style={{ textAlign: "left", padding: "4px 8px" }}>{tr("ActionCol")}</th>
              <th style={{ textAlign: "left", padding: "4px 8px" }}>{tr("CategoryCol")}</th>
            </tr>
          </thead>
          <tbody>
            {shortcuts.map((s, idx) => (
              <tr key={idx}>
                <td><kbd>{s.key}</kbd></td>
                <td>{s.desc}</td>
                <td style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-11)" }}>{s.category}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ marginTop: "var(--space-4)", display: "flex", justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-primary" onClick={() => setShortcutsOpen(false)}>
            {tr("Done")}
          </button>
        </div>
      </div>
    </div>
  );
}
