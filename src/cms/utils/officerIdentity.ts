// How one officer is NAMED on screen.
//
// The same person used to appear under three different labels: the case detail
// read `firstName lastName` from the SOP record, the assignment table read the
// unit's `unitName` ("First Responder-0986") because the roster response carries
// no person name at all, and the detail popups read `unitId` ("UNIT-0986"). One
// dispatcher, three identities — so the label is resolved HERE, once, and every
// surface renders this function's output.
//
// Format (agreed 2026-11-23): "สมชาย ใจดี (UNIT-0986)" — the person first, the
// unit id in parentheses, in a single cell.
//
// Pure and React-free on purpose: the table, the case detail and the tests all
// read from here, so the surfaces cannot drift apart again.
export interface OfficerIdentitySource {
  /** The person's display name, when a user lookup resolved one. */
  personName?: string;
  /** The unit's own display name — the only identity the roster response carries. */
  unitName?: string;
  username?: string;
  unitId?: string;
}

export interface OfficerIdentity {
  /** "สมชาย ใจดี (UNIT-0986)", "First Responder-0986 (UNIT-0986)", or "UNIT-0986". */
  label: string;
  /** The identity part alone — feed this to avatar initials, never `label`. */
  primary: string;
  /** The unit id alone, or undefined when there is none to show. */
  secondary?: string;
}

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function resolveOfficerLabel(source: OfficerIdentitySource): OfficerIdentity {
  const unitId = clean(source.unitId);

  // A resolved person name beats the unit's label; the unit's label beats the raw
  // username, which is only ever a last resort (an account id is not a name).
  const primary =
    clean(source.personName)
    ?? clean(source.unitName)
    ?? clean(source.username)
    ?? unitId
    ?? "-";

  // No "(…)" when the id IS the label: "UNIT-0986 (UNIT-0986)" reads like a bug.
  const secondary = unitId && unitId !== primary ? unitId : undefined;

  return {
    label: secondary ? `${primary} (${secondary})` : primary,
    primary,
    secondary
  };
}

export default resolveOfficerLabel;
