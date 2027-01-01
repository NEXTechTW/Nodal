import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyMap, stationSymbolExtent, validateMap, type StationSymbolLayer } from "@nodal/core";
import { computeBounds, linePathPoints, printPDF, stationLabelPos, toSVGString } from "./svg.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("renderer/svg", () => {
  it("renders an empty map with background and title", () => {
    const svg = toSVGString(emptyMap("Plain"));
    expect(svg).toContain("<svg");
    expect(svg).toContain("<title>Plain</title>");
    expect(svg).toContain('role="img"');
  });

  it("escapes title and station names", () => {
    const m = emptyMap('A & <B> "C"');
    m.stations["s1"] = {
      id: "s1",
      name: { en: 'X & "Y" <Z>' },
      position: { x: 0, y: 0 },
      kind: "normal",
      labelAnchor: "N",
    };
    const svg = toSVGString(m);
    expect(svg).not.toContain('X & "Y" <Z>');
    expect(svg).toContain("&amp;");
  });

  it("computes bounds with padding, defaulting when empty", () => {
    expect(computeBounds(emptyMap())).toEqual({ x: 0, y: 0, w: 800, h: 600 });
    const m = emptyMap();
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: 100, y: 100 }, kind: "normal", labelAnchor: "N" };
    const b = computeBounds(m);
    expect(b.x).toBeLessThanOrEqual(20);
    expect(b.w).toBeGreaterThanOrEqual(200);
  });

  it("builds line points honoring corner radius and drops dangling refs", () => {
    const m = emptyMap();
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.stations["b"] = { id: "b", name: { en: "B" }, position: { x: 100, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.stations["c"] = { id: "c", name: { en: "C" }, position: { x: 100, y: 100 }, kind: "normal", labelAnchor: "N" };
    m.lines["l"] = {
      id: "l",
      name: { en: "L" },
      color: "#E00034",
      style: "solid",
      segments: [{ from: "a", to: "b" }, { from: "missing", to: "c" }],
    };
    expect(linePathPoints(m, "l", 0).length).toBeGreaterThan(1);
    expect(linePathPoints(m, "l", 1)).toEqual([]);
    expect(linePathPoints(m, "nope", 0)).toEqual([]);
  });

  it("positions labels by anchor and parses back as valid", () => {
    const m = emptyMap("Roundtrip");
    m.stations["s"] = { id: "s", name: { en: "S" }, position: { x: 50, y: 50 }, kind: "interchange", labelAnchor: "E" };
    const pos = stationLabelPos(m, "s");
    expect(pos.x).toBeGreaterThan(50);
    expect(validateMap(m)).toEqual([]);
  });

  it("renders reusable symbols with line color, station rotation, and no built-in halo", () => {
    const m = emptyMap();
    m.style.stationRadius = 12;
    m.stations.a = { id: "a", name: { en: "A" }, position: { x: 50, y: 60 }, kind: "interchange", labelAnchor: "E", rotation: 45, symbolId: "mark" };
    m.lines.l = { id: "l", name: {}, color: "#123456", style: "solid", segments: [{ from: "a", to: "a" }] };
    const base: StationSymbolLayer = { id: "ellipse", type: "circle", x: 0, y: 0, width: 20, height: 10, fill: "none", stroke: "currentColor", strokeWidth: 2, rotation: 15 };
    m.stationSymbols = { mark: { id: "mark", name: "Mark", layers: [base,
      { ...base, id: "rect", type: "rect", x: 4, y: 2 },
      { ...base, id: "line", type: "line" },
      { ...base, id: "path", type: "path", d: "M0 0L100 100", matrix: [0.1, 0, 0, 0.1, -5, -5] },
    ] } };
    const svg = toSVGString(m, { selectedId: "a" });
    expect(svg).toContain('data-station="a" transform="rotate(45 50 60)"');
    expect(svg).toContain('transform="translate(50 60) scale(1)" color="#123456"');
    expect(svg).toContain('<ellipse cx="0" cy="0" rx="10" ry="5"');
    expect(svg).toContain('translate(4 2) rotate(15)');
    expect(svg).toContain('matrix(0.1 0 0 0.1 -5 -5)');
    expect(svg).not.toContain("<circle");
    expect(stationLabelPos(m, "a").x).toBe(50 + stationSymbolExtent(m, m.stations.a) + 8);
  });

  it("draws standalone labels and skips empty names", () => {
    const m = emptyMap();
    m.stations["a"] = { id: "a", name: { en: "" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.labels["t1"] = { id: "t1", targetId: "t1", targetKind: "line", text: { en: "Airport" }, position: { x: 40, y: 50 }, anchor: "N" };
    const svg = toSVGString(m);
    expect(svg).toContain("Airport");
    expect(svg).not.toContain("Untitled station");
  });

  it("exports stacked bilingual labels by default and a single line when disabled", () => {
    const m = emptyMap();
    m.stations["a"] = { id: "a", name: { en: "Central", "zh-TW": "中央" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    const both = toSVGString(m);
    expect(both).toContain("中央");
    expect(both).toContain("Central");
    const single = toSVGString(m, { bilingualLabels: false });
    expect(single).toContain("Central");
    expect(single).not.toContain("中央");
  });

  it("rotates exported label positions with the station", () => {
    const m = emptyMap();
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: 100, y: 100 }, kind: "normal", labelAnchor: "N", rotation: 180 };
    const svg = toSVGString(m);
    // Unrotated label point is (100, 84); rotating 180° around the station
    // puts it below the station at (100, 116).
    expect(svg).toContain('y="116"');
  });

  it("includes long edge labels in export bounds", () => {
    const m = emptyMap();
    m.stations["a"] = {
      id: "a",
      name: { en: "Averylongstationnamethatexceedsthepad" },
      position: { x: 0, y: 0 },
      kind: "normal",
      labelAnchor: "E",
    };
    const b = computeBounds(m);
    expect(b.x + b.w).toBeGreaterThan(300);
  });

  it("includes custom mark extents in export bounds at large station radii", () => {
    const m = emptyMap();
    m.style.stationRadius = 120;
    m.stations.a = { id: "a", name: {}, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N", symbolId: "mark" };
    m.stationSymbols = { mark: { id: "mark", name: "Mark", layers: [] } };
    expect(computeBounds(m)).toEqual({ x: -480, y: -480, w: 960, h: 960 });
  });

  function animatedFixture() {
    const m = emptyMap("Motion");
    m.stations.a = { id: "a", name: { en: "A" }, position: { x: 0, y: 0 }, kind: "terminus", labelAnchor: "N" };
    m.stations.b = { id: "b", name: { en: "B" }, position: { x: 120, y: 0 }, kind: "interchange", labelAnchor: "N" };
    m.stations.c = { id: "c", name: { en: "C" }, position: { x: 240, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.lines.solid = { id: "solid", name: { en: "Solid" }, color: "#E00034", style: "solid", segments: [{ from: "a", to: "b" }] };
    m.lines.dashed = { id: "dashed", name: { en: "Dashed" }, color: "#0077CC", style: "dashed", segments: [{ from: "b", to: "c" }] };
    m.lines.double = { id: "double", name: { en: "Double" }, color: "#229944", style: "double", segments: [{ from: "c", to: "a" }] };
    m.transfers = { [ "t1" ]: { id: "t1", from: "a", to: "c", label: { en: "Walk" } } };
    return m;
  }

  it("keeps static SVG free of animation markup", () => {
    const svg = toSVGString(animatedFixture());
    expect(svg).not.toContain("<style>");
    expect(svg).not.toContain("nd-line");
    expect(svg).not.toContain("nd-station");
    expect(svg).not.toContain("pathLength");
  });

  it("exports animated SVG with draw-in, pop-in, and reduced-motion rules", () => {
    const m = animatedFixture();
    const svg = toSVGString(m, { animate: true });
    expect(svg).toContain("<style>");
    expect(svg).toContain("@keyframes nd-draw");
    expect(svg).toContain("@keyframes nd-pop");
    expect(svg).toContain("@keyframes nd-fade");
    expect(svg).toContain("@media (prefers-reduced-motion:reduce){.nd-line,.nd-station,.nd-fade{animation:none}}");
    expect(svg).toContain('class="nd-line" pathLength="1" style="animation-delay:120ms"');
    expect(svg).toContain('class="nd-fade" style="animation-delay:290ms"');
    expect(svg).toContain('stroke-dasharray="12 8" class="nd-fade"');
    expect(svg).toContain('class="nd-station" style="animation-delay:560ms"');
    expect(svg).toContain('class="nd-station" style="animation-delay:605ms"');
    expect(toSVGString(m, { animate: true })).toBe(svg);
  });

  it("escapes malicious station, line, label and style values", () => {
    const m = emptyMap('"><script>alert(1)</script>');
    m.style.background = '"><script>alert(2)</script>';
    m.style.labelColor = '"><script>alert(3)</script>';
    m.style.fontFamily = '"><script>alert(4)</script>';
    m.stations['s"><script>alert(5)</script>'] = {
      id: 's"><script>alert(5)</script>',
      name: { en: '<script>alert(6)</script> & "q"' },
      position: { x: 0, y: 0 },
      kind: "normal",
      labelAnchor: "N",
      rotation: 10,
    };
    m.lines.l1 = {
      id: "l1",
      name: { en: "<script>alert(7)</script>" },
      color: '"><script>alert(8)</script>',
      style: "dashed",
      segments: [],
    };
    m.labels.lb = {
      id: "lb",
      targetId: "lb",
      targetKind: "line",
      text: { en: "<b>label</b>" },
      position: { x: 20, y: 20 },
      anchor: "N",
      style: {
        fontFamily: '"><script>alert(9)</script>',
        color: '"><script>alert(10)</script>',
        backgroundColor: '"><script>alert(11)</script>',
        borderColor: '"><script>alert(12)</script>',
        borderWidth: 2,
        strokeColor: '"><script>alert(13)</script>',
        strokeWidth: 2,
        fontStyle: '" onmouseover="alert(1)' as never,
        textDecoration: '" onmouseover="alert(2)' as never,
        textTransform: '" onmouseover="alert(3)' as never,
        textAlign: '" onmouseover="alert(4)' as never,
      },
    };
    const svg = toSVGString(m);
    expect(svg).not.toMatch(/<script/i);
    expect(svg).not.toContain('"><script');
    expect(svg).not.toContain('onmouseover="alert');
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).toContain("&lt;b&gt;label&lt;/b&gt;");
  });

  it("skips malformed labels when computing bounds and rendering", () => {
    const base = emptyMap("Bounds");
    base.stations.a = { id: "a", name: { en: "A" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    const withBad = structuredClone(base);
    withBad.labels.badPos = {
      id: "badPos", targetId: "badPos", targetKind: "line",
      text: { en: "far away" }, position: { x: Number.NaN, y: 0 }, anchor: "N",
    };
    withBad.labels.badPos2 = {
      id: "badPos2", targetId: "badPos2", targetKind: "line",
      text: { en: "far away" }, position: { x: 0, y: Number.POSITIVE_INFINITY }, anchor: "N",
    };
    withBad.labels.nullEntry = null as never;
    expect(computeBounds(withBad)).toEqual(computeBounds(base));
    expect(() => toSVGString(withBad)).not.toThrow();
  });

  it("caps generated grid lines for tiny grid steps", () => {
    const m = emptyMap("Grid");
    m.style.gridStep = 0.01;
    const svg = toSVGString(m, { showGrid: true });
    const lineCount = (svg.match(/<line /g) ?? []).length;
    expect(lineCount).toBe(1000);
  });

  it("opens the print view without noopener and keeps the blob URL until print", async () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn((blob: Blob) => {
      void blob;
      return "blob:print";
    });
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    let onLoad: (() => void) | undefined;
    const opened = {
      opener: {} as unknown,
      focus: vi.fn(),
      print: vi.fn(),
      addEventListener: vi.fn((event: string, cb: () => void) => {
        if (event === "load") onLoad = cb;
      }),
    };
    const open = vi.fn(() => opened);
    vi.stubGlobal("window", { open });

    printPDF(emptyMap('"><script>alert(1)</script>'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]).toEqual(["blob:print", "_blank"]);
    expect(opened.opener).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    const html = await createObjectURL.mock.calls[0]![0].text();
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");

    onLoad!();
    expect(opened.focus).toHaveBeenCalledTimes(1);
    expect(opened.print).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:print");
  });

  it("revokes the print blob URL and reports a blocked popup", () => {
    const createObjectURL = vi.fn(() => "blob:blocked");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.stubGlobal("window", { open: vi.fn(() => null) });
    expect(() => printPDF(emptyMap("T"))).toThrow(/popup/i);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:blocked");
  });
});
