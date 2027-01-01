import { describe, expect, it } from "vitest";
import { emptyMap, parseMapFile, validateMap } from "./index.js";

describe("validateMap", () => {
  it("accepts empty map", () => {
    expect(validateMap(emptyMap())).toEqual([]);
  });
  it("rejects bad line color", () => {
    const m = emptyMap("T");
    m.lines["l1"] = { id: "l1", name: { en: "L1" }, color: "red", segments: [], style: "solid" };
    expect(validateMap(m).length).toBeGreaterThan(0);
  });
  it("rejects segment to missing station", () => {
    const m = emptyMap("T");
    m.lines["l1"] = {
      id: "l1", name: { en: "L1" }, color: "#E00034",
      segments: [{ from: "a", to: "b" }], style: "solid",
    };
    expect(validateMap(m).some((i) => i.message.includes("unknown station"))).toBe(true);
  });
  it("rejects non-positive or non-finite line widths", () => {
    for (const width of [0, -3, Number.NaN, "10" as never]) {
      const m = emptyMap("T");
      m.lines["l1"] = { id: "l1", name: { en: "L1" }, color: "#000000", segments: [], style: "solid", width: width as never };
      expect(validateMap(m).length).toBeGreaterThan(0);
    }
  });
  it("rejects waypoints with non-finite coordinates", () => {
    const m = emptyMap("T");
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.stations["b"] = { id: "b", name: { en: "B" }, position: { x: 10, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.lines["l1"] = {
      id: "l1", name: { en: "L1" }, color: "#000000", style: "solid",
      segments: [{ from: "a", to: "b", waypoints: [{ x: Number.NaN, y: 0 }] }],
    };
    expect(validateMap(m).length).toBeGreaterThan(0);
  });
  it("rejects NaN station positions", () => {
    const m = emptyMap("T");
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: Number.NaN, y: 0 }, kind: "normal", labelAnchor: "N" };
    expect(validateMap(m).length).toBeGreaterThan(0);
  });
  it("rejects non-string station name values", () => {
    const m = emptyMap("T");
    m.stations["a"] = { id: "a", name: { en: 42 as never }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    expect(validateMap(m).length).toBeGreaterThan(0);
  });
  it("rejects self-loop segments", () => {
    const m = emptyMap("T");
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.lines["l1"] = {
      id: "l1", name: { en: "L1" }, color: "#000000", style: "solid",
      segments: [{ from: "a", to: "a" }],
    };
    expect(validateMap(m).length).toBeGreaterThan(0);
  });
  it("rejects station and line ids that differ from their dictionary keys", () => {
    const m = emptyMap("T");
    m.stations["a"] = { id: "zzz", name: { en: "A" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.lines["l1"] = { id: "www", name: { en: "L1" }, color: "#000000", segments: [], style: "solid" };
    const issues = validateMap(m);
    expect(issues.length).toBeGreaterThanOrEqual(2);
  });
  it("rejects non-finite label offsets and rotations", () => {
    const m = emptyMap("T");
    m.stations["a"] = {
      id: "a", name: { en: "A" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N",
      labelOffset: { x: Number.POSITIVE_INFINITY, y: 0 }, rotation: Number.NaN,
    };
    expect(validateMap(m).length).toBeGreaterThan(0);
  });
  it("rejects a NaN corner radius", () => {
    const m = emptyMap("T");
    m.style.cornerRadius = Number.NaN;
    expect(validateMap(m).length).toBeGreaterThan(0);
  });
  it("rejects invalid style enums and non-string fonts", () => {
    const m = emptyMap("T");
    m.style.fontStyle = "oblique";
    m.style.textTransform = "title";
    m.style.fontFamily = 12 as never;
    m.style.fontWeight = 5000;
    m.style.letterSpacing = Number.NaN;
    const issues = validateMap(m);
    expect(issues.some((i) => i.path === "$.style.fontStyle")).toBe(true);
    expect(issues.some((i) => i.path === "$.style.textTransform")).toBe(true);
    expect(issues.some((i) => i.path === "$.style.fontFamily")).toBe(true);
    expect(issues.some((i) => i.path === "$.style.fontWeight")).toBe(true);
    expect(issues.some((i) => i.path === "$.style.letterSpacing")).toBe(true);
  });
  it("rejects malformed labels and their styles", () => {
    const m = emptyMap("T");
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.labels["lb"] = {
      id: "lb",
      targetId: "",
      targetKind: "bogus" as never,
      text: { en: 7 as never },
      position: { x: Number.NaN, y: 0 },
      anchor: "Q" as never,
      style: {
        color: "red",
        backgroundColor: "#12",
        fontSize: 0,
        lineHeight: -1,
        paddingX: -2,
        borderRadius: Number.POSITIVE_INFINITY,
        opacity: 2,
        fontWeight: 0,
        fontFamily: 5,
        fontStyle: "oblique",
        textDecoration: "blink",
        textTransform: "title",
        textAlign: "justify",
        letterSpacing: Number.NaN,
        rotation: Number.POSITIVE_INFINITY,
      } as never,
    };
    const issues = validateMap(m);
    const paths = new Set(issues.map((i) => i.path));
    for (const suffix of [
      "targetId", "targetKind", "text", "position", "anchor",
      "style.color", "style.backgroundColor", "style.fontSize", "style.lineHeight",
      "style.paddingX", "style.borderRadius", "style.opacity", "style.fontWeight",
      "style.fontFamily", "style.fontStyle", "style.textDecoration",
      "style.textTransform", "style.textAlign", "style.letterSpacing", "style.rotation",
    ]) {
      expect(paths.has(`$.labels.lb.${suffix}`), suffix).toBe(true);
    }
  });
  it("rejects malformed transfer links and prototype-key station ids", () => {
    const m = emptyMap("T");
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.transfers = {
      t1: { id: "t1", from: "a", to: "toString", label: { en: 1 as never } },
      t2: { id: "t2", from: "constructor", to: "constructor" },
    };
    const issues = validateMap(m);
    expect(issues.some((i) => i.path === "$.transfers.t1.to" && i.message.includes("unknown station"))).toBe(true);
    expect(issues.some((i) => i.path === "$.transfers.t1.label" && i.message === "values must be strings")).toBe(true);
    expect(issues.some((i) => i.path === "$.transfers.t2.from" && i.message.includes("unknown station"))).toBe(true);
    expect(issues.some((i) => i.path === "$.transfers.t2.to" && i.message.includes("unknown station"))).toBe(true);
    expect(issues.some((i) => i.path === "$.transfers.t2" && i.message.includes("must differ"))).toBe(true);
  });
  it("rejects prototype-key station references in segments and symbols", () => {
    const m = emptyMap("T");
    m.stations["a"] = {
      id: "a", name: { en: "A" }, position: { x: 0, y: 0 },
      kind: "normal", labelAnchor: "N", symbolId: "hasOwnProperty",
    };
    m.lines["l1"] = {
      id: "l1", name: { en: "L1" }, color: "#000000", style: "solid",
      segments: [{ from: "toString", to: "constructor" }],
    };
    const issues = validateMap(m);
    expect(issues.some((i) => i.path === "$.lines.l1.segments[0].from")).toBe(true);
    expect(issues.some((i) => i.path === "$.lines.l1.segments[0].to")).toBe(true);
    expect(issues.some((i) => i.path === "$.stations.a.symbolId")).toBe(true);
  });
});

describe("parseMapFile", () => {
  it("round-trips JSON", () => {
    const m = emptyMap("Hello");
    const text = JSON.stringify(m);
    expect(parseMapFile(text).meta.title).toBe("Hello");
  });
  it("errors name the fix for bad JSON", () => {
    expect(() => parseMapFile("{oops")).toThrow(/not valid JSON/);
  });
});
