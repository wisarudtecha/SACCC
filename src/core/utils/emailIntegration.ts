// src/core/utils/emailIntegration.ts
/**
 * The Email integration codec: read the stored record tolerantly, write only what the admin
 * edited, and validate before anything leaves the browser.
 *
 * WHY THIS IS PURE AND SEPARATE: three surfaces need these rules and none of them may own them
 * twice — the settings section (validation + payload), the facade hook (load state), and the
 * mock-mode stub (which must persist what a save would have sent). Keeping them here also makes
 * them testable without a DOM, a store or a network.
 *
 * THE READ MODEL HAS NO SCHEMA. `ApiResponse.data` is the GraphQL `JSON` scalar, so the stored
 * record is whatever the server decided to send. Every field is read through a coercion that
 * cannot throw and cannot invent a value: unknown keys are dropped, missing fields fall back to
 * the defaults, and `port` accepts a number or a numeric string (a JSON round-trip through some
 * proxies stringifies numbers). `decodeEmailIntegration` returns `null` for anything that is not
 * a plain object, so "never configured" stays distinguishable from "configured with empty
 * fields" — two states that must render different copy.
 */
import { isValidEmail } from "@/cms/utils/storeEmailList";
import {
  EMAIL_PROVIDERS,
  isEmailIntegrationPayload,
  type EmailIntegrationInput,
  type EmailIntegrationSettings,
} from "@/core/types/emailIntegration";

/** Valid TCP port range. Anything outside it is a typo, not a preference. */
export const EMAIL_PORT_MIN = 1;
export const EMAIL_PORT_MAX = 65535;

/** Submission port. 465 (implicit TLS) is the other common choice, hence the `secure` toggle. */
const DEFAULT_PORT = 587;

/** Longest display name the field accepts; the server truncates beyond this silently. */
const FROM_NAME_MAX = 100;

const asString = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const asBoolean = (value: unknown, fallback: boolean): boolean => {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const token = value.trim().toLowerCase();
    if (token === "true") {
      return true;
    }
    if (token === "false") {
      return false;
    }
  }
  return fallback;
};

const asPort = (value: unknown, fallback: number): number => {
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : Number.NaN;
  return Number.isFinite(numeric) ? numeric : fallback;
};

/** A record nobody has saved yet: disabled, on the submission port, with no stored password. */
export function buildDefaultEmailIntegrationSettings(): EmailIntegrationSettings {
  return {
    provider: EMAIL_PROVIDERS[0],
    host: "",
    port: DEFAULT_PORT,
    username: "",
    fromEmail: "",
    fromName: "",
    secure: false,
    active: false,
    hasPassword: false,
  };
}

/**
 * Read the stored record, or `null` when the payload is not an object.
 *
 * `hasPassword` is derived from the presence of a `password` field (whatever the server put
 * there — a value, a mask, or a flag) because the client must never depend on reading it. A
 * record that arrives as `{ ...fields, hasPassword: true }` also reports `true`.
 */
export function decodeEmailIntegration(payload: unknown): EmailIntegrationSettings | null {
  if (!isEmailIntegrationPayload(payload)) {
    return null;
  }

  const defaults = buildDefaultEmailIntegrationSettings();
  const storedPassword = payload.password;

  return {
    provider: asString(payload.provider) || defaults.provider,
    host: asString(payload.host),
    port: asPort(payload.port, defaults.port),
    username: asString(payload.username),
    fromEmail: asString(payload.fromEmail),
    fromName: asString(payload.fromName),
    secure: asBoolean(payload.secure, defaults.secure),
    active: asBoolean(payload.active, defaults.active),
    hasPassword:
      asBoolean(payload.hasPassword, false) ||
      (typeof storedPassword === "string" && storedPassword.trim() !== ""),
  };
}

/**
 * Build the mutation body.
 *
 * `password` is present ONLY when the admin typed one. A blank field means "keep the stored
 * password", and omitting the key is the only way to say that — the GraphQL mapper would strip a
 * `""` on its transport, but REST passes it through, and either way relying on a transport quirk
 * for a write whose wrong outcome is a wiped credential is not acceptable.
 */
export function encodeEmailIntegrationInput(
  draft: EmailIntegrationSettings,
  typedPassword: string
): EmailIntegrationInput {
  const input: EmailIntegrationInput = {
    provider: draft.provider.trim(),
    host: draft.host.trim(),
    port: draft.port,
    username: draft.username.trim(),
    fromEmail: draft.fromEmail.trim(),
    fromName: draft.fromName.trim(),
    secure: draft.secure,
    active: draft.active,
  };

  const password = typedPassword.trim();
  if (password !== "") {
    input.password = password;
  }

  return input;
}

/**
 * Field errors as `{ dottedPath: i18nKey }` — the shape the settings shell and every section
 * already speak. Every failing field is reported in one pass so a single Save can surface all of
 * them instead of one per attempt.
 */
export function validateEmailIntegration(
  draft: EmailIntegrationSettings
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (draft.host.trim() === "") {
    errors.host = "settings.email.validation.host_required";
  }

  const port = draft.port;
  if (!(typeof port === "number" && Number.isInteger(port) && port >= EMAIL_PORT_MIN && port <= EMAIL_PORT_MAX)) {
    errors.port = "settings.email.validation.port_range";
  }

  const fromEmail = draft.fromEmail.trim();
  if (fromEmail === "") {
    errors.fromEmail = "settings.email.validation.from_email_required";
  } else if (!isValidEmail(fromEmail)) {
    errors.fromEmail = "settings.email.validation.from_email_invalid";
  }

  if (draft.fromName.trim().length > FROM_NAME_MAX) {
    errors.fromName = "settings.email.validation.from_name_too_long";
  }

  return errors;
}
