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
  type EmailIntegrationProbeResult,
  type EmailIntegrationSettings,
  type EmailIntegrationTestResult,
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

/** Nullable port for IMAP: absent or unparsable means "not configured" (`null`), never a default. */
const asOptionalPort = (value: unknown): number | null => {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "string" && value.trim() === "") {
    return null;
  }
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : Number.NaN;
  return Number.isFinite(numeric) ? numeric : null;
};

const asOptionalNumber = (value: unknown): number | undefined => {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value.trim())
        : Number.NaN;
  return Number.isFinite(numeric) ? numeric : undefined;
};

/** A record nobody has saved yet: disabled, on the submission port, IMAP not configured. */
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
    imapHost: "",
    imapPort: null,
  };
}

/**
 * Read the stored record, or `null` when the payload is not an object.
 *
 * NO PASSWORD STATE, BY CONTRACT. A configured record comes back with `"password": ""` — the
 * server never returns the value — so any `hasPassword` this reader could compute would be a
 * constant `false` dressed up as a fact about the record. The screen therefore treats the password
 * as something the admin supplies on every save.
 */
export function decodeEmailIntegration(payload: unknown): EmailIntegrationSettings | null {
  if (!isEmailIntegrationPayload(payload)) {
    return null;
  }

  const defaults = buildDefaultEmailIntegrationSettings();

  return {
    provider: asString(payload.provider) || defaults.provider,
    host: asString(payload.host),
    port: asPort(payload.port, defaults.port),
    username: asString(payload.username),
    fromEmail: asString(payload.fromEmail),
    fromName: asString(payload.fromName),
    secure: asBoolean(payload.secure, defaults.secure),
    active: asBoolean(payload.active, defaults.active),
    imapHost: asString(payload.imapHost),
    imapPort: asOptionalPort(payload.imapPort),
  };
}

/**
 * Build the mutation body.
 *
 * `password` is ALWAYS present, because `EmailIntegrationInput.password` is `String!` — a body
 * without it is refused before the resolver runs:
 *
 *   Field "password" of required type "String!" was not provided.
 *
 * The screen validates a non-empty password before calling this, so the empty case is a guard
 * against a caller that skipped validation, not an expected value.
 */
export function encodeEmailIntegrationInput(
  draft: EmailIntegrationSettings,
  typedPassword: string
): EmailIntegrationInput {
  return {
    provider: draft.provider.trim(),
    host: draft.host.trim(),
    port: draft.port,
    username: draft.username.trim(),
    password: typedPassword.trim(),
    fromEmail: draft.fromEmail.trim(),
    fromName: draft.fromName.trim(),
    secure: draft.secure,
    active: draft.active,
    imapHost: draft.imapHost.trim(),
    imapPort: draft.imapPort,
  };
}

/**
 * Field errors as `{ dottedPath: i18nKey }` — the shape the settings shell and every section
 * already speak. Every failing field is reported in one pass so a single Save can surface all of
 * them instead of one per attempt.
 *
 * `typedPassword` is a separate argument because the password is not part of the stored record:
 * the server requires one on every write and never returns it, so the field is validated like any
 * other required input even though it has no place in the read model.
 */
export function validateEmailIntegration(
  draft: EmailIntegrationSettings,
  typedPassword: string
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (draft.host.trim() === "") {
    errors.host = "settings.email.validation.host_required";
  }

  const port = draft.port;
  if (!(typeof port === "number" && Number.isInteger(port) && port >= EMAIL_PORT_MIN && port <= EMAIL_PORT_MAX)) {
    errors.port = "settings.email.validation.port_range";
  }

  if (typedPassword.trim() === "") {
    errors.password = "settings.email.validation.password_required";
  }

  // Required by the schema (`String!`) AND by the transport: `buildGraphQLQuery` drops `""` from
  // the input, so a blank username removes the key entirely and the whole mutation fails
  // validation instead of reaching the resolver.
  if (draft.username.trim() === "") {
    errors.username = "settings.email.validation.username_required";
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

  // IMAP is an optional PAIR: both empty means "not configured"; one filled without the other
  // is an incomplete server. The port rule runs only when a port is present.
  const imapHost = draft.imapHost.trim();
  const imapPort = draft.imapPort;
  if (imapHost === "" && imapPort !== null) {
    errors.imapHost = "settings.email.validation.imap_host_required";
  } else if (imapHost !== "" && imapPort === null) {
    errors.imapPort = "settings.email.validation.imap_port_required";
  }
  if (
    imapPort !== null &&
    !(typeof imapPort === "number" && Number.isInteger(imapPort) && imapPort >= EMAIL_PORT_MIN && imapPort <= EMAIL_PORT_MAX)
  ) {
    errors.imapPort = "settings.email.validation.imap_port_range";
  }

  return errors;
}

const decodeProbe = (value: unknown): EmailIntegrationProbeResult | null => {
  if (!isEmailIntegrationPayload(value) || typeof value.ok !== "boolean") {
    return null;
  }

  const probe: EmailIntegrationProbeResult = { ok: value.ok };
  if (typeof value.error === "string" && value.error.trim() !== "") {
    probe.error = value.error.trim();
  }
  const latencyMs = asOptionalNumber(value.latencyMs);
  if (latencyMs !== undefined) {
    probe.latencyMs = latencyMs;
  }
  const messageCount = asOptionalNumber(value.messageCount);
  if (messageCount !== undefined) {
    probe.messageCount = messageCount;
  }
  return probe;
};

/**
 * Read `TestEmailIntegration`'s `data` (`{ smtp: Probe, imap?: Probe }`) into a verdict.
 *
 * THE ENVELOPE STATUS IS NOT THE VERDICT. Staging answers `{ status: "0", msg: "Success" }` even
 * when the SMTP dial failed and only reports `data.smtp.ok: false` (measured 2026-12-21). So this
 * reader decides `ok` from the probes themselves; unrecognisable data returns `null` so the caller
 * reports a failure instead of a false success.
 *
 * `expectImap` is true when the caller sent `imapHost`/`imapPort`; a missing `imap` probe then
 * counts as a failure rather than a silent pass.
 */
export function decodeEmailIntegrationTestResult(
  payload: unknown,
  envelopeMessage?: string,
  expectImap = false
): EmailIntegrationTestResult | null {
  if (!isEmailIntegrationPayload(payload)) {
    return null;
  }

  const smtp = decodeProbe(payload.smtp);
  const imap = decodeProbe(payload.imap);
  if (!smtp && !imap) {
    return null;
  }

  const imapOk = imap === null ? !expectImap : imap.ok;
  const result: EmailIntegrationTestResult = {
    ok: smtp?.ok === true && imapOk,
    smtp,
    imap,
  };

  const message = typeof envelopeMessage === "string" ? envelopeMessage.trim() : "";
  if (message) {
    result.message = message;
  }

  return result;
}
