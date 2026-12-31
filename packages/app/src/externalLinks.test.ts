import { afterEach, describe, expect, it, vi } from "vitest";
import { isExternalHttpUrl, openExternal } from "./externalLinks.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("external links", () => {
  it("accepts only http and https URLs", () => {
    expect(isExternalHttpUrl("https://github.com/NEXTechTW/Nodal")).toBe(true);
    expect(isExternalHttpUrl("http://example.com/docs")).toBe(true);
    expect(isExternalHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isExternalHttpUrl("file:///C:/Windows/win.ini")).toBe(false);
    expect(isExternalHttpUrl("relative/path")).toBe(false);
  });

  it("asks the desktop shell to open links in the system browser", async () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    const open = vi.fn();
    vi.stubGlobal("window", { open, __TAURI_INTERNALS__: { invoke } });

    openExternal("https://discord.gg/cndyq8J5pa");

    expect(invoke).toHaveBeenCalledWith("open_external", { url: "https://discord.gg/cndyq8J5pa" });
    expect(open).not.toHaveBeenCalled();
    await Promise.resolve();
  });

  it("opens a new browser tab on the web", () => {
    const open = vi.fn();
    vi.stubGlobal("window", { open });

    openExternal("https://crowdin.com/project/nodal");

    expect(open).toHaveBeenCalledWith("https://crowdin.com/project/nodal", "_blank", "noopener,noreferrer");
  });

  it("ignores non-http URLs", () => {
    const open = vi.fn();
    const invoke = vi.fn();
    vi.stubGlobal("window", { open, __TAURI_INTERNALS__: { invoke } });

    openExternal("javascript:alert(1)");

    expect(open).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });
});
