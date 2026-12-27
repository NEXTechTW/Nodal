import { describe, expect, it } from "vitest";
import { emptyMap } from "./types.js";
import { analyzeNetwork } from "./network.js";

function station(m: ReturnType<typeof emptyMap>, id: string, x: number, y = 0, name = id.toUpperCase()) {
  m.stations[id] = {
    id,
    name: name ? { en: name } : {},
    position: { x, y },
    kind: "normal",
    labelAnchor: "N",
  };
}

function line(m: ReturnType<typeof emptyMap>, id: string, pairs: [string, string][], color = "#f00") {
  m.lines[id] = {
    id,
    name: { en: id.toUpperCase() },
    color,
    style: "solid",
    width: 10,
    segments: pairs.map(([from, to]) => ({ from, to })),
  };
}

describe("analyzeNetwork", () => {
  it("reports a clean connected map", () => {
    const m = emptyMap("T");
    station(m, "a", 0);
    station(m, "b", 100);
    station(m, "c", 200);
    line(m, "l1", [
      ["a", "b"],
      ["b", "c"],
    ]);
    const report = analyzeNetwork(m);
    expect(report.stationCount).toBe(3);
    expect(report.lineCount).toBe(1);
    expect(report.segmentCount).toBe(2);
    expect(report.routeLength).toBe(200);
    expect(report.orphanStationIds).toEqual([]);
    expect(report.unnamedStationIds).toEqual([]);
    expect(report.emptyLineIds).toEqual([]);
    expect(report.brokenSegments).toEqual([]);
    expect(report.overlappingStationGroups).toEqual([]);
    expect(report.components).toHaveLength(1);
    expect(report.splitParts).toBe(1);
    expect(report.issueCount).toBe(0);
  });

  it("counts transfer stations, shared tracks, and waypoint length", () => {
    const m = emptyMap("T");
    station(m, "a", 0);
    station(m, "b", 100);
    station(m, "c", 100, 100);
    line(m, "l1", [["a", "b"]], "#f00");
    line(m, "l2", [["b", "a"]], "#0f0");
    m.lines.l2!.segments[0]!.waypoints = [{ x: 50, y: 50 }];
    m.stations.c!.kind = "interchange";
    const report = analyzeNetwork(m);
    expect(report.transferStations).toBe(2);
    expect(report.interchangeStations).toBe(1);
    expect(report.sharedTracks).toBe(1);
    expect(report.routeLength).toBeCloseTo(100 + Math.hypot(50, 50) * 2, 5);
  });

  it("finds orphans, unnamed stations, empty and broken lines, and overlaps", () => {
    const m = emptyMap("T");
    station(m, "a", 0);
    station(m, "b", 100);
    station(m, "orphan", 400, 0, "Orphan");
    station(m, "blank", 500, 0, "");
    station(m, "dup1", 200, 0, "Dup One");
    station(m, "dup2", 200.1, 0.1, "Dup Two");
    line(m, "l1", [["a", "b"]]);
    line(m, "ghost", []);
    line(m, "broken", [["a", "missing"]]);
    const report = analyzeNetwork(m);
    expect(report.orphanStationIds).toEqual(["blank", "dup1", "dup2", "orphan"]);
    expect(report.unnamedStationIds).toEqual(["blank"]);
    expect(report.emptyLineIds).toEqual(["ghost"]);
    expect(report.brokenSegments).toEqual([{ lineId: "broken", index: 0 }]);
    expect(report.overlappingStationGroups).toEqual([["dup1", "dup2"]]);
    expect(report.issueCount).toBe(4 + 1 + 1 + 1 + 1);
  });

  it("splits components into separate parts and joins transfer links", () => {
    const m = emptyMap("T");
    ["a", "b", "c", "d"].forEach((id, i) => station(m, id, i * 100));
    line(m, "l1", [["a", "b"]]);
    line(m, "l2", [["c", "d"]]);
    let report = analyzeNetwork(m);
    expect(report.components).toHaveLength(2);
    expect(report.splitParts).toBe(2);
    expect(report.issueCount).toBe(1);
    m.transfers = { t: { id: "t", from: "b", to: "c" } };
    report = analyzeNetwork(m);
    expect(report.components).toHaveLength(1);
    expect(report.components[0]!.lineIds).toEqual(["l1", "l2"]);
    expect(report.splitParts).toBe(1);
    expect(report.issueCount).toBe(0);
  });

  it("returns a zeroed report for an empty map", () => {
    const report = analyzeNetwork(emptyMap());
    expect(report.issueCount).toBe(0);
    expect(report.components).toEqual([]);
    expect(report.splitParts).toBe(0);
  });
});
