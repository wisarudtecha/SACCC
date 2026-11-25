import { describe, expect, it } from "vitest";
import type { CaseSop, CaseSopUnit } from "@/cms/types/dispatch";
import { buildCloseCaseDispatches } from "./closeCaseDispatch";

const CLOSE_ACTION = "S007";

function makeUnit(unitId: string, overrides: Partial<CaseSopUnit> = {}): CaseSopUnit {
  return {
    unitId,
    username: `user_${unitId}`,
    firstName: "First",
    lastName: unitId.toUpperCase(),
    createdBy: "dispatcher",
    statusId: "S003",
    ...overrides
  };
}

/** Only `nextStage` matters to the builder; the rest of the SOP document is opaque. */
function makeSop(nextStage: { nodeId?: string; action?: string } | undefined): CaseSop {
  return {
    nextStage: nextStage
      ? { nodeId: nextStage.nodeId, data: { data: { config: { action: nextStage.action } } } }
      : undefined
  } as unknown as CaseSop;
}

/**
 * A SOP as the server actually returns it for a unit standing on a node: the
 * node it is on, and its next stage (`null` when the unit's chain has ended).
 */
function makeSopOnNode(
  currentNodeId: string,
  nextStage: { nodeId?: string; action?: string } | null
): CaseSop {
  return {
    currentStage: { nodeId: currentNodeId },
    nextStage: nextStage
      ? { nodeId: nextStage.nodeId, data: { data: { config: { action: nextStage.action } } } }
      : nextStage
  } as unknown as CaseSop;
}

function sopMap(entries: Array<[string, CaseSop | undefined]>): Map<string, CaseSop | undefined> {
  return new Map(entries);
}

function build(
  units: readonly CaseSopUnit[],
  sops: Array<[string, CaseSop | undefined]>,
  overrides: Partial<Parameters<typeof buildCloseCaseDispatches>[0]> = {}
) {
  return buildCloseCaseDispatches({
    caseId: "D261117-00001",
    resId: "R1",
    resDetail: "ปิดเคสเรียบร้อย",
    closeAction: CLOSE_ACTION,
    units,
    sopByUnitId: sopMap(sops),
    ...overrides
  });
}

describe("buildCloseCaseDispatches", () => {
  it("builds one unit-scoped payload when the single unit is at the close stage", () => {
    const { dispatches, skipped } = build(
      [makeUnit("UNIT-0986")],
      [["UNIT-0986", makeSop({ nodeId: "node-close", action: CLOSE_ACTION })]]
    );

    expect(skipped).toEqual([]);
    expect(dispatches).toEqual([
      {
        caseId: "D261117-00001",
        status: CLOSE_ACTION,
        unitId: "UNIT-0986",
        unitUser: "user_UNIT-0986",
        nodeId: "node-close",
        resId: "R1",
        resDetail: "ปิดเคสเรียบร้อย"
      }
    ]);
  });

  it("returns one payload per unit, in the order the units are listed", () => {
    const { dispatches, skipped } = build(
      [makeUnit("UNIT-A"), makeUnit("UNIT-B"), makeUnit("UNIT-C")],
      [
        ["UNIT-A", makeSop({ nodeId: "node-a", action: CLOSE_ACTION })],
        ["UNIT-B", makeSop({ nodeId: "node-b", action: CLOSE_ACTION })],
        ["UNIT-C", makeSop({ nodeId: "node-c", action: CLOSE_ACTION })]
      ]
    );

    expect(skipped).toEqual([]);
    expect(dispatches.map((dispatch) => dispatch.unitId)).toEqual(["UNIT-A", "UNIT-B", "UNIT-C"]);
    expect(dispatches.map((dispatch) => dispatch.nodeId)).toEqual(["node-a", "node-b", "node-c"]);
  });

  it("collapses a repeated unitId so the same unit never receives two close events", () => {
    const { dispatches } = build(
      [makeUnit("UNIT-A"), makeUnit("UNIT-A")],
      [["UNIT-A", makeSop({ nodeId: "node-a", action: CLOSE_ACTION })]]
    );

    expect(dispatches).toHaveLength(1);
  });

  it("skips a unit whose next stage is not the close stage, and keeps the rest", () => {
    const { dispatches, skipped } = build(
      [makeUnit("UNIT-A"), makeUnit("UNIT-B")],
      [
        ["UNIT-A", makeSop({ nodeId: "node-a", action: CLOSE_ACTION })],
        ["UNIT-B", makeSop({ nodeId: "node-b", action: "S004" })]
      ]
    );

    expect(dispatches.map((dispatch) => dispatch.unitId)).toEqual(["UNIT-A"]);
    expect(skipped).toEqual([
      { unitId: "UNIT-B", unitName: "First UNIT-B", reason: "not-at-close-stage" }
    ]);
  });

  it("skips a unit with no nodeId", () => {
    const { dispatches, skipped } = build(
      [makeUnit("UNIT-A")],
      [["UNIT-A", makeSop({ action: CLOSE_ACTION })]]
    );

    expect(dispatches).toEqual([]);
    expect(skipped).toEqual([{ unitId: "UNIT-A", unitName: "First UNIT-A", reason: "no-node" }]);
  });

  it("skips a unit whose SOP lookup failed", () => {
    const { dispatches, skipped } = build([makeUnit("UNIT-A")], [["UNIT-A", undefined]]);

    expect(dispatches).toEqual([]);
    expect(skipped).toEqual([{ unitId: "UNIT-A", unitName: "First UNIT-A", reason: "no-sop" }]);
  });

  it("skips a unit with a blank action instead of sending a case-level status", () => {
    const { skipped } = build([makeUnit("UNIT-A")], [["UNIT-A", makeSop({ nodeId: "node-a", action: "  " })]]);

    expect(skipped).toEqual([
      { unitId: "UNIT-A", unitName: "First UNIT-A", reason: "not-at-close-stage" }
    ]);
  });

  it("returns nothing for a case with no assigned units, so the caller keeps the legacy request", () => {
    const { dispatches, skipped } = build([], []);

    expect(dispatches).toEqual([]);
    expect(skipped).toEqual([]);
  });

  it("falls back to username, then unitId, for the skip report label", () => {
    const { dispatches, skipped } = build(
      [
        makeUnit("UNIT-A"),
        makeUnit("UNIT-B", { firstName: "", lastName: "", username: "officer_b" }),
        makeUnit("UNIT-C", { firstName: "", lastName: "", username: "" })
      ],
      [
        ["UNIT-A", makeSop({ nodeId: "node-a", action: CLOSE_ACTION })],
        ["UNIT-B", undefined],
        ["UNIT-C", undefined]
      ]
    );

    expect(dispatches.map((dispatch) => dispatch.unitId)).toEqual(["UNIT-A"]);
    expect(skipped).toEqual([
      { unitId: "UNIT-B", unitName: "officer_b", reason: "no-sop" },
      { unitId: "UNIT-C", unitName: "UNIT-C", reason: "no-sop" }
    ]);
  });

  it("leaves resId/resDetail undefined when the caller has none", () => {
    const { dispatches } = build(
      [makeUnit("UNIT-A")],
      [["UNIT-A", makeSop({ nodeId: "node-a", action: CLOSE_ACTION })]],
      { resId: undefined, resDetail: undefined }
    );

    expect(dispatches[0].resId).toBeUndefined();
    expect(dispatches[0].resDetail).toBeUndefined();
  });

  // ─── The exhausted-unit fallback ───────────────────────────────────────────
  // The server's unit SOP reports `nextStage: null` for a unit standing on the
  // same node as its case, while the case SOP reports the CLOSE edge from that
  // node. Without this fallback those units cannot be closed at all.

  describe("case close edge fallback", () => {
    const CASE_EDGE = { caseCurrentNodeId: "node-done", caseCloseNodeId: "node-close" };

    it("closes a unit whose own SOP is exhausted along the case's close edge", () => {
      const { dispatches, skipped, viaCaseEdge } = build(
        [makeUnit("testesb66")],
        [["testesb66", makeSopOnNode("node-done", null)]],
        CASE_EDGE
      );

      expect(skipped).toEqual([]);
      expect(viaCaseEdge).toEqual([{ unitId: "testesb66", unitName: "First TESTESB66" }]);
      expect(dispatches).toEqual([
        {
          caseId: "D261117-00001",
          status: CLOSE_ACTION,
          unitId: "testesb66",
          unitUser: "user_testesb66",
          nodeId: "node-close",
          resId: "R1",
          resDetail: "ปิดเคสเรียบร้อย"
        }
      ]);
    });

    it("keeps the event unit-scoped, so the server cannot drop the case's units", () => {
      const { dispatches } = build(
        [makeUnit("UNIT-A")],
        [["UNIT-A", makeSopOnNode("node-done", null)]],
        CASE_EDGE
      );

      expect(dispatches[0].unitId).toBe("UNIT-A");
      expect(dispatches[0].unitUser).toBe("user_UNIT-A");
      expect(dispatches[0].nodeId).toBe("node-close");
    });

    it("does NOT borrow the case edge for a unit standing on another node", () => {
      const { dispatches, skipped, viaCaseEdge } = build(
        [makeUnit("UNIT-A")],
        [["UNIT-A", makeSopOnNode("node-somewhere-else", null)]],
        CASE_EDGE
      );

      expect(dispatches).toEqual([]);
      expect(viaCaseEdge).toEqual([]);
      expect(skipped).toEqual([{ unitId: "UNIT-A", unitName: "First UNIT-A", reason: "no-node" }]);
    });

    it("does NOT borrow the case edge for a unit whose next stage is a different action", () => {
      const { dispatches, skipped, viaCaseEdge } = build(
        [makeUnit("UNIT-A")],
        [["UNIT-A", makeSopOnNode("node-done", { nodeId: "node-b", action: "S004" })]],
        CASE_EDGE
      );

      expect(dispatches).toEqual([]);
      expect(viaCaseEdge).toEqual([]);
      expect(skipped).toEqual([
        { unitId: "UNIT-A", unitName: "First UNIT-A", reason: "not-at-close-stage" }
      ]);
    });

    it("does NOT borrow the case edge when the case exposes no close node", () => {
      const { dispatches, skipped, viaCaseEdge } = build(
        [makeUnit("UNIT-A")],
        [["UNIT-A", makeSopOnNode("node-done", null)]],
        { caseCurrentNodeId: "node-done" }
      );

      expect(dispatches).toEqual([]);
      expect(viaCaseEdge).toEqual([]);
      expect(skipped).toEqual([{ unitId: "UNIT-A", unitName: "First UNIT-A", reason: "no-node" }]);
    });

    it("does NOT borrow the case edge for a unit whose SOP lookup failed", () => {
      const { dispatches, skipped, viaCaseEdge } = build([makeUnit("UNIT-A")], [["UNIT-A", undefined]], CASE_EDGE);

      expect(dispatches).toEqual([]);
      expect(viaCaseEdge).toEqual([]);
      expect(skipped).toEqual([{ unitId: "UNIT-A", unitName: "First UNIT-A", reason: "no-sop" }]);
    });

    it("does NOT borrow the case edge when the unit's own node is unknown", () => {
      const { viaCaseEdge } = build([makeUnit("UNIT-A")], [["UNIT-A", makeSop(undefined)]], CASE_EDGE);

      expect(viaCaseEdge).toEqual([]);
    });

    it("mixes an ordinary unit with an exhausted one in a single plan", () => {
      const { dispatches, skipped, viaCaseEdge } = build(
        [makeUnit("UNIT-A"), makeUnit("UNIT-B")],
        [
          ["UNIT-A", makeSopOnNode("node-earlier", { nodeId: "node-close-a", action: CLOSE_ACTION })],
          ["UNIT-B", makeSopOnNode("node-done", null)]
        ],
        CASE_EDGE
      );

      expect(skipped).toEqual([]);
      expect(viaCaseEdge).toEqual([{ unitId: "UNIT-B", unitName: "First UNIT-B" }]);
      expect(dispatches.map((dispatch) => [dispatch.unitId, dispatch.nodeId])).toEqual([
        ["UNIT-A", "node-close-a"],
        ["UNIT-B", "node-close"]
      ]);
    });

    it("reports nothing for a case with no units, even when node ids are supplied", () => {
      const { dispatches, skipped, viaCaseEdge } = build([], [], CASE_EDGE);

      expect(dispatches).toEqual([]);
      expect(skipped).toEqual([]);
      expect(viaCaseEdge).toEqual([]);
    });
  });
});
