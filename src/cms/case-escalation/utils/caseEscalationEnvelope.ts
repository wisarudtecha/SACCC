// src/cms/case-escalation/utils/caseEscalationEnvelope.ts
/**
 * Is this response a CONFIRMED success?
 *
 * Why this exists, measured rather than assumed: the BFF answers an unauthenticated
 * call with **HTTP 200** and
 *
 *   { status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" }
 *
 * (probed anonymously against staging on 2026-12-14; the shape is the same for
 * `ListResult` and `ApiResponse`). `readEnvelopeStatus` classifies `"401"` as
 * `"unknown"`, not `"failure"` - deliberately, because its `"unknown"` bucket also
 * holds the `-1` that `normalizeToApiResponse` substitutes when a server omits
 * `status` entirely, and treating that as failure would break every endpoint that
 * does not return the field.
 *
 * The consequence for THIS feature is not symmetric, so it cannot be left to the
 * shared classification:
 *   - a rejected SAVE would resolve, and the screen would say "Configuration saved."
 *     over a configuration that was never written;
 *   - a rejected LIST would resolve with `data: null`, which the mapper turns into
 *     "no configuration exists yet" - inviting the admin to overwrite a
 *     configuration that is actually there.
 *
 * So the check here is: `failure` is a failure, and an HTTP-style code of 400 or
 * above is a failure even though the shared classifier calls it "unknown". Anything
 * else stays a success, which keeps a BFF that omits `status` working.
 */
import { readEnvelopeStatus } from "@/core/utils/apiResponseStatus";

/** The fields of the envelope this check reads. */
interface EnvelopeLike {
  status?: unknown;
  msg?: unknown;
  desc?: unknown;
  message?: unknown;
}

/**
 * A numeric status of 400 or above, from either a number or a numeric string.
 *
 * HTTP-style codes are the one `"unknown"` case with an unambiguous meaning, so they
 * are the one this module promotes to a failure. `NaN`/non-numeric tokens stay
 * unknown.
 */
const readHttpStyleErrorCode = (status: unknown): number | null => {
  if (typeof status === "number") {
    return Number.isFinite(status) && status >= 400 ? Math.trunc(status) : null;
  }
  if (typeof status === "string") {
    const trimmed = status.trim();
    if (trimmed === "" || !/^\d+$/.test(trimmed)) {
      return null;
    }
    const numeric = Number(trimmed);
    return numeric >= 400 ? numeric : null;
  }
  return null;
};

/**
 * True when the response must NOT be presented as a success.
 *
 * A REST transport hands callers the unwrapped payload (no `status` at all), which
 * this reads as "not a failure" - correct, because a conclusive REST failure has
 * already been turned into an RTK rejection upstream.
 */
export const hasCaseEscalationEnvelopeFailure = (response: unknown): boolean => {
  if (!response || typeof response !== "object" || Array.isArray(response)) {
    return false;
  }

  const envelope = response as EnvelopeLike;
  if (readEnvelopeStatus(envelope.status) === "failure") {
    return true;
  }
  return readHttpStyleErrorCode(envelope.status) !== null;
};

/**
 * The server's own wording for a rejected response, or `""`.
 *
 * Used as the `error` handed to `readMutationError`, so the toast carries the
 * backend's sentence ("Unauthorized") instead of a generic failure.
 */
export const readCaseEscalationFailureMessage = (response: unknown): string => {
  if (!response || typeof response !== "object") {
    return "";
  }
  const envelope = response as EnvelopeLike;
  for (const candidate of [envelope.message, envelope.desc, envelope.msg]) {
    if (typeof candidate === "string" && candidate.trim() !== "") {
      return candidate;
    }
  }
  return "";
};
