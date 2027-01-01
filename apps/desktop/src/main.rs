#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

//! Nodal desktop shell (Tauri 2). The web editor is the product; this shell
//! only adds native windows and file dialogs. All map logic lives in the
//! TypeScript packages — this binary stays intentionally thin.

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

fn validate_external_url(raw: &str) -> Result<&str, String> {
    let url = raw.trim();
    let lower = url.to_ascii_lowercase();
    let is_http = lower.starts_with("https://") || lower.starts_with("http://");
    if !is_http || url.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("Only http and https links can be opened.".into());
    }
    Ok(url)
}

#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    let url = validate_external_url(&url)?;
    open::that_detached(url).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::validate_external_url;

    #[test]
    fn accepts_http_and_https_links() {
        assert_eq!(
            validate_external_url(" https://github.com/NEXTechTW/Nodal "),
            Ok("https://github.com/NEXTechTW/Nodal")
        );
        assert_eq!(validate_external_url("http://example.com"), Ok("http://example.com"));
    }

    #[test]
    fn rejects_other_schemes_and_whitespace() {
        assert!(validate_external_url("javascript:alert(1)").is_err());
        assert!(validate_external_url("file:///C:/Windows/win.ini").is_err());
        assert!(validate_external_url("https://example.com/a b").is_err());
    }
}

#[tauri::command]
async fn open_addon_window(app: AppHandle) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("addons") {
        let _ = existing.unminimize();
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    WebviewWindowBuilder::new(&app, "addons", WebviewUrl::App("index.html".into()))
        .title("Nodal — Addons & Extensions")
        .initialization_script("window.__NODAL_WINDOW__ = 'addons';")
        .inner_size(960.0, 640.0)
        .min_inner_size(680.0, 460.0)
        .resizable(true)
        .center()
        .build()
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
async fn open_asset_window(app: AppHandle) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("assets") {
        let _ = existing.unminimize();
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    WebviewWindowBuilder::new(&app, "assets", WebviewUrl::App("index.html".into()))
        .title("Nodal - Asset Manager")
        .initialization_script("window.__NODAL_WINDOW__ = 'assets';")
        .inner_size(1040.0, 700.0)
        .min_inner_size(760.0, 520.0)
        .resizable(true)
        .center()
        .build()
        .map_err(|e| e.to_string())?;

    Ok(())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            open_addon_window,
            open_asset_window,
            open_external
        ])
        .setup(|app| {
            // Bundled font note: Noto Sans (SIL OFL) ships with the shell.
            // The editor falls back to system fonts in the browser.
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("Nodal - Transit map editor");
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Nodal");
}
