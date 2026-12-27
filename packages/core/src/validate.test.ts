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
