#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

//! Nodal desktop shell (Tauri 2). The web editor is the product; this shell
//! only adds native windows and file dialogs. All map logic lives in the
//! TypeScript packages — this binary stays intentionally thin.

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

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

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![open_addon_window])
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
