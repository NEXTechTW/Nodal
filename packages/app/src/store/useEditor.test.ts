import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyMap } from "@nodal/core";
import { stationDisplayName, useEditor } from "./useEditor.js";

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

describe("multi-station selection and group edits", () => {
  function threeStations() {
    const map = fixture();
    map.stations["c"] = { id: "c", name: { en: "Gamma" }, position: { x: 100, y: 160 }, kind: "normal", labelAnchor: "N" };
    map.lines["l1"]!.segments = [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
    ];
    return map;
  }

  it("toggles stations in and out of the selection and keeps a primary", () => {
    const s = useEditor.getState();
    s.toggleStationSelection("a");
    expect(useEditor.getState().selectedStationIds).toEqual(["a"]);
    expect(useEditor.getState().selectedStationId).toBe("a");
    s.toggleStationSelection("b");
    expect(useEditor.getState().selectedStationIds).toEqual(["a", "b"]);
    expect(useEditor.getState().selectedStationId).toBe("b");
    s.toggleStationSelection("a");
    expect(useEditor.getState().selectedStationIds).toEqual(["b"]);
    expect(useEditor.getState().selectedStationId).toBe("b");
    s.toggleStationSelection("missing");
    expect(useEditor.getState().selectedStationIds).toEqual(["b"]);
  });

  it("validates ids in selectStations and selects every station on selectAllStations", () => {
    const s = useEditor.getState();
    s.selectStations(["b", "missing", "b", "a"]);
    expect(useEditor.getState().selectedStationIds).toEqual(["b", "a"]);
    expect(useEditor.getState().selectedStationId).toBe("a");
    s.selectAllStations();
    expect(useEditor.getState().selectedStationIds).toEqual(["a", "b"]);
    expect(useEditor.getState().selectedStationId).toBe("b");
    s.selectStation("a");
    expect(useEditor.getState().selectedStationIds).toEqual(["a"]);
    s.selectLine("l1");
    expect(useEditor.getState().selectedStationIds).toEqual([]);
  });

  it("moves a group in one undo step and ignores unknown or unchanged entries", () => {
    useEditor.getState().loadMap(threeStations());
    const s = useEditor.getState();
    s.moveStations([
      { id: "a", from: { x: 0, y: 0 }, to: { x: 10, y: 20 } },
      { id: "b", from: { x: 200, y: 0 }, to: { x: 210, y: 20 } },
      { id: "c", from: { x: 100, y: 160 }, to: { x: 100, y: 160 } },
      { id: "missing", from: { x: 0, y: 0 }, to: { x: 5, y: 5 } },
    ]);
    const moved = useEditor.getState().map;
    expect(moved.stations["a"]!.position).toEqual({ x: 10, y: 20 });
    expect(moved.stations["b"]!.position).toEqual({ x: 210, y: 20 });
    expect(moved.stations["c"]!.position).toEqual({ x: 100, y: 160 });
    expect(useEditor.getState().stack.history()).toEqual(["Move stations"]);
    useEditor.getState().undo();
    expect(useEditor.getState().map.stations["a"]!.position).toEqual({ x: 0, y: 0 });
    expect(useEditor.getState().map.stations["b"]!.position).toEqual({ x: 200, y: 0 });
  });

  it("nudges every selected station as a single undo step", () => {
    useEditor.getState().loadMap(threeStations());
    const s = useEditor.getState();
    s.selectStations(["a", "b"]);
    s.nudgeSelectedStations(5, -5);
    expect(useEditor.getState().map.stations["a"]!.position).toEqual({ x: 5, y: -5 });
    expect(useEditor.getState().map.stations["b"]!.position).toEqual({ x: 205, y: -5 });
    expect(useEditor.getState().map.stations["c"]!.position).toEqual({ x: 100, y: 160 });
    expect(useEditor.getState().stack.history()).toHaveLength(1);
    s.undo();
    expect(useEditor.getState().map.stations["a"]!.position).toEqual({ x: 0, y: 0 });
    expect(useEditor.getState().map.stations["b"]!.position).toEqual({ x: 200, y: 0 });
  });

  it("aligns and distributes the selected stations in one undo step each", () => {
    useEditor.getState().loadMap(threeStations());
    const s = useEditor.getState();
    s.selectStations(["a", "b", "c"]);
    s.alignSelectedStations("top");
    expect(useEditor.getState().map.stations["a"]!.position.y).toBe(0);
    expect(useEditor.getState().map.stations["b"]!.position.y).toBe(0);
    expect(useEditor.getState().map.stations["c"]!.position.y).toBe(0);
    expect(useEditor.getState().stack.history()).toEqual(["Align stations"]);
    s.undo();
    expect(useEditor.getState().map.stations["c"]!.position.y).toBe(160);

    // Move the middle and right stations out of place so distribution has work.
    const spread = threeStations();
    spread.stations["b"]!.position = { x: 50, y: 0 };
    spread.stations["c"]!.position = { x: 400, y: 160 };
    useEditor.getState().loadMap(spread);
    useEditor.getState().setActiveLine("l1");
    const next = useEditor.getState();
    next.selectStations(["a", "b", "c"]);
    next.distributeSelectedStations("x");
    expect(useEditor.getState().map.stations["a"]!.position.x).toBe(0);
    expect(useEditor.getState().map.stations["b"]!.position.x).toBe(200);
    expect(useEditor.getState().map.stations["c"]!.position.x).toBe(400);
    expect(useEditor.getState().stack.history()).toContain("Distribute stations");
  });

  it("duplicates a multi-selection with its internal connections in one undo step", () => {
    useEditor.getState().loadMap(threeStations());
    const s = useEditor.getState();
    s.selectStations(["a", "b"]);
    const ids = s.duplicateSelectedStations();
    expect(ids).toHaveLength(2);
    const state = useEditor.getState();
    expect(state.selectedStationIds).toEqual(ids);
    expect(state.selectedStationId).toBe(ids[1]);
    expect(state.map.stations[ids[0]!]!.position).toEqual({ x: 40, y: 40 });
    expect(state.map.stations[ids[1]!]!.position).toEqual({ x: 240, y: 40 });
    expect(state.map.lines["l1"]!.segments).toContainEqual({
      from: ids[0],
      to: ids[1],
    });
    const segmentCount = state.map.lines["l1"]!.segments.length;
    s.undo();
    expect(useEditor.getState().map.lines["l1"]!.segments).toHaveLength(segmentCount - 1);
    expect(useEditor.getState().map.stations[ids[0]!]).toBeUndefined();
  });

  it("deletes a multi-selection and undo restores stations and segment order", () => {
    useEditor.getState().loadMap(threeStations());
    const s = useEditor.getState();
    s.selectStations(["a", "b"]);
    s.deleteSelectedStation();
    const state = useEditor.getState();
    expect(Object.keys(state.map.stations)).toEqual(["c"]);
    expect(state.map.lines["l1"]!.segments).toEqual([]);
    expect(state.selectedStationIds).toEqual([]);
    expect(state.selectedStationId).toBeNull();
    state.undo();
    expect(Object.keys(useEditor.getState().map.stations).sort()).toEqual(["a", "b", "c"]);
    expect(useEditor.getState().map.lines["l1"]!.segments).toEqual([
      { from: "a", to: "b" },
      { from: "b", to: "c" },
    ]);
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

describe("label visibility toggle", () => {
  it("toggles labels without adding an undo step", () => {
    const s = useEditor.getState();
    const historyBefore = s.stack.history().length;
    expect(s.showLabels).toBe(true);
    s.toggleLabels();
    expect(useEditor.getState().showLabels).toBe(false);
    expect(useEditor.getState().toast).toBe("Labels hidden");
    expect(useEditor.getState().stack.history().length).toBe(historyBefore);
    s.toggleLabels();
    expect(useEditor.getState().showLabels).toBe(true);
  });
});

describe("map names follow the interface language", () => {
  it("resolves Traditional Chinese UI to zh-TW map names", () => {
    const map = emptyMap("Map");
    map.stations["a"] = {
      id: "a",
      name: { en: "Longtan", "zh-TW": "龍潭" },
      position: { x: 0, y: 0 },
      kind: "normal",
      labelAnchor: "N",
    };
    expect(stationDisplayName(map, "a", "zh-Hant")).toBe("龍潭");
    expect(stationDisplayName(map, "a", "en")).toBe("Longtan");
  });
});

describe("editor safety and viewport fixes", () => {
  it("deletes transfers touching a deleted station and restores them on undo", () => {
    const map = fixture();
    map.stations["c"] = { id: "c", name: { en: "Gamma" }, position: { x: 120, y: 80 }, kind: "normal", labelAnchor: "N" };
    map.transfers = {
      t1: { id: "t1", from: "a", to: "b" },
      t2: { id: "t2", from: "a", to: "c" },
    };
    useEditor.getState().loadMap(map);
    const s = useEditor.getState();
    s.selectStation("b");
    s.deleteSelectedStation();
    expect(Object.keys(useEditor.getState().map.transfers ?? {})).toEqual(["t2"]);
    s.undo();
    expect(useEditor.getState().map.transfers).toEqual(map.transfers);
  });

  it("clears dangling selected label and journey endpoints after undo", () => {
    const s = useEditor.getState();
    const labelId = s.addStandaloneLabel({ x: 10, y: 10 });
    expect(useEditor.getState().selectedLabelId).toBe(labelId);
    s.undo();
    expect(useEditor.getState().selectedLabelId).toBeNull();

    const addedStation = s.addStation({ x: 40, y: 40 });
    expect(useEditor.getState().selectedStationId).toBe(addedStation);
    s.planJourneyFrom(addedStation);
    expect(useEditor.getState().journeyFrom).toBe(addedStation);
    s.undo();
    expect(useEditor.getState().journeyFrom).toBeNull();

    const addedTarget = s.addStation({ x: 80, y: 80 });
    s.planJourneyFrom("a");
    s.planJourneyTo(addedTarget);
    expect(useEditor.getState().journeyTo).toBe(addedTarget);
    s.undo();
    expect(useEditor.getState().journeyTo).toBeNull();
  });

  it("ignores connect requests for missing stations", () => {
    const s = useEditor.getState();
    s.connectStations("l1", "a", "missing");
    s.connectStations("l1", "missing", "b");
    expect(useEditor.getState().map.lines["l1"]!.segments).toEqual([]);
    expect(useEditor.getState().stack.history()).toHaveLength(0);
  });

  it("edits only the active language key on a standalone label", () => {
    const map = fixture();
    map.style.labelLanguage = "zh-TW";
    useEditor.getState().loadMap(map);
    const s = useEditor.getState();
    const id = s.addStandaloneLabel({ x: 0, y: 0 }, "Original");
    s.updateLabelText(id, "新文字");
    expect(useEditor.getState().map.labels[id]!.text["zh-TW"]).toBe("新文字");
    expect(useEditor.getState().map.labels[id]!.text["en"]).toBe("Original");
    s.updateLabelText(id, "English", "en");
    expect(useEditor.getState().map.labels[id]!.text).toMatchObject({ en: "English", "zh-TW": "新文字" });
  });

  it("rejects invalid station marks without touching the map or history", () => {
    const s = useEditor.getState();
    const historyBefore = s.stack.history().length;
    s.saveStationSymbol({
      id: "bad",
      name: "Bad mark",
      layers: [{
        id: "layer",
        type: "rect",
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        fill: "red",
        stroke: "#000000",
        strokeWidth: 1,
        rotation: 0,
      }],
    });
    expect(useEditor.getState().error).toContain("Invalid station mark");
    expect(useEditor.getState().map.stationSymbols).toBeUndefined();
    expect(useEditor.getState().stack.history()).toHaveLength(historyBefore);

    s.saveStationSymbol({
      id: "good",
      name: "Good mark",
      layers: [{
        id: "layer",
        type: "rect",
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        fill: "#ffffff",
        stroke: "#000000",
        strokeWidth: 1,
        rotation: 0,
      }],
    });
    expect(useEditor.getState().map.stationSymbols?.["good"]?.name).toBe("Good mark");
    s.undo();
    expect(useEditor.getState().map.stationSymbols?.["good"]).toBeUndefined();
  });

  it("zooms around the canvas center and centers zoom fit", () => {
    useEditor.setState({ viewport: { x: 50, y: 20, k: 1 } });
    useEditor.getState().zoomIn();
    let vp = useEditor.getState().viewport;
    expect(vp.k).toBe(1.25);
    expect(vp.x + 350 * vp.k).toBeCloseTo(400, 6);
    expect(vp.y + 280 * vp.k).toBeCloseTo(300, 6);
    useEditor.getState().zoomOut();
    vp = useEditor.getState().viewport;
    expect(vp.k).toBe(1);
    expect(vp.x).toBeCloseTo(50, 6);
    expect(vp.y).toBeCloseTo(20, 6);

    useEditor.getState().zoomFit();
    vp = useEditor.getState().viewport;
    expect(vp.x + 100 * vp.k).toBeCloseTo(400, 6);
    expect(vp.y).toBeCloseTo(300, 6);
  });

  it("opens the start window even when a stale hide_startup key is stored", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => (key === "nodal:hide_startup" ? "true" : null),
      setItem: () => undefined,
    });
    try {
      const mod = await import("./useEditor.js");
      expect(mod.useEditor.getState().startupOpen).toBe(true);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});
