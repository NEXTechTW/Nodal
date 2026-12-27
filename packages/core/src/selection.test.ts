import { describe, expect, it } from "vitest";
import { emptyMap, type MetroMap, type Station } from "./types.js";
import { moveStationsCommand } from "./commands.js";
import {
  alignStationMoves,
  distributeStationMoves,
  duplicateStationSelection,
  snapPositionsToGuides,
} from "./selection.js";

function station(id: string, x: number, y: number): Station {
  return { id, name: { en: id }, position: { x, y }, kind: "normal", labelAnchor: "N" };
}

function board(): Record<string, Station> {
  return {
    a: station("a", 0, 0),
    b: station("b", 100, 60),
    c: station("c", 300, 20),
    d: station("d", 40, 200),
  };
}

describe("alignStationMoves", () => {
  it("aligns selected stations to their shared left, center, right, top, middle and bottom", () => {
    const stations = board();
    expect(alignStationMoves(stations, ["a", "b", "d"], "left").map((m) => [m.id, m.to])).toEqual([
      ["b", { x: 0, y: 60 }],
      ["d", { x: 0, y: 200 }],
    ]);
    expect(alignStationMoves(stations, ["a", "b", "d"], "right").map((m) => [m.id, m.to])).toEqual([
      ["a", { x: 100, y: 0 }],
      ["d", { x: 100, y: 200 }],
    ]);
    expect(alignStationMoves(stations, ["a", "c"], "center").map((m) => [m.id, m.to])).toEqual([
      ["a", { x: 150, y: 0 }],
      ["c", { x: 150, y: 20 }],
    ]);
    expect(alignStationMoves(stations, ["a", "b", "d"], "top").map((m) => [m.id, m.to])).toEqual([
      ["b", { x: 100, y: 0 }],
      ["d", { x: 40, y: 0 }],
    ]);
    expect(alignStationMoves(stations, ["b", "d"], "middle").map((m) => [m.id, m.to])).toEqual([
      ["b", { x: 100, y: 130 }],
      ["d", { x: 40, y: 130 }],
    ]);
    expect(alignStationMoves(stations, ["a", "b", "d"], "bottom").map((m) => [m.id, m.to])).toEqual([
      ["a", { x: 0, y: 200 }],
      ["b", { x: 100, y: 200 }],
    ]);
  });

  it("ignores unknown and repeated ids and needs two real stations", () => {
    const stations = board();
    expect(alignStationMoves(stations, ["a", "missing", "a"], "left")).toEqual([]);
    expect(alignStationMoves(stations, ["b", "b"], "right")).toEqual([]);
  });
});

describe("distributeStationMoves", () => {
  it("spaces middle stations evenly along an axis and leaves the ends fixed", () => {
    const stations = {
      a: station("a", 0, 0),
      b: station("b", 15, 25),
      c: station("c", 90, 70),
      d: station("d", 300, 120),
    };
    expect(distributeStationMoves(stations, ["d", "b", "a", "c"], "x")).toEqual([
      { id: "b", from: { x: 15, y: 25 }, to: { x: 100, y: 25 } },
      { id: "c", from: { x: 90, y: 70 }, to: { x: 200, y: 70 } },
    ]);
    expect(distributeStationMoves(stations, ["a", "b", "c", "d"], "y")).toEqual([
      { id: "b", from: { x: 15, y: 25 }, to: { x: 15, y: 40 } },
      { id: "c", from: { x: 90, y: 70 }, to: { x: 90, y: 80 } },
    ]);
  });

  it("requires three stations", () => {
    expect(distributeStationMoves(board(), ["a", "b"], "x")).toEqual([]);
  });
});

describe("duplicateStationSelection", () => {
  it("copies stations, internal segments and waypoints as one group", () => {
    const map: MetroMap = emptyMap("T");
    map.stations = board();
    map.lines["l1"] = {
      id: "l1",
      name: { en: "Line" },
      color: "#0067C0",
      style: "solid",
      width: 10,
      segments: [
        { from: "a", to: "b", waypoints: [{ x: 20, y: 0 }] },
        { from: "b", to: "c" },
      ],
    };
    let next = 0;
    const result = duplicateStationSelection(map, ["a", "b"], () => `n${++next}`, { x: 50, y: 25 });
    expect(result.newIds).toEqual(["n1", "n2"]);
    expect(result.map.stations["n1"]).toMatchObject({
      id: "n1",
      position: { x: 50, y: 25 },
      name: { en: "a" },
    });
    expect(result.map.stations["n2"]!.position).toEqual({ x: 150, y: 85 });
    expect(result.map.lines["l1"]!.segments).toEqual([
      { from: "a", to: "b", waypoints: [{ x: 20, y: 0 }] },
      { from: "b", to: "c" },
      { from: "n1", to: "n2", waypoints: [{ x: 70, y: 25 }] },
    ]);
    // The original map is untouched.
    expect(Object.keys(map.stations)).toHaveLength(4);
    expect(map.lines["l1"]!.segments).toHaveLength(2);
  });

  it("returns the map unchanged when no station is selected", () => {
    const map = emptyMap("T");
    const result = duplicateStationSelection(map, ["missing"], () => "n1");
    expect(result.map).toBe(map);
    expect(result.newIds).toEqual([]);
  });
});

describe("snapPositionsToGuides", () => {
  it("snaps each axis to the nearest stationary station within the threshold", () => {
    expect(
      snapPositionsToGuides({ a: { x: 97, y: 52 } }, [{ x: 100, y: 0 }, { x: 0, y: 50 }], 6),
    ).toEqual({ dx: 3, dy: -2, x: 100, y: 50 });
  });

  it("uses the closest match and ignores guides beyond the threshold", () => {
    expect(
      snapPositionsToGuides(
        { a: { x: 10, y: 10 } },
        [{ x: 16, y: 40 }, { x: 13, y: 60 }],
        5,
      ),
    ).toEqual({ dx: 3, dy: 0, x: 13, y: null });
    expect(
      snapPositionsToGuides({ a: { x: 10, y: 10 } }, [{ x: 30, y: 30 }], 5),
    ).toEqual({ dx: 0, dy: 0, x: null, y: null });
  });

  it("snaps a whole group when any moving station lines up", () => {
    expect(
      snapPositionsToGuides(
        { a: { x: 0, y: 0 }, b: { x: 90, y: 40 } },
        [{ x: 100, y: 80 }],
        12,
      ),
    ).toEqual({ dx: 10, dy: 0, x: 100, y: null });
  });
});

describe("moveStationsCommand", () => {
  it("moves and restores several stations in one step", () => {
    const map = emptyMap("T");
    map.stations = board();
    const cmd = moveStationsCommand(
      [
        { id: "a", from: { x: 0, y: 0 }, to: { x: 10, y: 20 } },
        { id: "b", from: { x: 100, y: 60 }, to: { x: 110, y: 80 } },
        { id: "missing", from: { x: 0, y: 0 }, to: { x: 1, y: 1 } },
      ],
      "Move stations",
    );
    const moved = cmd.apply(map);
    expect(moved.stations["a"]!.position).toEqual({ x: 10, y: 20 });
    expect(moved.stations["b"]!.position).toEqual({ x: 110, y: 80 });
    const restored = cmd.revert(moved);
    expect(restored.stations["a"]!.position).toEqual({ x: 0, y: 0 });
    expect(restored.stations["b"]!.position).toEqual({ x: 100, y: 60 });
  });
});
