type TauriInternals = {
  invoke?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
};

type TauriWindow = Window & { __TAURI_INTERNALS__?: TauriInternals };

function tauriInternals(): TauriInternals | undefined {
  if (typeof window === "undefined") return undefined;
  const internals = (window as TauriWindow).__TAURI_INTERNALS__;
  return typeof internals?.invoke === "function" ? internals : undefined;
}

export function isTauriDesktop(): boolean {
  return tauriInternals() !== undefined;
}

/** Invoke a Rust command on the Tauri shell, or return null in the browser build. */
export function tauriInvoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T> | null {
  const internals = tauriInternals();
  if (!internals?.invoke) return null;
  return internals.invoke<T>(cmd, args);
}

export function isExternalHttpUrl(href: string): boolean {
  try {
    const url = new URL(href);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Open an external http(s) link. The desktop shell hands it to the system
 * browser through Rust; the browser build opens a new tab.
 */
export function openExternal(href: string): void {
  if (!isExternalHttpUrl(href) || typeof window === "undefined") return;
  const pending = tauriInvoke("open_external", { url: href });
  if (pending) {
    void pending.catch(() => {
      /* the shell could not launch the browser */
    });
    return;
  }
  window.open(href, "_blank", "noopener,noreferrer");
}

/**
 * In the desktop shell, send clicks on external links to the system browser
 * instead of letting the webview handle them. Returns a cleanup function.
 */
export function installExternalLinkHandler(doc: Document = document): () => void {
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented) return;
    if (event.type === "click" && event.button !== 0) return;
    if (event.type === "auxclick" && event.button !== 1) return;
    if (!isTauriDesktop()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest("a[href]");
    if (!(anchor instanceof HTMLAnchorElement)) return;
    const href = anchor.getAttribute("href");
    if (!href || !isExternalHttpUrl(href)) return;
    event.preventDefault();
    openExternal(href);
  };
  doc.addEventListener("click", onClick);
  doc.addEventListener("auxclick", onClick);
  return () => {
    doc.removeEventListener("click", onClick);
    doc.removeEventListener("auxclick", onClick);
  };
}
