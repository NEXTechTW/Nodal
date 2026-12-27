import { describe, expect, it } from "vitest";
import { emptyMap } from "./types.js";
import { findJourney } from "./journey.js";

function station(m: ReturnType<typeof emptyMap>, id: string, x: number, y = 0) {
  m.stations[id] = {
    id,
    name: { en: id.toUpperCase() },
    position: { x, y },
    kind: "normal",
    labelAnchor: "N",
  };
}

function line(m: ReturnType<typeof emptyMap>, id: string, color: string, pairs: [string, string][]) {
  m.lines[id] = {
    id,
    name: { en: id.toUpperCase() },
    color,
    style: "solid",
    width: 10,
    segments: pairs.map(([from, to]) => ({ from, to })),
  };
}

describe("findJourney", () => {
  it("rides along a line and transfers at a shared station", () => {
    const m = emptyMap("T");
    ["a", "b", "c", "d", "e"].forEach((id, i) => station(m, id, i * 100));
    line(m, "l1", "#f00", [
      ["a", "b"],
      ["b", "c"],
    ]);
    line(m, "l2", "#00f", [
      ["c", "d"],
      ["d", "e"],
    ]);
    const journey = findJourney(m, "a", "e");
    expect(journey.found).toBe(true);
    expect(journey.stops).toBe(4);
    expect(journey.transfers).toBe(1);
    expect(journey.walks).toBe(0);
    expect(journey.stations).toEqual(["a", "b", "c", "d", "e"]);
    expect(journey.legs).toEqual([
      { kind: "ride", lineId: "l1", stations: ["a", "b", "c"] },
      { kind: "ride", lineId: "l2", stations: ["c", "d", "e"] },
    ]);
  });

  it("returns an empty trip for the same station", () => {
    const m = emptyMap("T");
    station(m, "a", 0);
    const journey = findJourney(m, "a", "a");
    expect(journey.found).toBe(true);
    expect(journey.legs).toEqual([]);
    expect(journey.stops).toBe(0);
    expect(journey.stations).toEqual(["a"]);
  });

  it("reports missing stations and unreachable pairs", () => {
    const m = emptyMap("T");
    ["a", "b", "c", "d"].forEach((id, i) => station(m, id, i * 100, i >= 2 ? 200 : 0));
    line(m, "l1", "#f00", [["a", "b"]]);
    line(m, "l2", "#00f", [["c", "d"]]);
    expect(findJourney(m, "a", "nope").reason).toBe("missing");
    const blocked = findJourney(m, "a", "d");
    expect(blocked.found).toBe(false);
    expect(blocked.reason).toBe("unreachable");
    expect(blocked.legs).toEqual([]);
  });

  it("uses walking transfer links between nearby stations", () => {
    const m = emptyMap("T");
    ["a1", "a2", "b1", "b2"].forEach((id, i) => station(m, id, i * 100, 0));
    line(m, "l1", "#f00", [["a1", "a2"]]);
    line(m, "l2", "#00f", [["b1", "b2"]]);
    m.transfers = { t1: { id: "t1", from: "a2", to: "b1" } };
    const journey = findJourney(m, "a1", "b2");
    expect(journey.found).toBe(true);
    expect(journey.walks).toBe(1);
    expect(journey.transfers).toBe(0);
    expect(journey.stops).toBe(2);
    expect(journey.legs.map((l) => l.kind)).toEqual(["ride", "walk", "ride"]);
    expect(journey.legs[1]).toEqual({ kind: "walk", from: "a2", to: "b1", transferId: "t1" });
  });

  it("prefers a line change when the transfer penalty is low enough", () => {
    const m = emptyMap("T");
    ["a", "c", "b", "x", "y"].forEach((id, i) => station(m, id, i * 100));
    line(m, "slow", "#f00", [
      ["a", "x"],
      ["x", "y"],
      ["y", "b"],
    ]);
    line(m, "fast1", "#0f0", [["a", "c"]]);
    line(m, "fast2", "#00f", [["c", "b"]]);
    const withPenalty = findJourney(m, "a", "b");
    expect(withPenalty.stops).toBe(3);
    expect(withPenalty.transfers).toBe(0);
    const cheapTransfer = findJourney(m, "a", "b", { transferPenalty: 0 });
    expect(cheapTransfer.stops).toBe(2);
    expect(cheapTransfer.transfers).toBe(1);
  });

  it("handles branches and reversed segment direction", () => {
    const m = emptyMap("T");
    ["a", "b", "c", "d"].forEach((id, i) => station(m, id, i * 100));
    line(m, "l1", "#f00", [
      ["c", "b"],
      ["b", "a"],
      ["b", "d"],
    ]);
    const journey = findJourney(m, "c", "d");
    expect(journey.found).toBe(true);
    expect(journey.stops).toBe(2);
    expect(journey.transfers).toBe(0);
    expect(journey.stations).toEqual(["c", "b", "d"]);
    expect(journey.legs).toEqual([{ kind: "ride", lineId: "l1", stations: ["c", "b", "d"] }]);
  });

  it("can start on foot from a station without a line", () => {
    const m = emptyMap("T");
    ["solo", "a", "b"].forEach((id, i) => station(m, id, i * 100));
    line(m, "l1", "#f00", [["a", "b"]]);
    m.transfers = { walk: { id: "walk", from: "solo", to: "a" } };
    const journey = findJourney(m, "solo", "b");
    expect(journey.found).toBe(true);
    expect(journey.walks).toBe(1);
    expect(journey.stops).toBe(1);
    expect(journey.legs[0]).toMatchObject({ kind: "walk", from: "solo", to: "a" });
  });
});
