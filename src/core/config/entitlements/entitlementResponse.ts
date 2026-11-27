// src/core/config/entitlements/entitlementResponse.ts
/**
 * Turning a `GetConfigPropertyByKey` response into one settled outcome.
 *
 * This is the table in docs/ENTITLEMENT-Provisioning-Contract-Plan.md §5.2, in
 * code, and it exists separately from the slice because getting it wrong is the
 * expensive kind of wrong:
 *
 *   "no package provisioned"  → baseline entitlements are fine (D4)
 *   "we could not read it"    → deny
 *
 * The BFF reports a missing key as a business failure (`status: "-1"`, desc
 * "Config property not found"), which the hybrid base query turns into a real RTK
 * error — while 401/403/500 arrive as INCONCLUSIVE envelopes that resolve with
 * `data: null`. So neither "did it throw" nor "was there data" answers the question
 * on its own; the envelope and its wording have to be read.
 *
 * Anything this module cannot positively identify as "nothing stored yet" is
 * reported as `unreadable`, i.e. "we do not know this tenant's entitlements".
 */
import type { ApiResponse } from "@/core/types";
import type { EntitlementSource, TenantEntitlements } from "@/core/types/entitlement";
import { readEnvelopeMessage, readEnvelopeStatus } from "@/core/utils/apiResponseStatus";
import {
  buildBaselineEntitlements,
  decodeEntitlementDocument,
  readEntitlementPropVal,
} from "./entitlementDocument";

export interface EntitlementSettledPayload {
  status: "ready" | "not_provisioned" | "invalid";
  /** Null only for `invalid` — never a half-decoded guess. */
  data: TenantEntitlements | null;
  source: EntitlementSource;
  issues: string[];
  documentVersion: number | null;
  /** Row provenance ("last updated"), when the BFF answered with a row. */
  updatedAt: string | null;
}

export type EntitlementReadOutcome =
  | { outcome: "settled"; payload: EntitlementSettledPayload }
  /** Not a document problem but a read problem: the caller must deny. */
  | { outcome: "unreadable"; reason: string };

/**
 * Wording the BFF has used for an absent key ("Config property not found"). Exported
 * because the same judgement is needed twice: on a resolved envelope below, and in
 * the thunk's catch — the hybrid base query turns a `status: "-1"` envelope into a
 * real rejection, so the most common state of all (nothing provisioned yet) arrives
 * as an ERROR, not as a resolved empty response.
 */
const NOT_STORED_PATTERN = /not\s*found|does\s*not\s*exist|no\s*(?:record|data)|ไม่พบ/i;

export function isNotStoredMessage(message: string): boolean {
  return NOT_STORED_PATTERN.test(message);
}

/** The baseline payload for a tenant with no document (D4). */
export function buildNotProvisionedPayload(orgId: string): EntitlementSettledPayload {
  return {
    status: "not_provisioned",
    data: buildBaselineEntitlements(orgId),
    source: "fallback",
    issues: [],
    documentVersion: null,
    updatedAt: null,
  };
}

/**
 * Classify one response for `orgId`.
 *
 * `orgId` is the SESSION tenant. It is used both to stamp the result and to check
 * the row's own `orgId` — a defensive check, since the BFF scopes rows by the
 * caller's token and a mismatch means something is badly wrong.
 */
export function classifyEntitlementResponse(
  response: ApiResponse<unknown> | null | undefined,
  orgId: string,
): EntitlementReadOutcome {
  const envelope = readEnvelopeStatus(response?.status);
  const message = readEnvelopeMessage(response);

  const payload = readEntitlementPropVal(response?.data);
  if (!payload) {
    // "Nothing stored yet" wins over the envelope, because that is the specific
    // signal: the BFF answers this with a failure status whose wording is the only
    // thing that distinguishes it from a 401/500.
    if (isNotStoredMessage(message)) {
      return { outcome: "settled", payload: buildNotProvisionedPayload(orgId) };
    }
    // A conclusive success with no record is the normal "never saved" answer; 401,
    // 403, 500 and unrecognised tokens are not, and must deny.
    if (envelope === "success") {
      return { outcome: "settled", payload: buildNotProvisionedPayload(orgId) };
    }
    return {
      outcome: "unreadable",
      reason: message || "The response carried no entitlement document",
    };
  }

  if (envelope === "failure") {
    // A failure envelope that still carries a payload is a contradiction; do not
    // enforce values from it.
    return {
      outcome: "unreadable",
      reason: message || "The server reported a failure for a document it also returned",
    };
  }

  if (payload.rowOrgId !== null && payload.rowOrgId !== orgId) {
    // Deliberately does not echo the foreign id into UI text or logs.
    return {
      outcome: "unreadable",
      reason: "The stored entitlement document belongs to a different organisation",
    };
  }

  const decoded = decodeEntitlementDocument(payload.propVal, orgId);
  if (decoded.status === "invalid" || decoded.data === null) {
    return {
      outcome: "settled",
      payload: {
        status: "invalid",
        data: null,
        source: "api",
        issues: decoded.issues,
        documentVersion: decoded.documentVersion,
        updatedAt: payload.rowUpdatedAt,
      },
    };
  }

  return {
    outcome: "settled",
    payload: {
      status: "ready",
      data: decoded.data,
      source: "api",
      issues: decoded.issues,
      documentVersion: decoded.documentVersion,
      updatedAt: payload.rowUpdatedAt,
    },
  };
}
