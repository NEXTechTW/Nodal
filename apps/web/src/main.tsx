import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AddonManager, Editor, installExternalLinkHandler } from "@nodal/app";

installExternalLinkHandler();

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");
const w = window as Window & { __NODAL_WINDOW__?: string };
const isAddonsWindow =
  w.__NODAL_WINDOW__ === "addons" ||
  new URLSearchParams(window.location.search).get("window") === "addons";

createRoot(root).render(
  <StrictMode>
    {isAddonsWindow ? <AddonManager mode="window" /> : <Editor />}
  </StrictMode>,
);
