// src/core/types/emailIntegration.ts
/**
 * The organization's Email (SMTP) integration.
 *
 * Contract (verified against the live BFF, 2026-12-17 — introspection AND a real write; see
 * `src/core/mocks/organizationSettingsCURL.sh` for the recorded curl):
 *
 *   Query.OrganizationIntegration.GetEmailIntegration: ApiResponse            (no input)
 *   Mutation.OrganizationIntegration.SetEmailIntegration(
 *     input: EmailIntegrationInput!): ApiResponse
 *
 *   EmailIntegrationInput {
 *     provider: String!        host: String!      port: Int!
 *     username: String!        password: String!  fromEmail: String!
 *     fromName: String         secure: Boolean    active: Boolean
 *   }
 *   ApiResponse { status String, msg String, data JSON, desc String }
 *
 * THREE FACTS THAT SHAPE THE UI, all measured rather than inferred:
 *
 *   1. THE PASSWORD IS REQUIRED ON EVERY WRITE (`String!`). Omitting it is refused by the server:
 *      `Field "password" of required type "String!" was not provided.` So "leave blank to keep the
 *      stored password" cannot exist — the admin retypes it on each save.
 *   2. THE PASSWORD IS NEVER RETURNED. A configured record answers with `"password": ""`, i.e. an
 *      empty string, so the client cannot tell "a password is stored" from "none is" and must not
 *      pretend to. That is why the read model below carries no password state.
 *   3. `data` IS THE GENERIC JSON SCALAR, so nothing in the schema types the stored record.
 *      `decodeEmailIntegration` (`@/core/utils/emailIntegration`) is the tolerant reader; this
 *      file only names the result.
 */

/**
 * Providers this client offers. `smtp` is the only one the product ships; the input declares a
 * free `String`, so a record stored with another value still round-trips (see
 * `decodeEmailIntegration`, which keeps whatever it was given).
 */
export const EMAIL_PROVIDERS = ["smtp"] as const;

export type EmailProvider = (typeof EMAIL_PROVIDERS)[number];

/** The record as the form edits it — every field present, and no password (never readable). */
export interface EmailIntegrationSettings {
  provider: string;
  host: string;
  /** Integer, 1–65535. Kept as a number so the form can validate it; the wire accepts Int!. */
  port: number;
  username: string;
  /** Sender address the escalation email is sent from. */
  fromEmail: string;
  /** Display name beside the address. May be empty — nullable in the input type. */
  fromName: string;
  /** Implicit TLS (usually port 465). `false` means STARTTLS/plain on 587/25. */
  secure: boolean;
  /** Whether the escalation engine may send email at all for this organization. */
  active: boolean;
}

/**
 * The mutation body. `password` is required here because the SCHEMA requires it on every write
 * (`String!`) and the form validates it into existence before anything leaves the browser.
 */
export interface EmailIntegrationInput {
  provider: string;
  host: string;
  port: number;
  username: string;
  password: string;
  fromEmail: string;
  fromName: string;
  secure: boolean;
  active: boolean;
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
