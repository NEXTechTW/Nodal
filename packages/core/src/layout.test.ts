import { describe, expect, it } from "vitest";
import { emptyMap } from "./types.js";
import { avoidLabelOverlaps, chainPoints, chainPointsWithMeta, computeParallelOffsets, labelBox, lineChains, octilinearRoute, offsetPolyline, routedPoints, stationLabelLines, trackKey } from "./layout.js";

function twoStations() {
  const m = emptyMap("T");
  m.stations["a"] = { id: "a", name: { en: "Alpha" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
  m.stations["b"] = { id: "b", name: { en: "Beta" }, position: { x: 100, y: 0 }, kind: "normal", labelAnchor: "N" };
  return m;
}

describe("trackKey / parallel offsets", () => {
  it("treats A→B and B→A as the same track", () => {
    expect(trackKey("a", "b")).toBe(trackKey("b", "a"));
  });
  it("leaves single-line tracks unshifted", () => {
    const m = twoStations();
    m.lines["l1"] = { id: "l1", name: { en: "L1" }, color: "#000000", style: "solid", segments: [{ from: "a", to: "b" }] };
    expect(computeParallelOffsets(m).bySegment.size).toBe(0);
  });
  it("centres two shared lines at ±step/2", () => {
    const m = twoStations();
    m.lines["l1"] = { id: "l1", name: { en: "L1" }, color: "#000000", style: "solid", segments: [{ from: "a", to: "b" }] };
    m.lines["l2"] = { id: "l2", name: { en: "L2" }, color: "#111111", style: "solid", segments: [{ from: "b", to: "a" }] };
    const r = computeParallelOffsets(m, 10);
    expect(r.sharedTracks).toBe(1);
    expect(r.bySegment.get("l1")!.get(0)).toBe(-5);
    expect(r.bySegment.get("l2")!.get(0)).toBe(5);
  });
  it("offsets a polyline by the segment normal", () => {
    const out = offsetPolyline([{ x: 0, y: 0 }, { x: 100, y: 0 }], 5);
    expect(out[0]).toEqual({ x: 0, y: 5 });
    expect(out[1]).toEqual({ x: 100, y: 5 });
  });
  it("offsets a multi-segment polyline keeping horizontal segment horizontal", () => {
    const out = offsetPolyline([{ x: 200, y: 100 }, { x: 300, y: 200 }, { x: 400, y: 200 }], 10);
    expect(out[1]?.y).toBeCloseTo(210);
    expect(out[2]?.y).toBe(210);
  });
  it("applies parallel offsets per-segment in chainPoints", () => {
    const m = emptyMap("T");
    m.stations["s1"] = { id: "s1", name: { en: "S1" }, position: { x: 0, y: 100 }, kind: "normal", labelAnchor: "N" };
    m.stations["s2"] = { id: "s2", name: { en: "S2" }, position: { x: 100, y: 100 }, kind: "normal", labelAnchor: "N" };
    m.stations["s3"] = { id: "s3", name: { en: "S3" }, position: { x: 200, y: 100 }, kind: "normal", labelAnchor: "N" };
    m.stations["s4"] = { id: "s4", name: { en: "S4" }, position: { x: 100, y: 0 }, kind: "normal", labelAnchor: "N" };

    m.lines["l1"] = {
      id: "l1",
      name: { en: "L1" },
      color: "#000",
      style: "solid",
      segments: [{ from: "s1", to: "s2" }, { from: "s2", to: "s3" }],
    };
    m.lines["l2"] = {
      id: "l2",
      name: { en: "L2" },
      color: "#111",
      style: "solid",
      segments: [{ from: "s4", to: "s2" }, { from: "s2", to: "s3" }],
    };

    const offsets = computeParallelOffsets(m, 10).bySegment;
    const ptsL1 = chainPoints(m, ["s1", "s2", "s3"], "l1", offsets);
    const ptsL2 = chainPoints(m, ["s4", "s2", "s3"], "l2", offsets);

    // Segment s1->s2 on l1 is single: offset is 0, y stays 100
    expect(ptsL1[0]?.y).toBe(100);
    // Shared segment s2->s3 on l1 has offset -5 -> y = 95
    expect(ptsL1[ptsL1.length - 1]?.y).toBe(95);

    // Shared segment s2->s3 on l2 has offset +5 -> y = 105
    expect(ptsL2[ptsL2.length - 1]?.y).toBe(105);
  });
});

describe("straight segment routing", () => {
  it("draws a non-axis segment straight instead of inserting an elbow", () => {
    // Taoyuan Green Line G06 -> G07 in the reported screenshot: (2700,3100) -> (2800,2900)
    expect(routedPoints({ x: 2700, y: 3100 }, { x: 2800, y: 2900 })).toEqual([
      { x: 2700, y: 3100 },
      { x: 2800, y: 2900 },
    ]);
  });
  it("chainPoints keeps station geometry without forced elbows", () => {
    const m = emptyMap("T");
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: 2800, y: 2900 }, kind: "normal", labelAnchor: "N" };
    m.stations["b"] = { id: "b", name: { en: "B" }, position: { x: 2700, y: 3100 }, kind: "normal", labelAnchor: "N" };
    m.lines["l1"] = { id: "l1", name: { en: "L1" }, color: "#000000", style: "solid", segments: [{ from: "a", to: "b" }] };
    expect(chainPoints(m, ["a", "b"], "l1")).toEqual([
      { x: 2800, y: 2900 },
      { x: 2700, y: 3100 },
    ]);
  });
});

describe("parallel offsets with reversed segment direction", () => {
  it("separates tracks even when the shared segment is authored backwards", () => {
    const m = emptyMap("T");
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: 0, y: 100 }, kind: "normal", labelAnchor: "N" };
    m.stations["b"] = { id: "b", name: { en: "B" }, position: { x: 200, y: 100 }, kind: "normal", labelAnchor: "N" };
    m.lines["l1"] = { id: "l1", name: { en: "L1" }, color: "#000000", style: "solid", segments: [{ from: "a", to: "b" }] };
    m.lines["l2"] = { id: "l2", name: { en: "L2" }, color: "#111111", style: "solid", segments: [{ from: "b", to: "a" }] };
    const offsets = computeParallelOffsets(m, 10).bySegment;
    const y1 = chainPoints(m, ["a", "b"], "l1", offsets).map((p) => p.y);
    const y2 = chainPoints(m, ["b", "a"], "l2", offsets).map((p) => p.y);
    // The two tracks must be 10 units apart, not stacked on the same y.
    expect(Math.abs(y1[0]! - y2[0]!)).toBe(10);
  });
});

describe("chainPoints with dangling references", () => {
  it("still draws a valid segment after a missing middle station", () => {
    const m = emptyMap("T");
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.stations["c"] = { id: "c", name: { en: "C" }, position: { x: 100, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.stations["d"] = { id: "d", name: { en: "D" }, position: { x: 200, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.lines["l1"] = {
      id: "l1", name: { en: "L1" }, color: "#000000", style: "solid",
      segments: [{ from: "a", to: "ghost" }, { from: "ghost", to: "c" }, { from: "c", to: "d" }],
    };
    expect(chainPoints(m, ["a", "ghost", "c", "d"], "l1")).toEqual([
      { x: 100, y: 0 },
      { x: 200, y: 0 },
    ]);
  });
});

describe("station labels", () => {
  it("returns no labels for an unnamed station", () => {
    const m = emptyMap("T");
    const st = { id: "a", name: { en: "" }, position: { x: 0, y: 0 }, kind: "normal" as const, labelAnchor: "N" as const };
    m.stations["a"] = st;
    expect(stationLabelLines(st, m)).toEqual([]);
  });
  it("recognizes every Chinese name key for bilingual labels", () => {
    const keys = ["zh-TW", "zh-Hant", "zh-HK", "zh-MO", "zh", "zh-Hans", "zh-CN", "zh-SG"];
    for (const key of keys) {
      const m = emptyMap("T");
      const st = {
        id: "a",
        name: { en: "Central", [key]: "中央" },
        position: { x: 0, y: 0 },
        kind: "normal" as const,
        labelAnchor: "N" as const,
      };
      m.stations["a"] = st;
      const lines = stationLabelLines(st, m, "N", true);
      expect(lines.map((l) => l.text), key).toEqual(["中央", "Central"]);
    }
  });
  it("skips blank Chinese values when choosing the bilingual label", () => {
    const m = emptyMap("T");
    const st = {
      id: "a",
      name: { en: "Central", "zh-TW": "   ", "zh-Hant": "中央" },
      position: { x: 0, y: 0 },
      kind: "normal" as const,
      labelAnchor: "N" as const,
    };
    expect(stationLabelLines(st, m, "N", true).map((l) => l.text)).toEqual(["中央", "Central"]);
  });
});

describe("line chains", () => {
  it("merges unordered contiguous segments into one chain from both ends", () => {
    const m = emptyMap("T");
    for (const id of ["a", "b", "c", "d", "e"]) {
      m.stations[id] = { id, name: { en: id.toUpperCase() }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    }
    m.lines["l1"] = {
      id: "l1",
      name: { en: "L1" },
      color: "#000000",
      style: "solid",
      segments: [
        { from: "b", to: "c" },
        { from: "d", to: "e" },
        { from: "a", to: "b" },
        { from: "c", to: "d" },
      ],
    };
    expect(lineChains(m, "l1")).toEqual([["a", "b", "c", "d", "e"]]);
  });
  it("assigns distinct waypoints to duplicate A<->B segments", () => {
    const m = twoStations();
    m.lines["l1"] = {
      id: "l1",
      name: { en: "L1" },
      color: "#000000",
      style: "solid",
      segments: [
        { from: "a", to: "b", waypoints: [{ x: 50, y: 50 }] },
        { from: "a", to: "b", waypoints: [{ x: 50, y: -50 }] },
      ],
    };
    const geo = chainPointsWithMeta(m, ["a", "b", "a", "b"], "l1");
    expect(geo.points.filter((p) => p.y === 50)).toHaveLength(1);
    expect(geo.points.filter((p) => p.y === -50)).toHaveLength(1);
  });
});

describe("label avoidance", () => {
  it("keeps non-overlapping anchors and moves only the collider", () => {
    const m = emptyMap("T");
    m.style.fontSize = 14;
    // Two stations close together, both anchored N — labels collide.
    m.stations["a"] = { id: "a", name: { en: "LongNameAlpha" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.stations["b"] = { id: "b", name: { en: "LongNameBeta" }, position: { x: 30, y: 0 }, kind: "normal", labelAnchor: "N" };
    const out = avoidLabelOverlaps(m);
    // First station keeps N; second must move.
    expect(out.stations["a"]!.labelAnchor).toBe("N");
    expect(out.stations["b"]!.labelAnchor).not.toBe("N");
    // No overlap between the chosen boxes.
    const ba = labelBox(out.stations["a"]!, out);
    const bb = labelBox(out.stations["b"]!, out);
    const overlap = ba.x0 < bb.x1 && ba.x1 > bb.x0 && ba.y0 < bb.y1 && ba.y1 > bb.y0;
    expect(overlap).toBe(false);
  });
  it("is deterministic by id order", () => {
    const m = twoStations();
    expect(avoidLabelOverlaps(m)).toEqual(avoidLabelOverlaps(m));
  });
});

describe("octilinearRoute", () => {
  it("keeps aligned H, V, and 45° segments straight", () => {
    expect(octilinearRoute({ x: 0, y: 0 }, { x: 100, y: 0 })).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }]);
    expect(octilinearRoute({ x: 0, y: 0 }, { x: 0, y: 100 })).toEqual([{ x: 0, y: 0 }, { x: 0, y: 100 }]);
    expect(octilinearRoute({ x: 0, y: 0 }, { x: 100, y: 100 })).toEqual([{ x: 0, y: 0 }, { x: 100, y: 100 }]);
  });
  it("uses a 90° L-bend when continuing a horizontal or vertical run", () => {
    expect(octilinearRoute({ x: 0, y: 100 }, { x: 120, y: 0 }, "H", "V")).toEqual([
      { x: 0, y: 100 },
      { x: 120, y: 100 },
      { x: 120, y: 0 },
    ]);
    expect(octilinearRoute({ x: 0, y: 0 }, { x: 120, y: 80 }, "V", "H")).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 80 },
      { x: 120, y: 80 },
    ]);
  });
  it("uses a single 45° dogleg by default", () => {
    // Tall (G06 -> G07 style): V then 45°
    expect(octilinearRoute({ x: 0, y: 0 }, { x: 100, y: 200 })).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 100 },
      { x: 100, y: 200 },
    ]);
    // Wide (S18 -> S17 style): 45° then H
    expect(octilinearRoute({ x: 0, y: 0 }, { x: 200, y: 100 }, "H")).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      { x: 200, y: 100 },
    ]);
  });
  it("marks only real stations as skipped in chainPointsWithMeta", () => {
    const m = emptyMap("T");
    m.stations["a"] = { id: "a", name: { en: "A" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
    m.stations["b"] = { id: "b", name: { en: "B" }, position: { x: 100, y: 200 }, kind: "normal", labelAnchor: "N" };
    m.lines["l1"] = { id: "l1", name: { en: "L1" }, color: "#000", style: "solid", segments: [{ from: "a", to: "b" }] };
    const geo = chainPointsWithMeta(m, ["a", "b"], "l1", undefined, { octilinear: true });
    expect(geo.points).toHaveLength(3);
    expect([...geo.stationIndices]).toEqual([0, 2]);
  });
});
