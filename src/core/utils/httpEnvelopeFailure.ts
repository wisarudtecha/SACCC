// src/core/utils/httpEnvelopeFailure.ts
/**
 * Is this response a CONFIRMED success?
 *
 * The shared classifier (`readEnvelopeStatus`) answers "is this envelope a conclusive business
 * failure", and it deliberately leaves two cases as `"unknown"`: an empty/absent `status` (which
 * `normalizeToApiResponse` substitutes as the number `-1`) and an unrecognised token. That is the
 * right question for code that must not break endpoints which never return `status`.
 *
 * It is the WRONG question for a write whose visible effect is "the data is now stored", because
 * the BFF answers an unauthenticated call with **HTTP 200** and
 *
 *   { status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" }
 *
 * (measured anonymously against staging: 2026-12-14 for `ApiResponse`/`ListResult`, 2026-12-15
 * for `OrganizationIntegration.GetEmailIntegration` / `SetEmailIntegration`). A `!== "failure"`
 * test lets that resolve, `.unwrap()` fulfils, and the screen announces a save that never
 * happened; the read side is worse in kind, because `data: null` becomes "nothing configured yet"
 * and invites the admin to overwrite a configuration that is really there.
 *
 * So: `failure` is a failure, and an HTTP-style code of 400 or above is a failure even though the
 * shared classifier calls it `"unknown"`. Everything else stays a success.
 *
 * Lives in `core/utils` rather than beside one feature because the rule is about the transport,
 * not about escalation or mail — those were simply the two screens that met it first.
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
 * HTTP-style codes are the one `"unknown"` case with an unambiguous meaning, so they are the one
 * this module promotes to a failure. `NaN` and non-numeric tokens stay unknown.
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
 * A REST transport hands callers the unwrapped payload (no `status` at all), which this reads as
 * "not a failure" — correct, because a conclusive REST failure has already been turned into an RTK
 * rejection upstream.
 */
export const hasHttpStyleEnvelopeFailure = (response: unknown): boolean => {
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
 * Feed it to `readMutationError` so a toast carries the backend's sentence ("Unauthorized")
 * instead of a generic failure.
 */
export const readHttpStyleFailureMessage = (response: unknown): string => {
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
