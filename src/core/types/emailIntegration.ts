// src/core/types/emailIntegration.ts
/**
 * The organization's Email (SMTP) integration.
 *
 * Contract (re-verified against the live BFF, 2026-12-21 — introspection AND authenticated calls;
 * see `src/core/mocks/organizationSettingsCURL.sh` for the recorded curl):
 *
 *   Query.ConfigProperty.GetEmailIntegration: ApiResponse            (no input)
 *   Mutation.ConfigProperty.SetEmailIntegration(
 *     input: EmailIntegrationInput!): ApiResponse
 *   Mutation.ConfigProperty.TestEmailIntegration(
 *     input: EmailIntegrationInput!): ApiResponse
 *
 *   EmailIntegrationInput {
 *     provider: String!        host: String!      port: Int!
 *     username: String!        password: String!  fromEmail: String!
 *     fromName: String         secure: Boolean    active: Boolean
 *     imapHost: String         imapPort: Int
 *   }
 *   ApiResponse { status String, msg String, data JSON, desc String }
 *
 * THE ROOT IS `ConfigProperty`, not `OrganizationIntegration` — staging exposes no
 * `OrganizationIntegration` root at all (introspected 2026-12-21). The mapping layer is
 * `src/core/store/api/graphql/emailIntegrationQueries.ts`.
 *
 * FOUR FACTS THAT SHAPE THE UI, all measured rather than inferred:
 *
 *   1. THE PASSWORD IS REQUIRED ON EVERY WRITE (`String!`). Omitting it is refused by the server:
 *      `Field "password" of required type "String!" was not provided.` So "leave blank to keep the
 *      stored password" cannot exist — the admin retypes it on each save AND on each Test.
 *   2. THE PASSWORD IS NEVER RETURNED. A configured record answers with `"password": ""`, i.e. an
 *      empty string, so the client cannot tell "a password is stored" from "none is" and must not
 *      pretend to. That is why the read model below carries no password state.
 *   3. `data` IS THE GENERIC JSON SCALAR, so nothing in the schema types the stored record.
 *      `decodeEmailIntegration` (`@/core/utils/emailIntegration`) is the tolerant reader; this
 *      file only names the result.
 *   4. IMAP FIELDS ARE OPTIONAL PAIRS (`imapHost: String`, `imapPort: Int`). Both empty means
 *      "IMAP not configured"; the form requires both together, and a clear is sent as an explicit
 *      `""`/`null` (`preserveInputFields` on the mapping keeps the mapper from stripping it).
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
  /** Incoming mail host. Empty when IMAP is not configured (paired with `imapPort`). */
  imapHost: string;
  /** Incoming mail port (1–65535), or `null` when IMAP is not configured. */
  imapPort: number | null;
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
  /** Sent even when empty (`""`) so the mapper can preserve an explicit clear for the server. */
  imapHost: string;
  /** Sent as `null` when IMAP is not configured (nullable Int in `EmailIntegrationInput`). */
  imapPort: number | null;
}

/** One connectivity probe reported by `TestEmailIntegration`. */
export interface EmailIntegrationProbeResult {
  ok: boolean;
  error?: string;
  latencyMs?: number;
  /** Reported by the IMAP probe only. */
  messageCount?: number;
}

/**
 * The decoded result of `TestEmailIntegration`.
 *
 * THE ENVELOPE LIES ABOUT SUCCESS: a failed SMTP connection still answers `{ status: "0",
 * msg: "Success" }` and puts the verdict in `data.smtp.ok` (observed on staging, 2026-12-21).
 * So `ok` here is the probes' own verdict, never the envelope's.
 */
export interface EmailIntegrationTestResult {
  ok: boolean;
  smtp: EmailIntegrationProbeResult | null;
  imap: EmailIntegrationProbeResult | null;
  /** The envelope's own `msg`/`desc`, kept for display when present (e.g. "Success"). */
  message?: string;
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
