// Builds the per-unit dispatch payloads that CLOSE a case.
//
// Why one event per unit: `POST /dispatch/event` with `status: "S007"` and no
// `unitId` is read by the server as "close the case and drop its assignments" —
// `unitLists` comes back empty, so every unitId readout (Overview "vehicle",
// the Assigned Officer row, the map) goes blank. The close transition is
// unit-scoped: one event per assigned unit, each carrying THAT unit's own
// `nodeId` + action pair, exactly like the per-unit "advance" button.
//
// The whole decision — which units may be closed, which are skipped and why — is
// a pure function so it is testable without React, a network call or a DOM.
//
// A unit that is not at the close stage is SKIPPED AND REPORTED, never advanced
// with a case-level status: sending S007 with a nodeId that belongs to another
// action is the mismatch this builder exists to prevent.
//
// THE EXHAUSTED-UNIT FALLBACK (2026-11-25). The server's per-unit SOP stops at
// the DONE node: for every unit standing on the same node as its case, `SOPCase`
// reports the CLOSE edge (`S007` + node id) while `SOPUnit` reports
// `nextStage: null`. With the strict rule above, such a unit is skipped, so a
// case with ANY assigned unit could never be closed - the builder produced zero
// events and the UI reported "ปิดงานไม่สำเร็จ" without sending anything.
//
// A unit whose chain is genuinely exhausted, and which is standing on the very
// node the case is standing on, is therefore advanced along the CASE's close
// edge - keeping `unitId`/`unitUser` on the event. Falling back to a unit-less
// case-level S007 instead would reintroduce the exact defect this module was
// written for: the server reads that as "close the case and drop its units".
// Every unit that took this route is listed in `viaCaseEdge` so the UI can say
// so; a unit on a DIFFERENT node, or one with a next stage pointing at another
// action, is still skipped and reported - those are real mismatches, not gaps.
import type { CaseSop, CaseSopUnit, CloseCaseDispatch, CurrentStage } from "@/cms/types/dispatch";

export type SkippedUnitReason = "no-sop" | "no-node" | "not-at-close-stage";

export interface SkippedUnit {
  unitId: string;
  /** Human label for the report — never empty, falls back to the unitId. */
  unitName: string;
  reason: SkippedUnitReason;
}

/** A unit that was closed along the case's close edge (see the header note). */
export interface CaseEdgeClosedUnit {
  unitId: string;
  unitName: string;
}

export interface BuildCloseCaseDispatchesInput {
  caseId: string;
  resId?: string;
  resDetail?: string;
  /** The case-level action being run — `closeStatus` ("S007"). */
  closeAction: string;
  /** Every unit currently assigned to the case (`sopData.data.unitLists`). */
  units: readonly CaseSopUnit[];
  /** Per-unit SOP, keyed by unitId. A missing entry means the lookup failed. */
  sopByUnitId: ReadonlyMap<string, CaseSop | undefined>;
  /**
   * The node the CASE currently stands on (`sopData.data.currentStage.nodeId`).
   * A unit's own `currentStage.nodeId` must match it before the case-edge
   * fallback may be used — the fallback assumes both are on the same node.
   */
  caseCurrentNodeId?: string;
  /** The node the CASE moves to next — the close node (`sopData.data.nextStage.nodeId`). */
  caseCloseNodeId?: string;
}

export interface BuildCloseCaseDispatchesResult {
  dispatches: CloseCaseDispatch[];
  skipped: SkippedUnit[];
  /**
   * Units that were closed along the case's close edge because their own SOP had
   * no next stage. Empty in every ordinary close. Never silently drop this: the
   * caller reports it, because the unit did not reach the close node by itself.
   */
  viaCaseEdge: CaseEdgeClosedUnit[];
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

/**
 * `CaseSop.nextStage` is typed `any` (the SOP document is backend-shaped), so the
 * two fields the dispatch needs are read defensively instead of trusted.
 */
function readNextStage(sop: CaseSop | undefined): { nodeId?: string; action?: string } {
  const nextStage = sop?.nextStage as
    | {
        nodeId?: unknown;
        data?: { data?: { config?: { action?: unknown } } };
      }
    | undefined;

  return {
    nodeId: nonEmptyString(nextStage?.nodeId),
    action: nonEmptyString(nextStage?.data?.data?.config?.action)
  };
}

function displayName(unit: CaseSopUnit): string {
  const fullName = `${unit.firstName ?? ""} ${unit.lastName ?? ""}`.trim();
  return fullName || nonEmptyString(unit.username) || unit.unitId;
}

/**
 * The close node id to borrow from the CASE, or `undefined` when this unit may
 * not borrow it.
 *
 * All three conditions are required, because each one rules out a different way
 * of being wrong:
 * - the case must expose a close node (otherwise there is nothing to borrow);
 * - the unit must stand on the SAME node as the case (otherwise it is somewhere
 *   else entirely and advancing it would leapfrog its own workflow);
 * - the unit's own SOP must be genuinely exhausted (`nextStage` absent/null),
 *   never merely missing a node id on a stage it does have.
 *
 * A unit whose SOP lookup failed passes `sop === undefined` and therefore fails
 * the node comparison: an unknown stage is not an exhausted one.
 */
function caseCloseEdgeFor(
  sop: CaseSop | undefined,
  caseCurrentNodeId: string | undefined,
  caseCloseNodeId: string | undefined
): string | undefined {
  if (!caseCurrentNodeId || !caseCloseNodeId) {
    return undefined;
  }

  const unitCurrentNodeId = nonEmptyString((sop?.currentStage as CurrentStage | undefined)?.nodeId);
  if (unitCurrentNodeId !== caseCurrentNodeId) {
    return undefined;
  }

  const unitHasNextStage = sop?.nextStage !== null && sop?.nextStage !== undefined;
  return unitHasNextStage ? undefined : caseCloseNodeId;
}

/**
 * One close event per unit that is genuinely at the close stage.
 *
 * Duplicate unitIds collapse (the units response can repeat a unit, and the same
 * unit must never receive two close events); order is otherwise preserved so the
 * backend applies the stages in the order the dispatcher sees them.
 *
 * An empty `units` array yields no dispatches — the caller keeps the legacy
 * single case-level request for a case that has no units assigned.
 */
export function buildCloseCaseDispatches(
  input: BuildCloseCaseDispatchesInput
): BuildCloseCaseDispatchesResult {
  const dispatches: CloseCaseDispatch[] = [];
  const skipped: SkippedUnit[] = [];
  const viaCaseEdge: CaseEdgeClosedUnit[] = [];
  const seen = new Set<string>();
  const caseCurrentNodeId = nonEmptyString(input.caseCurrentNodeId);
  const caseCloseNodeId = nonEmptyString(input.caseCloseNodeId);

  for (const unit of input.units) {
    if (!unit?.unitId || seen.has(unit.unitId)) {
      continue;
    }
    seen.add(unit.unitId);

    const unitName = displayName(unit);
    const sop = input.sopByUnitId.get(unit.unitId);
    if (!sop) {
      skipped.push({ unitId: unit.unitId, unitName, reason: "no-sop" });
      continue;
    }

    const { nodeId, action } = readNextStage(sop);
    if (!nodeId) {
      // The unit's own chain has ended where the case's has not. Borrow the
      // case's close edge FOR THIS UNIT, keeping it unit-scoped.
      const caseCloseEdge = caseCloseEdgeFor(sop, caseCurrentNodeId, caseCloseNodeId);
      if (caseCloseEdge) {
        viaCaseEdge.push({ unitId: unit.unitId, unitName });
        dispatches.push({
          caseId: input.caseId,
          status: input.closeAction,
          unitId: unit.unitId,
          unitUser: unit.username,
          nodeId: caseCloseEdge,
          resId: input.resId,
          resDetail: input.resDetail
        });
        continue;
      }
      skipped.push({ unitId: unit.unitId, unitName, reason: "no-node" });
      continue;
    }
    if (action !== input.closeAction) {
      skipped.push({ unitId: unit.unitId, unitName, reason: "not-at-close-stage" });
      continue;
    }

    dispatches.push({
      caseId: input.caseId,
      status: action,
      unitId: unit.unitId,
      unitUser: unit.username,
      nodeId,
      resId: input.resId,
      resDetail: input.resDetail
    });
  }

  return { dispatches, skipped, viaCaseEdge };
}

export default buildCloseCaseDispatches;
