// src/core/types/emailIntegration.ts
/**
 * The organization's Email (SMTP) integration.
 *
 * Contract (verified against the BFF schema by anonymous introspection of `cc-bff-stg`,
 * 2026-12-15 — see `src/core/mocks/organizationSettingsCURL.sh` for the recorded curl):
 *
 *   Query.OrganizationIntegration.GetEmailIntegration: ApiResponse            (no input)
 *   Mutation.OrganizationIntegration.SetEmailIntegration(
 *     input: EmailIntegrationInput!): ApiResponse
 *   EmailIntegrationInput {
 *     provider String, host String, port Int, username String, password String,
 *     fromEmail String, fromName String, secure Boolean, active Boolean
 *   }
 *   ApiResponse { status String, msg String, data JSON, desc String }
 *
 * Two facts that make the two shapes below deliberately different:
 *
 *   1. `data` is the generic `JSON` scalar, so nothing in the schema says what a stored
 *      record looks like. `decodeEmailIntegration` (`@/core/utils/emailIntegration`) is the
 *      tolerant reader; this file only names the result.
 *   2. The server never hands the password back as a usable value, so the READ model carries
 *      `hasPassword` (a fact about the record) while the WRITE model carries `password`
 *      (something the admin typed). Keeping them separate is what stops a blank field from
 *      being written over a stored secret.
 */

/**
 * Providers this client offers. `smtp` is the only one the product ships; the input type
 * declares a free `String`, so a record stored with another value must still round-trip
 * (see `decodeEmailIntegration`, which keeps whatever it was given).
 */
export const EMAIL_PROVIDERS = ["smtp"] as const;

export type EmailProvider = (typeof EMAIL_PROVIDERS)[number];

/** The record as the form edits it — every field present, plus whether a password is stored. */
export interface EmailIntegrationSettings {
  provider: string;
  host: string;
  /** Integer, 1–65535. Kept as a number so the form can validate it; the wire accepts Int. */
  port: number;
  username: string;
  /** Sender address the escalation email is sent from. */
  fromEmail: string;
  /** Display name beside the address. Empty is valid (the server falls back to the address). */
  fromName: string;
  /** Implicit TLS (usually port 465). `false` means STARTTLS/plain on 587/25. */
  secure: boolean;
  /** Whether the escalation engine may send email at all for this organization. */
  active: boolean;
  /** True when the stored record already holds a password. NEVER the password itself. */
  hasPassword: boolean;
}

/**
 * The mutation body. `password` is optional **on purpose**: absent means "leave the stored
 * one alone" and is the only way this client can express that, because the value is never
 * readable. `hasPassword` is deliberately not assignable here.
 */
export interface EmailIntegrationInput {
  provider: string;
  host: string;
  port: number;
  username: string;
  fromEmail: string;
  fromName: string;
  secure: boolean;
  active: boolean;
  password?: string;
}

/**
 * True when the payload is a plain object we may try to read.
 *
 * Rejects arrays and primitives explicitly: an empty array is what `normalizeToApiResponse`
 * substitutes for a null payload, and `Boolean([])` is `true`, so a truthiness test here would
 * let "no record" through as a real one.
 */
export const isEmailIntegrationPayload = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
