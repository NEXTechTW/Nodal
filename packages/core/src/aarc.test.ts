import { describe, expect, it } from "vitest";
import { aarcToMetroMap, isAarc } from "./aarc.js";
import { validateMap } from "./validate.js";

describe("AARC import", () => {
  it("converts lines/points to MetroMap", () => {
    const aarc: import("./aarc.js").AarcFile = {
      lines: [{ id: 9, pts: [7, 11], name: "L1", nameSub: "Line One", color: "#123456" }],
      points: [
        { id: 7, pos: [100, 200], name: "桃園", nameS: "Taoyuan", dir: 1 },
        { id: 11, pos: [300, 200], name: "中央", nameS: "Central" },
      ],
    };
    expect(isAarc(aarc)).toBe(true);
    const m = aarcToMetroMap(aarc);
    expect(Object.keys(m.stations)).toHaveLength(2);
    expect(m.lines["aarc-9"]!.segments).toHaveLength(1);
    expect(m.lines["aarc-9"]!.color).toBe("#123456");
    expect(validateMap(m)).toEqual([]);
  });
  it("ignores dangling station refs", () => {
    const m = aarcToMetroMap({ lines: [{ id: 1, pts: [1, 99], name: "X", color: "#000000" }], points: [{ id: 1, pos: [0, 0] }] });
    expect(m.lines["aarc-1"]!.segments).toHaveLength(0);
  });
  it("keeps unnamed waypoint in the correct segment without bleeding into next segment", () => {
    const aarc: import("./aarc.js").AarcFile = {
      lines: [{ id: 1, pts: [7, 65, 68, 178], name: "Silver", color: "#C0C0C0" }],
      points: [
        { id: 7, pos: [100, 100], name: "S1" },
        { id: 65, pos: [150, 100] }, // unnamed junction waypoint
        { id: 68, pos: [200, 100], name: "S2" },
        { id: 178, pos: [300, 200], name: "S3" },
      ],
    };
    const m = aarcToMetroMap(aarc);
    const segs = m.lines["aarc-1"]!.segments;
    expect(segs).toHaveLength(2);
    // Waypoint 65 must be on seg 7->68, NOT on seg 68->178
    expect(segs[0]).toEqual({ from: "7", to: "68", waypoints: [{ x: 150, y: 100 }] });
    expect(segs[1]).toEqual({ from: "68", to: "178" });
  });
  it("scales line width relative to the default (width is a multiplier)", () => {
    const m = aarcToMetroMap({
      lines: [
        { id: 1, pts: [1, 2], color: "#000000", width: 2 },
        { id: 2, pts: [1, 2], color: "#111111", width: 0.5 },
        { id: 3, pts: [1, 2], color: "#222222", width: 1 },
        { id: 4, pts: [1, 2], color: "#333333" },
      ],
      points: [
        { id: 1, pos: [0, 0], name: "A" },
        { id: 2, pos: [100, 0], name: "B" },
      ],
    });
    expect(m.lines["aarc-1"]!.width).toBe(20);
    expect(m.lines["aarc-2"]!.width).toBe(5);
    expect(m.lines["aarc-3"]!.width).toBe(10);
    expect(m.lines["aarc-4"]!.width).toBeUndefined();
  });
  it("maps dashed line styles and skips terrain lines", () => {
    const m = aarcToMetroMap({
      lines: [
        { id: 1, pts: [1, 2], color: "#000000", style: 2 },
        { id: 2, pts: [1, 2], color: "#111111", type: 1 },
      ],
      lineStyles: [{ id: 2, layers: [{ dash: "4 4" }] }] as never,
      points: [
        { id: 1, pos: [0, 0], name: "A" },
        { id: 2, pos: [100, 0], name: "B" },
      ],
    });
    expect(m.lines["aarc-1"]!.style).toBe("dashed");
    expect(m.lines["aarc-2"]).toBeUndefined();
  });
  it("merges three coincident points into one station", () => {
    const m = aarcToMetroMap({
      lines: [
        { id: 1, pts: [1, 4], color: "#000000" },
        { id: 2, pts: [2, 5], color: "#111111" },
        { id: 3, pts: [3, 6], color: "#222222" },
      ],
      points: [
        { id: 1, pos: [0, 0], name: "Hub", nameS: "Hub" },
        { id: 2, pos: [10, 0], name: "Hub", nameS: "Hub" },
        { id: 3, pos: [5, 5], name: "Hub", nameS: "Hub" },
        { id: 4, pos: [200, 0], name: "A" },
        { id: 5, pos: [200, 100], name: "B" },
        { id: 6, pos: [200, 200], name: "C" },
      ],
    });
    expect(Object.keys(m.stations)).toHaveLength(4);
    expect(m.lines["aarc-3"]!.segments).toHaveLength(1);
    expect(m.lines["aarc-3"]!.segments[0]!.from).toBe("1");
  });
  it("prefers a named point as merge host over an unnamed first point", () => {
    const m = aarcToMetroMap({
      lines: [{ id: 1, pts: [2, 3], color: "#000000" }],
      points: [
        { id: 1, pos: [0, 0] },
        { id: 2, pos: [10, 0], name: "X", nameS: "X" },
        { id: 3, pos: [200, 0], name: "Y", nameS: "Y" },
      ],
    });
    expect(m.stations["2"]!.name.en).toBe("X");
    expect(m.lines["aarc-1"]!.segments).toHaveLength(1);
  });
  it("marks stations used by several lines as interchanges", () => {
    const m = aarcToMetroMap({
      lines: [
        { id: 1, pts: [1, 2], color: "#000000" },
        { id: 2, pts: [2, 3], color: "#111111" },
      ],
      points: [
        { id: 1, pos: [0, 0], name: "A" },
        { id: 2, pos: [100, 0], name: "B" },
        { id: 3, pos: [200, 0], name: "C" },
      ],
    });
    expect(m.stations["2"]!.kind).toBe("interchange");
    expect(m.stations["1"]!.kind).toBe("normal");
  });
  it("keeps nameP as the total label offset (anchor derived from nameP)", () => {
    const m = aarcToMetroMap({
      lines: [{ id: 1, pts: [1, 2], color: "#000000" }],
      points: [
        { id: 1, pos: [100, 100], name: "A", nameS: "A", dir: 1, nameP: [0, 20] },
        { id: 2, pos: [300, 100], name: "B", nameS: "B", nameP: [20, 0] },
      ],
    });
    // anchor gap = stationRadius(8) + 8 = 16, so the offset makes up the rest.
    expect(m.stations["1"]!.labelAnchor).toBe("S");
    expect(m.stations["1"]!.labelOffset).toEqual({ x: 0, y: 4 });
    expect(m.stations["2"]!.labelAnchor).toBe("E");
    expect(m.stations["2"]!.labelOffset).toEqual({ x: 4, y: 0 });
  });
  it("does not fabricate a segment across a missing point", () => {
    const m = aarcToMetroMap({
      lines: [{ id: 1, pts: [1, 99, 2, 3], color: "#000000" }],
      points: [
        { id: 1, pos: [0, 0], name: "A" },
        { id: 2, pos: [100, 0], name: "B" },
        { id: 3, pos: [200, 0], name: "C" },
      ],
    });
    expect(m.lines["aarc-1"]!.segments).toEqual([{ from: "2", to: "3" }]);
  });
  it("flushes trailing unnamed waypoints by closing back to the first station", () => {
    const m = aarcToMetroMap({
      lines: [{ id: 1, pts: [1, 2, 9, 1], color: "#000000" }],
      points: [
        { id: 1, pos: [0, 0], name: "A" },
        { id: 2, pos: [100, 0], name: "B" },
        { id: 9, pos: [50, 50] },
      ],
    });
    expect(m.lines["aarc-1"]!.segments).toEqual([
      { from: "1", to: "2" },
      { from: "2", to: "1", waypoints: [{ x: 50, y: 50 }] },
    ]);
  });
  it("treats links with no type as interchange links without creating transfers", () => {
    const m = aarcToMetroMap({
      lines: [{ id: 1, pts: [1, 2], color: "#000000" }],
      points: [
        { id: 1, pos: [0, 0], name: "A" },
        { id: 2, pos: [100, 0], name: "B" },
      ],
      pointLinks: [{ pts: [1, 2] }],
    });
    expect(m.stations["1"]!.kind).toBe("interchange");
    expect(m.stations["2"]!.kind).toBe("interchange");
    expect(Object.keys(m.transfers ?? {})).toHaveLength(0);
  });
  it("treats fat pointLinks as interchanges, dot links as transfers", () => {
    const m = aarcToMetroMap({
      lines: [{ id: 1, pts: [1, 2, 3, 4], color: "#000000" }],
      points: [
        { id: 1, pos: [0, 0], name: "A" },
        { id: 2, pos: [100, 0], name: "B" },
        { id: 3, pos: [200, 0], name: "C" },
        { id: 4, pos: [300, 0], name: "D" },
      ],
      pointLinks: [
        { pts: [1, 2], type: 0 },
        { pts: [3, 4], type: 2 },
      ],
    });
    expect(m.stations["1"]!.kind).toBe("interchange");
    expect(m.stations["2"]!.kind).toBe("interchange");
    expect(Object.keys(m.transfers ?? {})).toHaveLength(1);
    expect(m.transfers!["aarc-link-1"]!.from).toBe("3");
  });
  it("assigns each text tag to at most one transfer and keeps standalone tags as labels", () => {
    const m = aarcToMetroMap({
      lines: [{ id: 1, pts: [1, 2, 3, 4], color: "#000000" }],
      points: [
        { id: 1, pos: [0, 0], name: "A" },
        { id: 2, pos: [100, 0], name: "B" },
        { id: 3, pos: [120, 0], name: "C" },
        { id: 4, pos: [220, 0], name: "D" },
      ],
      pointLinks: [
        { pts: [1, 2], type: 2 },
        { pts: [3, 4], type: 2 },
      ],
      textTags: [
        { pos: [60, 10], text: "Near first", textS: "First" },
        { pos: [900, 900], text: "Far away", textS: "Far" },
      ],
    });
    // Merging: B(100) and C(120) are 20 apart so they merge; link 3->4 relabels.
    const transfers = Object.values(m.transfers ?? {});
    const labeled = transfers.filter((t) => t.label);
    expect(labeled).toHaveLength(1);
    const standalone = Object.values(m.labels).filter((l) => l.text.en === "Far");
    expect(standalone).toHaveLength(1);
  });
  it("skips malformed points instead of crashing", () => {
    const m = aarcToMetroMap({
      lines: [{ id: 1, pts: [1, 2], color: "#GGGGGG" }],
      points: [
        { id: 1, pos: [0, 0], name: "A" },
        { id: 2, pos: [100, 0], name: "B" },
        { id: 3 } as never,
        null as never,
      ],
    });
    expect(Object.keys(m.stations)).toHaveLength(2);
    expect(m.lines["aarc-1"]!.color).toBe("#0067C0");
    expect(validateMap(m)).toEqual([]);
  });
});
