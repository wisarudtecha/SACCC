// The document stored under the `org.escalation.email.external` config property.
//
// The wire document is EXACTLY these two keys - `{"assign":{"mode":"auto"},"maxLimit":3}`.
// `orgId` and the audit columns are columns on the config-properties row, never part of
// `propVal`, so they are deliberately absent from this shape and stripped again on write
// (see `encodeEscalationEmailSettings`).
import type { AutoManualMode } from "@/core/types/organization";

export interface EscalationEmailAssign {
  /** auto = the system assigns; manual = the officer chooses. */
  mode: AutoManualMode;
}

export interface EscalationEmailSettings {
  assign: EscalationEmailAssign;
  /** Maximum escalation levels per case: a whole number within the adapter's bounds. */
  maxLimit: number;
}

/**
 * Shape guard for a decoded record.
 *
 * Excludes `Array.isArray` because `[]` is an object to `typeof`, and requires a token the
 * adapter recognises rather than any string - the same rule the config-property row guard
 * follows.
 */
export function isEscalationEmailSettings(value: unknown): value is EscalationEmailSettings {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as { assign?: unknown; maxLimit?: unknown };
  const assign = candidate.assign;
  if (typeof assign !== "object" || assign === null) {
    return false;
  }
  const mode = (assign as { mode?: unknown }).mode;
  return (mode === "auto" || mode === "manual") && typeof candidate.maxLimit === "number";
}
