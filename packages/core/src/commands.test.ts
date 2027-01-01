import { describe, expect, it } from "vitest";
import {
  CommandStack,
  moveStationCommand,
  renameLineCommand,
  renameStationCommand,
  replaceMapCommand,
  setLineColorCommand,
  setTitleCommand,
  resetStationLabelPlacementCommand,
  setAllStationAnchorsCommand,
  setLineWidthCommand,
  setMapStyleCommand,
  setStationAnchorCommand,
  setStationLabelOffsetCommand,
  setStationRotationCommand,
  updateLabelCommand,
} from "./commands.js";
import { emptyMap } from "./types.js";

function fixture() {
  const m = emptyMap("T");
  m.stations["a"] = { id: "a", name: { en: "Alpha" }, position: { x: 0, y: 0 }, kind: "normal", labelAnchor: "N" };
  m.stations["b"] = { id: "b", name: { en: "Beta" }, position: { x: 200, y: 0 }, kind: "normal", labelAnchor: "N" };
  m.lines["l1"] = { id: "l1", name: { en: "L1" }, color: "#000000", style: "solid", width: 10, segments: [] };
  return m;
}

describe("station label commands survive later commands (no settings reset)", () => {
  it("anchor change is not lost when a segment is added afterwards", () => {
    const stack = new CommandStack(fixture());
    stack.dispatch(setStationAnchorCommand("a", "N", "SE"));
    // Simulate connecting stations after changing the anchor.
    stack.dispatch({
      name: "AddSegment",
      label: "Connect stations",
      apply: (map) => ({
        ...map,
        lines: { ...map.lines, l1: { ...map.lines["l1"]!, segments: [{ from: "a", to: "b" }] } },
      }),
      revert: (map) => ({
        ...map,
        lines: { ...map.lines, l1: { ...map.lines["l1"]!, segments: [] } },
      }),
    });
    expect(stack.current.stations["a"]!.labelAnchor).toBe("SE");
    expect(stack.current.lines["l1"]!.segments).toHaveLength(1);
  });

  it("undo/redo restores anchor and label offset", () => {
    const stack = new CommandStack(fixture());
    stack.dispatch(setStationAnchorCommand("a", "N", "E"));
    stack.dispatch(setStationLabelOffsetCommand("a", undefined, { x: 12, y: -4 }));
    expect(stack.current.stations["a"]!.labelOffset).toEqual({ x: 12, y: -4 });
    stack.undo();
    expect(stack.current.stations["a"]!.labelOffset).toBeUndefined();
    expect(stack.current.stations["a"]!.labelAnchor).toBe("E");
    stack.undo();
    expect(stack.current.stations["a"]!.labelAnchor).toBe("N");
    stack.redo();
    expect(stack.current.stations["a"]!.labelAnchor).toBe("E");
  });

  it("rotation revert removes the field when it was unset before", () => {
    const stack = new CommandStack(fixture());
    stack.dispatch(setStationRotationCommand("a", undefined, 45));
    expect(stack.current.stations["a"]!.rotation).toBe(45);
    stack.undo();
    expect(stack.current.stations["a"]!.rotation).toBeUndefined();
  });

  it("reset label placement restores anchor N and clears offset in one step", () => {
    const m = fixture();
    m.stations["a"]!.labelAnchor = "SW";
    m.stations["a"]!.labelOffset = { x: 30, y: 10 };
    const stack = new CommandStack(m);
    stack.dispatch(resetStationLabelPlacementCommand("a", { anchor: "SW", offset: { x: 30, y: 10 } }));
    expect(stack.current.stations["a"]!.labelAnchor).toBe("N");
    expect(stack.current.stations["a"]!.labelOffset).toBeUndefined();
    stack.undo();
    expect(stack.current.stations["a"]!.labelAnchor).toBe("SW");
    expect(stack.current.stations["a"]!.labelOffset).toEqual({ x: 30, y: 10 });
  });

  it("apply anchor to all stations is a single undo step", () => {
    const m = fixture();
    m.stations["b"]!.labelAnchor = "E";
    const stack = new CommandStack(m);
    stack.dispatch(setAllStationAnchorsCommand({ a: "N", b: "E" }, "S"));
    expect(stack.current.stations["a"]!.labelAnchor).toBe("S");
    expect(stack.current.stations["b"]!.labelAnchor).toBe("S");
    stack.undo();
    expect(stack.current.stations["a"]!.labelAnchor).toBe("N");
    expect(stack.current.stations["b"]!.labelAnchor).toBe("E");
  });
});

describe("map style / line width commands", () => {
  it("style patch round-trips through undo/redo", () => {
    const stack = new CommandStack(fixture());
    stack.dispatch(setMapStyleCommand("Change font size", { fontSize: 14 }, { fontSize: 20 }));
    expect(stack.current.style.fontSize).toBe(20);
    stack.undo();
    expect(stack.current.style.fontSize).toBe(14);
    stack.redo();
    expect(stack.current.style.fontSize).toBe(20);
  });

  it("coalesced slider drags merge into one undo step", () => {
    const stack = new CommandStack(fixture());
    for (const w of [12, 14, 18]) {
      const cur = stack.current.lines["l1"]!.width ?? 10;
      stack.dispatch(setLineWidthCommand("l1", cur, w));
    }
    expect(stack.current.lines["l1"]!.width).toBe(18);
    stack.undo();
    expect(stack.current.lines["l1"]!.width).toBe(10);
    expect(stack.canUndo).toBe(false);
  });

  it("two separate station drags are two undo steps", () => {
    const stack = new CommandStack(fixture());
    stack.dispatch(moveStationCommand("a", { x: 0, y: 0 }, { x: 10, y: 0 }));
    stack.dispatch(moveStationCommand("a", { x: 10, y: 0 }, { x: 20, y: 0 }));
    expect(stack.current.stations["a"]!.position.x).toBe(20);
    stack.undo();
    expect(stack.current.stations["a"]!.position.x).toBe(10);
    stack.undo();
    expect(stack.current.stations["a"]!.position.x).toBe(0);
  });

  it("map title typing coalesces into one undo step", () => {
    const stack = new CommandStack(fixture());
    for (const title of ["H", "He", "Hel"]) {
      const cur = stack.current.meta.title;
      stack.dispatch(setTitleCommand(cur, title));
    }
    expect(stack.current.meta.title).toBe("Hel");
    stack.undo();
    expect(stack.current.meta.title).toBe("T");
    expect(stack.canUndo).toBe(false);
  });

  it("renames in different languages do not coalesce", () => {
    const stack = new CommandStack(fixture());
    stack.dispatch(renameStationCommand("a", { en: "Alpha" }, { en: "Alpha2" }, "en"));
    stack.dispatch(
      renameStationCommand("a", { en: "Alpha2" }, { en: "Alpha2", "zh-TW": "甲" }, "zh-TW"),
    );
    expect(stack.current.stations["a"]!.name["zh-TW"]).toBe("甲");
    stack.undo();
    expect(stack.current.stations["a"]!.name).toEqual({ en: "Alpha2" });
    stack.undo();
    expect(stack.current.stations["a"]!.name).toEqual({ en: "Alpha" });
  });

  it("line color drags coalesce into one undo step", () => {
    const stack = new CommandStack(fixture());
    for (const c of ["#111111", "#222222", "#333333"]) {
      stack.dispatch(setLineColorCommand("l1", stack.current.lines["l1"]!.color, c));
    }
    expect(stack.current.lines["l1"]!.color).toBe("#333333");
    stack.undo();
    expect(stack.current.lines["l1"]!.color).toBe("#000000");
    expect(stack.canUndo).toBe(false);
  });

  it("replaceMapCommand restores the exact before snapshot", () => {
    const stack = new CommandStack(fixture());
    const before = structuredClone(stack.current);
    const after = structuredClone(before);
    after.stations["a"]!.labelAnchor = "SE";
    stack.dispatch(replaceMapCommand("Arrange labels", before, after));
    expect(stack.current.stations["a"]!.labelAnchor).toBe("SE");
    stack.undo();
    expect(stack.current.stations["a"]!.labelAnchor).toBe("N");
  });

  it("line renames in different languages stay separate undo steps while typing coalesces", () => {
    const stack = new CommandStack(fixture());
    stack.dispatch(renameLineCommand("l1", { en: "L1" }, { en: "L" }, "en"));
    stack.dispatch(renameLineCommand("l1", { en: "L" }, { en: "Line" }, "en"));
    expect(stack.history()).toHaveLength(1);
    expect(stack.current.lines["l1"]!.name).toEqual({ en: "Line" });
    stack.dispatch(renameLineCommand("l1", { en: "Line" }, { en: "Line", "zh-TW": "一號線" }, "zh-TW"));
    expect(stack.history()).toHaveLength(2);
    expect(stack.current.lines["l1"]!.name["zh-TW"]).toBe("一號線");
    stack.undo();
    expect(stack.current.lines["l1"]!.name).toEqual({ en: "Line" });
    stack.undo();
    expect(stack.current.lines["l1"]!.name).toEqual({ en: "L1" });
    expect(stack.canUndo).toBe(false);
    stack.redo();
    expect(stack.current.lines["l1"]!.name).toEqual({ en: "Line" });
  });

  it("label edits in different languages stay separate undo steps while typing coalesces", () => {
    const m = fixture();
    m.labels["lb"] = {
      id: "lb",
      targetId: "lb",
      targetKind: "line",
      text: { en: "Depot" },
      position: { x: 20, y: 30 },
      anchor: "N",
    };
    const stack = new CommandStack(m);
    const before = stack.current.labels["lb"]!;
    const afterEn = { ...before, text: { en: "Depot 2" } };
    stack.dispatch(updateLabelCommand("lb", before, afterEn, "Edit text", "en"));
    const afterEn2 = { ...afterEn, text: { en: "Depot 22" } };
    stack.dispatch(updateLabelCommand("lb", afterEn, afterEn2, "Edit text", "en"));
    expect(stack.history()).toHaveLength(1);
    expect(stack.current.labels["lb"]!.text).toEqual({ en: "Depot 22" });
    const afterZh = { ...afterEn2, text: { en: "Depot 22", "zh-TW": "車廠" } };
    stack.dispatch(updateLabelCommand("lb", afterEn2, afterZh, "Edit text", "zh-TW"));
    expect(stack.history()).toHaveLength(2);
    expect(stack.current.labels["lb"]!.text["zh-TW"]).toBe("車廠");
    stack.undo();
    expect(stack.current.labels["lb"]!.text).toEqual({ en: "Depot 22" });
    stack.undo();
    expect(stack.current.labels["lb"]!.text).toEqual({ en: "Depot" });
  });
});
