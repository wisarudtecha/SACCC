// src/cms/case-escalation/utils/caseEscalationEnvelope.ts
/**
 * Is this response a CONFIRMED success?
 *
 * Why this exists, measured rather than assumed: the BFF answers an unauthenticated call with
 * **HTTP 200** and
 *
 *   { status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" }
 *
 * (probed anonymously against staging on 2026-12-14; the shape is the same for `ListResult` and
 * `ApiResponse`). `readEnvelopeStatus` classifies `"401"` as `"unknown"`, not `"failure"` —
 * deliberately, because its `"unknown"` bucket also holds the `-1` that `normalizeToApiResponse`
 * substitutes when a server omits `status` entirely, and treating that as failure would break
 * every endpoint that does not return the field.
 *
 * The consequence for THIS feature is not symmetric, so it cannot be left to the shared
 * classification:
 *   - a rejected SAVE would resolve, and the screen would say "Configuration saved." over a
 *     configuration that was never written;
 *   - a rejected LIST would resolve with `data: null`, which the mapper turns into "no
 *     configuration exists yet" — inviting the admin to overwrite a configuration that is
 *     actually there.
 *
 * The rule itself now lives in `@/core/utils/httpEnvelopeFailure`, because Organization
 * integration settings (Email/SMTP) meet the same 401-as-HTTP-200 answer and a second copy of
 * this reasoning is exactly how two screens drift apart. The names below are kept so the four
 * existing call sites and their tests are untouched.
 */
export {
  hasHttpStyleEnvelopeFailure as hasCaseEscalationEnvelopeFailure,
  readHttpStyleFailureMessage as readCaseEscalationFailureMessage,
} from "@/core/utils/httpEnvelopeFailure";
