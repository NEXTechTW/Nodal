import { useEffect, useRef } from "react";
import { parseMapFile } from "@nodal/core";
import { t } from "../i18n.js";
import { useEditor } from "../store/useEditor.js";
import { exampleMap } from "../example.js";
import {
  AddStationIcon,
  CloseIcon,
  CompassIcon,
  GitHubIcon,
  LoadIcon,
  PlusIcon,
  SparklesIcon,
} from "./Icons.js";
import { LogoImage } from "./LogoImage.js";
import { CrowdinPanel } from "./CrowdinPanel.js";

/** Project hub shown over the editor until the user starts or opens a map. */
export function StartupWindow({ onClose }: { onClose: () => void }) {
  const loadMap = useEditor((s) => s.loadMap);
  const newMap = useEditor((s) => s.newMap);
  const setError = useEditor((s) => s.setError);
  const setTool = useEditor((s) => s.setTool);
  const uiLang = useEditor((s) => s.uiLang);
  const L = (k: string) => t(uiLang, k);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const openFile = () => fileRef.current?.click();

  const startBlank = () => {
    newMap();
    setTool("add-station");
    onClose();
  };

  const openSample = () => {
    loadMap(exampleMap());
    onClose();
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const text = await f.text();
      loadMap(parseMapFile(text));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load that file. Choose a .json map from Nodal.");
    }
  };

  return (
    <div className="startup-backdrop" role="dialog" aria-modal="true" aria-label={L("AppSubtitle")}>
      <div className="startup-window">
        <div className="startup-topbar">
          <div className="startup-brand">
            <LogoImage height={15} />
            <span className="startup-brand-divider" aria-hidden="true" />
            <span className="startup-topbar-label">{L("Project")}</span>
            <span className="startup-badge">v0.4</span>
          </div>
          <div className="startup-topbar-actions">
            <button
              type="button"
              className="startup-close"
              aria-label={L("Close")}
              title={L("Close")}
              onClick={onClose}
            >
              <CloseIcon width={15} height={15} />
            </button>
          </div>
        </div>

        <div className="startup-body">
          <div className="startup-sidebar">
            <div className="startup-side-section">
              <p className="startup-side-label">{L("Project")}</p>
              <button type="button" className="startup-nav-item" onClick={startBlank}>
                <PlusIcon />
                <span>{L("NewMap")}</span>
              </button>
              <button type="button" className="startup-nav-item" onClick={openFile}>
                <LoadIcon />
                <span>{L("LoadJSON")}</span>
              </button>
              <button type="button" className="startup-nav-item" onClick={openSample}>
                <SparklesIcon />
                <span>{L("OpenExample")}</span>
              </button>
            </div>

            <div className="startup-side-section">
              <p className="startup-side-label">{L("Resources")}</p>
              <a
                className="startup-nav-item"
                href="https://github.com/NEXTechTW/Nodal/blob/main/docs/TUTORIAL.md"
                target="_blank"
                rel="noreferrer noopener"
              >
                <CompassIcon />
                <span>{L("OnlineDocs")}</span>
              </a>
              <a
                className="startup-nav-item"
                href="https://github.com/NEXTechTW/Nodal"
                target="_blank"
                rel="noreferrer noopener"
              >
                <GitHubIcon width={15} height={15} />
                <span>{L("GitHubRepo")}</span>
              </a>
            </div>

            <div className="startup-sidebar-spacer" />
            <div className="startup-sidebar-foot">
              <p>{L("StartupShortcuts")}</p>
            </div>
          </div>

          <div className="startup-main">
            <div className="startup-main-head">
              <h2 className="startup-title">{L("StartProject")}</h2>
              <p className="startup-lead">{L("StartupLead")}</p>
            </div>

            <ul className="startup-list">
              <li className="startup-list-item startup-list-item-wide">
                <button type="button" className="startup-item startup-feature" onClick={openSample}>
                  <span className="startup-art" aria-hidden="true">
                    <svg viewBox="0 0 560 200" fill="none" preserveAspectRatio="xMidYMid slice" focusable="false">
                      <defs>
                        <pattern id="welcome-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                          <circle cx="12" cy="12" r="1" fill="currentColor" opacity=".16" />
                        </pattern>
                      </defs>
                      <path fill="url(#welcome-grid)" d="M0 0h560v200H0z" />
                      <g strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M-20 146h132l66-66h142l64 64h196" stroke="#619fff" />
                        <path d="M80-20v56l110 110h102l92-92h196" stroke="#bd99ff" />
                        <path d="M236 220v-52l88-88V-20" stroke="#f5b45f" />
                      </g>
                      <g fill="#20232b" stroke="#f1f3fa" strokeWidth="3">
                        <circle cx="66" cy="146" r="5" /><circle cx="138" cy="120" r="5" />
                        <circle cx="232" cy="80" r="5" /><circle cx="354" cy="114" r="5" />
                        <circle cx="446" cy="144" r="5" /><circle cx="80" cy="22" r="5" />
                        <circle cx="124" cy="80" r="5" /><circle cx="410" cy="54" r="5" />
                        <circle cx="494" cy="54" r="5" /><circle cx="236" cy="190" r="5" />
                        <circle cx="324" cy="24" r="5" />
                        <rect x="157" y="132" width="13" height="28" rx="6.5" transform="rotate(-45 157 132)" />
                        <circle cx="324" cy="80" r="8" /><circle cx="258" cy="146" r="8" />
                      </g>
                    </svg>
                  </span>
                  <span className="startup-feature-body">
                    <span className="startup-icon" aria-hidden="true"><SparklesIcon /></span>
                    <span className="startup-item-text">
                      <span className="startup-item-title">{L("OpenExample")}</span>
                      <span className="startup-item-desc">{L("ExampleCityDesc")}</span>
                    </span>
                    <span className="startup-arrow" aria-hidden="true">→</span>
                  </span>
                </button>
              </li>

              <li className="startup-list-item">
                <button type="button" className="startup-item startup-item-primary" onClick={startBlank}>
                  <span className="startup-card-preview" aria-hidden="true">
                    <svg viewBox="0 0 240 84" fill="none" focusable="false">
                      <defs>
                        <pattern id="welcome-grid-blank" width="14" height="14" patternUnits="userSpaceOnUse">
                          <circle cx="7" cy="7" r=".8" fill="currentColor" opacity=".22" />
                        </pattern>
                      </defs>
                      <rect width="240" height="84" fill="url(#welcome-grid-blank)" />
                      <g strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M24 58h48l24-24h64l28 28h52" stroke="#2680eb" />
                        <path d="M84 12v20l28 28h48l30-30h26" stroke="#8b5cf6" />
                        <path d="M136 92V72l24-24V12" stroke="#f59e0b" />
                      </g>
                      <g fill="var(--color-bg-surface)" stroke="currentColor" strokeWidth="2">
                        <circle cx="72" cy="58" r="3.5" /><circle cx="96" cy="34" r="3.5" />
                        <circle cx="160" cy="34" r="3.5" /><circle cx="188" cy="62" r="3.5" />
                        <circle cx="112" cy="60" r="3.5" /><circle cx="136" cy="60" r="4.5" />
                      </g>
                    </svg>
                  </span>
                  <span className="startup-card-body">
                    <span className="startup-icon" aria-hidden="true"><AddStationIcon /></span>
                    <span className="startup-item-text">
                      <span className="startup-item-title">{L("NewMap")}</span>
                      <span className="startup-item-desc">{L("BlankCanvasDesc")}</span>
                    </span>
                    <span className="startup-arrow" aria-hidden="true">→</span>
                  </span>
                </button>
              </li>

              <li className="startup-list-item">
                <button type="button" className="startup-item" onClick={openFile}>
                  <span className="startup-card-preview" aria-hidden="true">
                    <svg viewBox="0 0 240 84" fill="none" focusable="false">
                      <defs>
                        <pattern id="welcome-grid-file" width="14" height="14" patternUnits="userSpaceOnUse">
                          <circle cx="7" cy="7" r=".8" fill="currentColor" opacity=".22" />
                        </pattern>
                      </defs>
                      <rect width="240" height="84" fill="url(#welcome-grid-file)" />
                      <g transform="translate(92 12)">
                        <path d="M14 2h24l16 16v40H14z" fill="var(--color-bg-surface)" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                        <path d="M38 2v16h16" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                        <path d="M24 34h20M24 42h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".55" />
                      </g>
                      <circle cx="170" cy="26" r="12" fill="var(--color-accent)" />
                      <path d="M170 31v-10M165.5 25.5L170 21l4.5 4.5" stroke="var(--color-accent-contrast)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <span className="startup-card-body">
                    <span className="startup-icon" aria-hidden="true"><LoadIcon /></span>
                    <span className="startup-item-text">
                      <span className="startup-item-title">{L("LoadJSON")}</span>
                      <span className="startup-item-desc">{L("LoadJsonDesc")}</span>
                    </span>
                    <span className="startup-arrow" aria-hidden="true">→</span>
                  </span>
                </button>
              </li>
            </ul>
          </div>

          <div className="startup-community">
            <CrowdinPanel lang={uiLang} />
          </div>
        </div>

        <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Load map JSON file" hidden onChange={onFile} />
      </div>
    </div>
  );
}
