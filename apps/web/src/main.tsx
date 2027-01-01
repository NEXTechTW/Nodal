import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AddonManager, AssetManager, Editor, installExternalLinkHandler } from "@nodal/app";

installExternalLinkHandler();

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");
const w = window as Window & { __NODAL_WINDOW__?: string };
const requestedWindow = new URLSearchParams(window.location.search).get("window");
const isAddonsWindow = w.__NODAL_WINDOW__ === "addons" || requestedWindow === "addons";
const isAssetsWindow = w.__NODAL_WINDOW__ === "assets" || requestedWindow === "assets";

createRoot(root).render(
  <StrictMode>
    {isAssetsWindow ? (
      <AssetManager mode="window" />
    ) : isAddonsWindow ? (
      <AddonManager mode="window" />
    ) : (
      <Editor />
    )}
  </StrictMode>,
);
