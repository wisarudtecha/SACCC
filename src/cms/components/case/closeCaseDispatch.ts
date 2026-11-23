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
import type { CaseSop, CaseSopUnit, CloseCaseDispatch } from "@/cms/types/dispatch";

export type SkippedUnitReason = "no-sop" | "no-node" | "not-at-close-stage";

export interface SkippedUnit {
  unitId: string;
  /** Human label for the report — never empty, falls back to the unitId. */
  unitName: string;
  reason: SkippedUnitReason;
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
}

export interface BuildCloseCaseDispatchesResult {
  dispatches: CloseCaseDispatch[];
  skipped: SkippedUnit[];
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
  const seen = new Set<string>();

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

  return { dispatches, skipped };
}

export default buildCloseCaseDispatches;
