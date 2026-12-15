// src/cms/case-escalation/utils/caseEscalationScope.ts
/**
 * The Case Type / Sub-Type pair: its display names, and the rules for keeping the two
 * in step while the admin picks them.
 *
 * THE RULES (they are the same on the list filters and inside the Create/Edit dialog,
 * which is why they live here and not in a component):
 *
 *   1. The two are picked INDEPENDENTLY. Choosing a Sub-Type first is allowed, and it
 *      then fills the Type in from that Sub-Type's own parent.
 *   2. The Sub-Type choices are the ones belonging to the chosen Type.
 *   3. If a Type is already set and the current Sub-Type does NOT belong to it, the
 *      Sub-Type is CLEARED - a pair like "Incident / (a hyperlink sub-type of another
 *      type)" would save a configuration against a combination that does not exist.
 *   4. Clearing the Type clears the Sub-Type, for the same reason in reverse.
 *
 * Pure and React-free so the rules can be tested directly, and so the list and the
 * dialog cannot drift into two different interpretations.
 */
import type { CaseTypeSubType } from "@/cms/types/case";

export interface CaseEscalationScopeSelection {
  typeId: string;
  sTypeId: string;
}

/** A name pair, already resolved per language at read time. */
interface NamePair {
  en: string;
  th: string;
}

export interface CaseEscalationScopeIndex {
  /** `typeId` -> its names. */
  types: Map<string, NamePair>;
  /** `sTypeId` -> its names AND the `typeId` it belongs to. */
  subTypes: Map<string, NamePair & { typeId: string }>;
}

const EMPTY_INDEX: CaseEscalationScopeIndex = {
  types: new Map(),
  subTypes: new Map()
};

/**
 * Build the lookup from the flattened `GetListCaseTypeWithSubTypes` rows.
 *
 * One request feeds every name on this screen - the two list columns, the dialog's
 * pickers and the View dialog - so no surface needs its own lookup call.
 */
export const buildCaseEscalationScopeIndex = (
  rows: readonly CaseTypeSubType[]
): CaseEscalationScopeIndex => {
  const types = new Map<string, NamePair>();
  const subTypes = new Map<string, NamePair & { typeId: string }>();

  for (const row of rows) {
    if (!row?.typeId) {
      continue;
    }
    if (!types.has(row.typeId)) {
      types.set(row.typeId, { en: row.en ?? "", th: row.th ?? "" });
    }
    if (row.sTypeId && !subTypes.has(row.sTypeId)) {
      subTypes.set(row.sTypeId, {
        typeId: row.typeId,
        en: row.subTypeEn ?? "",
        th: row.subTypeTh ?? ""
      });
    }
  }

  return { types, subTypes };
};

export const EMPTY_CASE_ESCALATION_SCOPE_INDEX = EMPTY_INDEX;

const pickName = (names: NamePair | undefined, isThai: boolean, fallback: string): string => {
  if (!names) {
    return fallback;
  }
  const preferred = isThai ? names.th : names.en;
  return preferred || names.en || names.th || fallback;
};

/**
 * The Type's name in the active language, falling back to the id.
 *
 * The fallback matters: an org can hold a configuration for a Type that the type list
 * no longer returns (deactivated). Showing the id is worse than showing the name, and
 * far better than showing an empty cell that looks like a bug.
 */
export const readCaseEscalationTypeName = (
  index: CaseEscalationScopeIndex,
  typeId: string,
  isThai: boolean
): string => pickName(index.types.get(typeId), isThai, typeId);

/** The Sub-Type's name in the active language, falling back to the id. */
export const readCaseEscalationSubTypeName = (
  index: CaseEscalationScopeIndex,
  sTypeId: string,
  isThai: boolean
): string => pickName(index.subTypes.get(sTypeId), isThai, sTypeId);

/**
 * The Sub-Type ids that belong to `typeId`, in index order.
 *
 * `""` (no Type chosen) returns every Sub-Type: they are picked independently, so the
 * list must be usable before a Type is.
 */
export const readCaseEscalationSubTypeIds = (
  index: CaseEscalationScopeIndex,
  typeId: string
): string[] => {
  const ids = [...index.subTypes.entries()]
    .filter(([, value]) => !typeId || value.typeId === typeId)
    .map(([sTypeId]) => sTypeId);
  return ids;
};

/**
 * Apply one picker change to the pair, keeping rule 1-4 above.
 *
 * Exactly one of `typeId` / `sTypeId` is expected in `change`; passing both applies the
 * Type first, so a caller cannot smuggle in an inconsistent pair.
 */
export const applyCaseEscalationScopeChange = (
  current: CaseEscalationScopeSelection,
  change: { typeId?: string; sTypeId?: string },
  index: CaseEscalationScopeIndex
): CaseEscalationScopeSelection => {
  let nextTypeId = current.typeId;
  let nextSubTypeId = current.sTypeId;

  if (change.typeId !== undefined) {
    nextTypeId = change.typeId;

    if (!nextTypeId) {
      // Rule 4: no parent, so no child.
      nextSubTypeId = "";
    } else if (nextSubTypeId) {
      const parent = index.subTypes.get(nextSubTypeId)?.typeId;
      if (parent !== undefined && parent !== nextTypeId) {
        // Rule 3: the pair would not exist.
        nextSubTypeId = "";
      }
    }
  }

  if (change.sTypeId !== undefined) {
    nextSubTypeId = change.sTypeId;

    if (nextSubTypeId) {
      // Rule 1: choosing the child fills in its parent, so a child can be picked first.
      const parent = index.subTypes.get(nextSubTypeId)?.typeId;
      if (parent) {
        nextTypeId = parent;
      }
    }
  }

  return { typeId: nextTypeId, sTypeId: nextSubTypeId };
};

/** One pickable option, in the shape the searchable select expects. */
export interface CaseEscalationScopeOption {
  value: string;
  label: string;
}

/** Every Case Type, in the order the type list returned them. */
export const readCaseEscalationTypeOptions = (
  index: CaseEscalationScopeIndex,
  isThai: boolean
): CaseEscalationScopeOption[] =>
  [...index.types.entries()].map(([typeId, names]) => ({
    value: typeId,
    label: pickName(names, isThai, typeId)
  }));

/**
 * Every Sub-Type, narrowed to `typeId` when one is chosen.
 *
 * `""` returns all of them: the two halves are picked independently, so the Sub-Type list
 * must be usable before a Type is (see the rules at the top of this file).
 */
export const readCaseEscalationSubTypeOptions = (
  index: CaseEscalationScopeIndex,
  isThai: boolean,
  typeId: string
): CaseEscalationScopeOption[] =>
  readCaseEscalationSubTypeIds(index, typeId).map(sTypeId => ({
    value: sTypeId,
    label: readCaseEscalationSubTypeName(index, sTypeId, isThai)
  }));

/** True when both halves are present, i.e. Save may identify a group. */
export const isCaseEscalationScopeComplete = (
  selection: CaseEscalationScopeSelection
): boolean => selection.typeId !== "" && selection.sTypeId !== "";

/**
 * True when the row belongs to the selection.
 *
 * An empty side of the selection is a WILDCARD, which is what makes the list filters
 * optional: no Type chosen means "every Type".
 */
export const matchesCaseEscalationScope = (
  row: { typeId: string; sTypeId: string },
  selection: CaseEscalationScopeSelection
): boolean =>
  (!selection.typeId || row.typeId === selection.typeId) &&
  (!selection.sTypeId || row.sTypeId === selection.sTypeId);
