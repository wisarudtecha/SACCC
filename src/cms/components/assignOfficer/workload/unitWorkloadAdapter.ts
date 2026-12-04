// Adapt the workload data embedded in the getUnit response (`Unit.workloadCount` /
// `Unit.workloadCases`) to the `UnitWorkload` shape the workload UI already
// consumes — workloadRank, OfficerWorkloadCell, OfficerAssignedCasesCell and the
// map's staffFilter. This is the replacement data path for the disconnected
// bulk endpoint (POST /units/workload via useUnitWorkloads — left in place, no
// longer called); workload now rides the same roster fetch, so there is no
// second network call.
//
// All validation is by SHAPE, never truthiness (see CODEBUDDY.md on the
// envelope rule: a resolved response can carry a truthy-but-empty payload).
// A missing or invalid field degrades to "no workload data" (undefined) and
// never throws — the roster keeps rendering whatever the units response says
// about workload, one officer at a time.
//
// `workloadCases` holds bare caseId STRINGS on the live response; the object
// form is accepted too (see normalizeCase). Both are normalised here so nothing
// downstream has to know which one the backend sent.
import type { UnitWithWorkload } from "@/cms/types/dispatch";
import type { UnitWorkload, UnitWorkloadCase } from "@/cms/types/unitWorkload";

/**
 * What the preview's fallback fetch (getCaseByIdMutation) can contribute — the
 * `Case` response restricted to the fields the preview shows. Structural: the
 * real `Case` type satisfies it without adaptation.
 */
export interface CasePreviewRemote {
  caseId?: string;
  statusId?: string;
  priority?: number;
  createdDate?: string;
}

/** The fields the Case Preview popover renders. caseId is always present. */
export interface CasePreviewFields {
  caseId: string;
  caseNumber?: string;
  statusId?: string;
  priority?: number;
  createdDate?: string;
}

/**
 * One wire entry, normalised. A bare string IS the live shape —
 * `workloadCases: ["D261117-00001"]` — while the object form keeps whatever
 * display fields it carries. Anything else is unusable and returns null.
 */
function normalizeCase(value: unknown): UnitWorkloadCase | null {
  if (typeof value === "string") {
    const caseId = value.trim();
    return caseId.length > 0 ? { caseId } : null;
  }
  if (typeof value === "object" && value !== null) {
    const candidate = value as Record<string, unknown>;
    if (typeof candidate.caseId === "string" && candidate.caseId.trim().length > 0) {
      return value as UnitWorkloadCase;
    }
  }
  return null;
}

/**
 * Invalid entries are dropped, not fatal (one bad element must not hide the
 * rest) and duplicates collapse: the units response can repeat the same caseId
 * — observed live as `workloadCount: 2` with the same id twice — which would
 * otherwise duplicate React keys in the expanded list. First occurrence wins and
 * the original order is kept.
 */
function sanitizeCases(value: unknown): UnitWorkloadCase[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const cases: UnitWorkloadCase[] = [];
  for (const entry of value) {
    const normalized = normalizeCase(entry);
    if (!normalized || seen.has(normalized.caseId)) {
      continue;
    }
    seen.add(normalized.caseId);
    cases.push(normalized);
  }
  return cases;
}

/**
 * One unit's embedded workload, or undefined when neither field is usable.
 *
 * The case LIST is authoritative for the count as soon as it carries at least
 * one entry: the number shown is then the number of DISTINCT cases, so it always
 * matches what expanding the cell reveals. `workloadCount` is only the fallback
 * — when the response omits the list (or sends it empty), a bare count is still
 * better than hiding the unit's load, and the cell then renders the number with
 * no expand affordance rather than a button that cannot open.
 *
 * Tradeoff, deliberate: if the backend ever caps `workloadCases` at N while the
 * unit holds more, the cell reports N. A capped list is not distinguishable from
 * a complete one on the wire, so the UI states only what it can actually show.
 */
export function toUnitWorkload(unit: UnitWithWorkload): UnitWorkload | undefined {
  const hasCasesArray = Array.isArray(unit.workloadCases);
  const cases = sanitizeCases(unit.workloadCases);
  const reportedCount =
    typeof unit.workloadCount === "number" && Number.isFinite(unit.workloadCount) && unit.workloadCount >= 0
      ? unit.workloadCount
      : undefined;
  const count = cases.length > 0 ? cases.length : reportedCount ?? (hasCasesArray ? 0 : undefined);
  if (count === undefined) {
    return undefined;
  }
  return { unitId: unit.unitId, activeCaseCount: count, cases };
}

/** The whole roster in one pass — the map every workload consumer reads. */
export function buildWorkloadByUnitId(
  units: readonly UnitWithWorkload[] | undefined
): Readonly<Record<string, UnitWorkload>> {
  const byUnitId: Record<string, UnitWorkload> = {};
  (units ?? []).forEach((unit) => {
    const workload = toUnitWorkload(unit);
    if (workload) {
      byUnitId[unit.unitId] = workload;
    }
  });
  return byUnitId;
}

/**
 * True when the embedded entry is bare — only a caseId, nothing else to show.
 * This is the sole condition for the preview's fallback fetch
 * (getCaseByIdMutation, `/case/caseId/{id}`); an entry carrying any display
 * field renders straight from the roster data, no extra request.
 */
export function needsCaseFetch(entry: UnitWorkloadCase): boolean {
  return (
    entry.caseNumber === undefined &&
    entry.statusId === undefined &&
    entry.priority === undefined &&
    entry.createdDate === undefined
  );
}

/**
 * The preview's fields: embedded entry first, fetched case filling the gaps.
 * `??` (not `||`) throughout — priority 0 and empty-ish strings are real values.
 */
export function resolveCasePreviewFields(
  entry: UnitWorkloadCase,
  remote?: CasePreviewRemote | null
): CasePreviewFields {
  return {
    caseId: entry.caseId,
    caseNumber: entry.caseNumber,
    statusId: entry.statusId ?? remote?.statusId,
    priority: entry.priority ?? remote?.priority,
    createdDate: entry.createdDate ?? remote?.createdDate
  };
}
