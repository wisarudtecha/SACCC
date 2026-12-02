// src/cms/utils/storeEmailList.ts
/**
 * The Store screen's Loop Email CC fields: one string, several addresses, separated by `;`.
 *
 * The separator is not ours to choose - it is the customer's own format in the source roster
 * (`docs/loop Email Update (Mar 25).csv`), and the team asked for a textarea that accepts exactly
 * that. So the value is stored as the typed string and only *normalised* at the edges:
 *
 * - `parseEmailList` splits, trims and drops empties, and reports the entries that are not
 *   addresses. It never throws and never drops a bad entry silently - the form shows it.
 * - `normalizeEmailList` is what submission stores: the same split, then de-duplicated
 *   case-insensitively and joined back with `"; "`. A trailing `;`, a stray double space or the
 *   same address typed twice must not become three mail targets later.
 * - `splitEmailList` is the read side: a stored string as the lines a reader expects to see.
 *
 * Pure and React-free on purpose: the form and the read modal both call it, and the tests read
 * it directly.
 */

/** The customer's separator. Semicolon only - a comma is legal inside a display name. */
export const EMAIL_LIST_SEPARATOR = ";";

/**
 * One address. Deliberately strict-but-simple: a local part, an `@`, a dotted domain, and no
 * whitespace, `;` or `,` anywhere. Anything fancier (quoted local parts, IP literals) is not
 * something this screen promises to accept, and a permissive `/.+@.+/` would wave through
 * "a@b" and "x@y;z", which is what the check exists to catch.
 */
const EMAIL_PATTERN = /^[^\s@;,]+@[^\s@;,]+\.[^\s@;,]{2,}$/;

export interface ParsedEmailList {
  /** Every entry that looks like an address, in the order typed, trimmed. */
  emails: string[];
  /** Every entry that does not, trimmed, in the order typed. Empty is not an error. */
  invalid: string[];
}

/**
 * The entries of a `;`-separated list, split for the caller's use.
 *
 * An empty string yields two empty arrays: "not filled in yet" is not "an invalid address", and
 * the CC fields are optional.
 */
export const parseEmailList = (raw: string | null | undefined): ParsedEmailList => {
  const entries = (raw ?? "")
    .split(EMAIL_LIST_SEPARATOR)
    .map(entry => entry.trim())
    .filter(entry => entry !== "");

  const emails: string[] = [];
  const invalid: string[] = [];

  for (const entry of entries) {
    if (EMAIL_PATTERN.test(entry)) {
      emails.push(entry);
    }
    else {
      invalid.push(entry);
    }
  }

  return { emails, invalid };
};

/**
 * The value the form submits for a CC field.
 *
 * De-duplication is case-insensitive and keeps the FIRST spelling, because mail domains are
 * case-insensitive in practice and two entries differing only in case are the same recipient.
 */
export const normalizeEmailList = (raw: string | null | undefined): string => {
  const seen = new Set<string>();
  const kept: string[] = [];

  for (const email of parseEmailList(raw).emails) {
    const key = email.toLowerCase();

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    kept.push(email);
  }

  return kept.join(`${EMAIL_LIST_SEPARATOR} `);
};

/**
 * A stored value as the lines a reader renders. Invalid entries are kept: a reader must see what
 * the record actually holds, not a cleaned-up version of it.
 */
export const splitEmailList = (raw: string | null | undefined): string[] =>
  (raw ?? "")
    .split(EMAIL_LIST_SEPARATOR)
    .map(entry => entry.trim())
    .filter(entry => entry !== "");

/** Whether a value carries at least one entry that is not an address. */
export const hasInvalidEmail = (raw: string | null | undefined): boolean =>
  parseEmailList(raw).invalid.length > 0;

/**
 * One address, the same rule `parseEmailList` applies to each entry.
 *
 * Used by the TO field (a single mailbox) where a `;` list is not the format: an entry split out
 * of "a@x.co.th; b@x.co.th" is a valid address, so the list parser alone would accept two
 * addresses in a one-address field.
 */
export const isValidEmail = (raw: string | null | undefined): boolean =>
  EMAIL_PATTERN.test((raw ?? "").trim());
