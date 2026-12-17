// src/cms/utils/escalationEmailSettings.ts
/**
 * The wire <-> form adapter for the external-email escalation settings.
 *
 * The whole section lives in ONE config property: `propKey = "org.escalation.email.external"`,
 * `propVal = { assign: { mode }, maxLimit }`. Read through `GetConfigPropertyByKey`, created with
 * `CreateConfigProperty` on the first write and updated with `SetConfigPropertyByKey` afterwards
 * (see `useEscalationEmailSettings`).
 *
 * Two rules carry the weight here, and both are the ones `orgConfigProperties.ts` already
 * documents for the page-level document:
 *
 * 1. DECODE NEVER TRUSTS THE STORED SHAPE. `propVal` is a JSON scalar, so a legacy row can arrive
 *    as text, a half-populated object, or something this client cannot represent. Every field is
 *    coerced onto the defaults, so a corrupted value can never put a string into a numeric
 *    control (a controlled input bound to the wrong type is how a settings form silently stops
 *    responding).
 * 2. ENCODE MERGES ONTO THE STORED DOCUMENT, IT DOES NOT REBUILD IT. A rebuild from the typed
 *    model drops every key this client does not know about - including whatever the backend adds
 *    later. The stored document is the contract, not our TypeScript shape.
 *
 * Pure module on purpose (no React, no SDK): the hook, the mock stub and the tests all read from
 * here.
 */
import type { EscalationEmailSettings } from "@/cms/types/escalationEmail";
import { decodePropVal, isPlainObject } from "@/cms/utils/orgConfigProperties";
import type { AutoManualMode } from "@/core/types/organization";

/** The one config-properties key this section owns. */
export const ESCALATION_EMAIL_PROP_KEY = "org.escalation.email.external";

export const ESCALATION_MAX_LIMIT_MIN = 1;

/**
 * Ceiling for "maximum escalation levels".
 *
 * Kept equal to `MAX_CASE_ESCALATION_LEVELS` (`@/cms/types/caseEscalation`), which is the number
 * the Case Escalation feature caps a configuration at - a tenant must not be able to ask for more
 * levels here than the escalation editor can hold. The adapter hard-codes the number instead of
 * importing it (this module is a pure leaf), and `escalationEmailSettings.test.ts` imports both
 * and asserts they are equal: moving either one fails a test rather than silently changing the
 * ceiling.
 */
export const ESCALATION_MAX_LIMIT_MAX = 10;

/** The value a never-configured tenant starts from - the document the requirement names. */
const DEFAULT_MAX_LIMIT = 3;

export function buildDefaultEscalationEmailSettings(): EscalationEmailSettings {
  return { assign: { mode: "auto" }, maxLimit: DEFAULT_MAX_LIMIT };
}

const readMode = (value: unknown): AutoManualMode =>
  value === "manual" ? "manual" : "auto";

/**
 * Tolerant numeric read for `maxLimit`.
 *
 * Accepts a number or a numeric string (the BFF stores `propVal` as JSON text, and a value typed
 * by hand can be either), rejects anything that is not finite by falling back to the default,
 * rounds to the nearest whole number, then clamps into `[MIN, MAX]`. Never returns `NaN` - a NaN
 * in a controlled numeric input renders as an empty box and re-parses as 0.
 */
export function readMaxLimit(value: unknown): number {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;

  if (!Number.isFinite(numeric)) {
    return DEFAULT_MAX_LIMIT;
  }

  return Math.min(ESCALATION_MAX_LIMIT_MAX, Math.max(ESCALATION_MAX_LIMIT_MIN, Math.round(numeric)));
}

/**
 * Decode a `propVal` (object or JSON text) into a fully-populated record. Never throws; anything
 * it cannot represent yields the defaults for that field.
 */
export function decodeEscalationEmailSettings(raw: unknown): EscalationEmailSettings {
  const source = decodePropVal(raw);
  const assign = isPlainObject(source.assign) ? source.assign : {};

  return {
    assign: { mode: readMode(assign.mode) },
    maxLimit: readMaxLimit(source.maxLimit),
  };
}

/**
 * Keys the client adds for its own bookkeeping and which must never be written into `propVal`
 * (the backend keeps them as columns on the row).
 */
const DOC_META_KEYS: readonly string[] = ["orgId", "updatedAt", "updatedBy", "createdBy"];

/**
 * Produce the `propVal` to send for a save.
 *
 * `rawDoc` is the document as it was READ, so keys this client does not model survive: a rebuild
 * would silently delete a field the backend added (or one a future version of this screen will
 * write). `assign` is merged one level deep for the same reason; `maxLimit` is a scalar and
 * replaces outright.
 */
export function encodeEscalationEmailSettings(
  rawDoc: unknown,
  settings: EscalationEmailSettings
): Record<string, unknown> {
  const base = decodePropVal(rawDoc);
  const encoded: Record<string, unknown> = {
    ...base,
    assign: {
      ...(isPlainObject(base.assign) ? base.assign : {}),
      mode: readMode(settings.assign.mode),
    },
    maxLimit: readMaxLimit(settings.maxLimit),
  };

  for (const key of DOC_META_KEYS) {
    delete encoded[key];
  }

  return encoded;
}

/**
 * Field-level validation, keyed like every other settings section's error map.
 *
 * Only the genuinely-invalid values are refused: the clamp above is for values the STORE can hold,
 * while this is for what the admin TYPED. Silently clamping 11 to 10 on save would store something
 * the admin did not ask for and give them no way to notice.
 */
export function validateEscalationEmailSettings(
  settings: EscalationEmailSettings
): Record<string, string> {
  const { maxLimit } = settings;
  const isWholeNumber = Number.isInteger(maxLimit);

  if (!isWholeNumber || maxLimit < ESCALATION_MAX_LIMIT_MIN || maxLimit > ESCALATION_MAX_LIMIT_MAX) {
    return { maxLimit: "settings.escalation.email_external.field.max_limit.error" };
  }

  return {};
}
