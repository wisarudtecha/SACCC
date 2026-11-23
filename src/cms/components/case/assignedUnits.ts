// "Which officers are on this case" - one reader for `CaseSop.unitLists`.
//
// `CaseSop` declares `unitLists: CaseSopUnit[]`, but that is a claim about the
// server, not a guarantee: the BFF omits the field on a case with no units, and
// the mapper can leave it null. Every caller used a truthiness check on it
// (`if (sopData.data.unitLists)`), which cannot tell "not loaded yet" from
// "nobody is assigned" - so the copy of the list that fed the Assigned Officers
// chips was never cleared when the last officer was cancelled, and their name
// stayed on the case detail screen until a page reload rebuilt it from scratch.
//
// Normalise once, here, and read the live list through `readAssignedUnits`.
// `joinAssignedUnits` is the same rule for the render side: the chips are the
// live assigned list, joined with whatever per-unit SOP has arrived for it - a
// unit that has left the list can never be drawn again, even if its per-unit
// SOP is still sitting in the map.
import type { CaseSop, CaseSopUnit, UnitWithSop } from "@/cms/types/dispatch";

/** Structural guard: a row is only usable when it names a unit. */
const isCaseSopUnit = (value: unknown): value is CaseSopUnit => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return typeof candidate.unitId === "string" && candidate.unitId.trim() !== "";
};

/**
 * The units on a case, always an array.
 *
 * `undefined`, `null`, a non-array and an empty array all mean "nobody is
 * assigned" - which is a legitimate, final answer and must be treated as one.
 * Rows without a `unitId` are dropped: every consumer keys by it.
 */
export const readAssignedUnits = (unitLists: unknown): CaseSopUnit[] =>
  Array.isArray(unitLists) ? unitLists.filter(isCaseSopUnit) : [];

/** Stable signature of the assigned list, for "is this async work still current?" checks. */
export const assignedUnitsSignature = (units: readonly CaseSopUnit[]): string =>
  units.map((unit) => unit.unitId).join("|");

/**
 * The chips' rows: the LIVE assigned list, in order, each paired with its own
 * SOP when that has arrived. A unit with no SOP yet is left out of this render
 * rather than shown without a stage - `OfficerItem` reads `Sop.currentStage`
 * and the action button needs `Sop.nextStage`.
 */
export const joinAssignedUnits = (
  units: readonly CaseSopUnit[],
  sopByUnitId: Readonly<Record<string, CaseSop>>
): UnitWithSop[] =>
  units.flatMap((unit) => {
    const Sop = sopByUnitId[unit.unitId];
    return Sop ? [{ unit, Sop }] : [];
  });
