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

  it("connecting the same pair twice adds no phantom undo entry", () => {
    const s = useEditor.getState();
    s.connectStations("l1", "a", "b");
    const historyLen = useEditor.getState().stack.history().length;
    s.connectStations("l1", "b", "a"); // reversed duplicate
    expect(useEditor.getState().stack.history().length).toBe(historyLen);
    s.undo();
    expect(useEditor.getState().map.lines["l1"]!.segments).toHaveLength(0);
  });

  it("undoing AddLine clears the dangling line selection", () => {
    const s = useEditor.getState();
    const id = s.addLine("New");
    expect(useEditor.getState().selectedLineId).toBe(id);
    s.undo();
    expect(useEditor.getState().selectedLineId).toBeNull();
    expect(useEditor.getState().activeLineId).toBeNull();
  });

  it("adding a station clears any line selection", () => {
    const s = useEditor.getState();
    s.selectLine("l1");
    const id = s.addStation({ x: 50, y: 50 });
    expect(useEditor.getState().selectedStationId).toBe(id);
    expect(useEditor.getState().selectedLineId).toBeNull();
  });

  it("paste style clears rotation and label offset when the source has none", () => {
    const s = useEditor.getState();
    s.setStationRotation("b", 90);
    s.setStationLabelOffset("b", { x: 7, y: 7 });
    s.copyStationAttrs("a"); // plain station: no rotation, no offset
    s.pasteStationAttrs("b");
    const st = useEditor.getState().map.stations["b"]!;
    expect(st.rotation).toBeUndefined();
    expect(st.labelOffset).toBeUndefined();
  });

  it("clicking the current station kind does not clear a custom mark", () => {
    const map = fixture();
    map.stations["a"]!.symbolId = "sym1";
    map.stationSymbols = { sym1: { id: "sym1", name: "S", layers: [] } };
    useEditor.getState().loadMap(map);
    const s = useEditor.getState();
    s.setStationKind("a", "normal");
    expect(useEditor.getState().map.stations["a"]!.symbolId).toBe("sym1");
  });

  it("corner radius writes into the map style and is undoable", () => {
    const s = useEditor.getState();
    s.setCornerRadius(4);
    expect(useEditor.getState().map.style.cornerRadius).toBe(4);
    s.connectStations("l1", "a", "b");
    expect(useEditor.getState().map.style.cornerRadius).toBe(4);
    s.undo(); // undo connect
    s.undo(); // undo corner radius
    expect(useEditor.getState().map.style.cornerRadius).toBe(36);
  });

  it("invalid hex colors are rejected by the setters", () => {
    const s = useEditor.getState();
    s.setLineColor("l1", "red");
    expect(useEditor.getState().map.lines["l1"]!.color).toBe("#000000");
    s.setMapBackground("#12");
    expect(useEditor.getState().map.style.background).not.toBe("#12");
  });

  it("applying a template is one undoable step", () => {
    const s = useEditor.getState();
    s.applyTemplate({ name: "T", style: { fontSize: 20 } });
    expect(useEditor.getState().map.style.fontSize).toBe(20);
    s.undo();
    expect(useEditor.getState().map.style.fontSize).toBe(14);
  });

  it("undoing a station deletion restores segment order", () => {
    const map = fixture();
    map.stations["c"] = { id: "c", name: { en: "C" }, position: { x: 400, y: 0 }, kind: "normal", labelAnchor: "N" };
    map.lines["l1"]!.segments = [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
    ];
    useEditor.getState().loadMap(map);
    const s = useEditor.getState();
    s.selectStation("b");
    s.deleteSelectedStation();
    expect(useEditor.getState().map.lines["l1"]!.segments).toEqual([]);
    s.undo();
    expect(useEditor.getState().map.lines["l1"]!.segments).toEqual([
      { from: "a", to: "b" },
      { from: "b", to: "c" },
    ]);
  });

  it("deleting a hidden line does not leave it hidden after undo", () => {
    const s = useEditor.getState();
    s.toggleLineVisibility("l1");
    expect(useEditor.getState().hiddenLineIds["l1"]).toBe(true);
    s.deleteLine("l1");
    s.undo();
    expect(useEditor.getState().hiddenLineIds["l1"]).toBeFalsy();
  });
});

describe("journey planner state", () => {
  it("opens, plans, swaps, clears and closes endpoints", () => {
    const s = useEditor.getState();
    s.openJourney();
    expect(useEditor.getState().journeyOpen).toBe(true);
    s.setJourneyFrom("a");
    s.setJourneyTo("b");
    expect(useEditor.getState().journeyFrom).toBe("a");
    expect(useEditor.getState().journeyTo).toBe("b");
    s.swapJourney();
    expect(useEditor.getState().journeyFrom).toBe("b");
    expect(useEditor.getState().journeyTo).toBe("a");
    s.clearJourney();
    expect(useEditor.getState().journeyFrom).toBeNull();
    expect(useEditor.getState().journeyTo).toBeNull();
    s.closeJourney();
    expect(useEditor.getState().journeyOpen).toBe(false);
  });

  it("plans a leg from the station context menu and ignores unknown stations", () => {
    const s = useEditor.getState();
    s.planJourneyFrom("a");
    s.planJourneyTo("b");
    expect(useEditor.getState().journeyOpen).toBe(true);
    expect(useEditor.getState().journeyFrom).toBe("a");
    expect(useEditor.getState().journeyTo).toBe("b");
    s.setJourneyFrom("missing");
    s.setJourneyTo("missing");
    s.planJourneyFrom("missing");
    expect(useEditor.getState().journeyFrom).toBeNull();
    expect(useEditor.getState().journeyTo).toBeNull();
    expect(useEditor.getState().journeyOpen).toBe(true);
  });

  it("clears an endpoint when its station is deleted", () => {
    const s = useEditor.getState();
    s.setJourneyFrom("a");
    s.setJourneyTo("b");
    s.selectStation("a");
    s.deleteSelectedStation();
    expect(useEditor.getState().journeyFrom).toBeNull();
    expect(useEditor.getState().journeyTo).toBe("b");
  });

  it("resets endpoints when loading or creating a map", () => {
    const s = useEditor.getState();
    s.setJourneyFrom("a");
    s.setJourneyTo("b");
    s.openJourney();
    s.loadMap(fixture());
    expect(useEditor.getState().journeyOpen).toBe(false);
    expect(useEditor.getState().journeyFrom).toBeNull();
    expect(useEditor.getState().journeyTo).toBeNull();

    s.openJourney("a");
    s.setJourneyTo("b");
    s.newMap();
    expect(useEditor.getState().journeyOpen).toBe(false);
    expect(useEditor.getState().journeyFrom).toBeNull();
    expect(useEditor.getState().journeyTo).toBeNull();
  });

  it("focusStation selects the station and centers the viewport on it", () => {
    const s = useEditor.getState();
    useEditor.setState({ viewport: { x: 0, y: 0, k: 1 } });
    s.focusStation("b");
    expect(useEditor.getState().selectedStationId).toBe("b");
    const vp = useEditor.getState().viewport;
    expect(vp.k).toBeGreaterThan(0.35);
    expect(vp.x + 200 * vp.k).toBeCloseTo(400, 0);
    expect(vp.y).toBeCloseTo(300, 0);
    s.focusStation("missing");
    expect(useEditor.getState().selectedStationId).toBe("b");
  });
});
