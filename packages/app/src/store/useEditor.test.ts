import { beforeEach, describe, expect, it } from "vitest";
import { emptyMap } from "@nodal/core";
import { useEditor } from "./useEditor.js";

function fixture() {
  const m = emptyMap("T");
  m.stations["a"] = { id: "a", name: { en: "Alpha" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
  m.stations["b"] = { id: "b", name: { en: "Beta" }, position: { x: 200, y: 0 }, kind: "normal", labelAnchor: "N" };
  m.lines["l1"] = { id: "l1", name: { en: "L1" }, color: "#000000", style: "solid", width: 10, segments: [] };
  return m;
}

beforeEach(() => {
  useEditor.getState().loadMap(fixture());
  useEditor.getState().setActiveLine("l1");
});

describe("label settings are not reset by later edits", () => {
  it("connecting stations keeps the chosen anchor and offset", () => {
    const s = useEditor.getState();
    s.setStationAnchor("a", "SE");
    s.setStationLabelOffset("a", { x: 15, y: -10 });
    s.connectStations("l1", "a", "b");
    const st = useEditor.getState().map.stations["a"]!;
    expect(st.labelAnchor).toBe("SE");
    expect(st.labelOffset).toEqual({ x: 15, y: -10 });
    expect(useEditor.getState().map.lines["l1"]!.segments).toHaveLength(1);
  });

  it("anchor change can be undone and redone", () => {
    const s = useEditor.getState();
    s.setStationAnchor("a", "W");
    expect(useEditor.getState().map.stations["a"]!.labelAnchor).toBe("W");
    s.undo();
    expect(useEditor.getState().map.stations["a"]!.labelAnchor).toBe("N");
    s.redo();
    expect(useEditor.getState().map.stations["a"]!.labelAnchor).toBe("W");
  });

  it("moving a station keeps rotation and label offset", () => {
    const s = useEditor.getState();
    s.setStationRotation("a", 90);
    s.setStationLabelOffset("a", { x: 5, y: 5 });
    s.setStationPosition("a", { x: 40, y: 40 });
    const st = useEditor.getState().map.stations["a"]!;
    expect(st.position).toEqual({ x: 40, y: 40 });
    expect(st.rotation).toBe(90);
    expect(st.labelOffset).toEqual({ x: 5, y: 5 });
  });

  it("map style changes survive connecting stations", () => {
    const s = useEditor.getState();
    s.setFontSize(20);
    s.setStationRadius(12);
    s.connectStations("l1", "a", "b");
    expect(useEditor.getState().map.style.fontSize).toBe(20);
    expect(useEditor.getState().map.style.stationRadius).toBe(12);
  });

  it("reset label placement clears anchor and offset, undo restores them", () => {
    const s = useEditor.getState();
    s.setStationAnchor("a", "SW");
    s.setStationLabelOffset("a", { x: 30, y: 10 });
    s.resetStationLabelPlacement("a");
    let st = useEditor.getState().map.stations["a"]!;
    expect(st.labelAnchor).toBe("N");
    expect(st.labelOffset).toBeUndefined();
    s.undo();
    st = useEditor.getState().map.stations["a"]!;
    expect(st.labelAnchor).toBe("SW");
    expect(st.labelOffset).toEqual({ x: 30, y: 10 });
  });

  it("apply anchor to all stations updates every station in one undo step", () => {
    const s = useEditor.getState();
    s.applyAnchorToAllStations("S");
    expect(useEditor.getState().map.stations["a"]!.labelAnchor).toBe("S");
    expect(useEditor.getState().map.stations["b"]!.labelAnchor).toBe("S");
    s.undo();
    expect(useEditor.getState().map.stations["a"]!.labelAnchor).toBe("N");
    expect(useEditor.getState().map.stations["b"]!.labelAnchor).toBe("N");
  });

  it("connecting does not change the station selection", () => {
    const s = useEditor.getState();
    s.selectStation("a");
    s.connectStations("l1", "a", "b");
    expect(useEditor.getState().selectedStationId).toBe("a");
    expect(useEditor.getState().activeLineId).toBe("l1");
  });
});
