// Deterministic stand-in for the organization's mail integration.
//
// Used ONLY when `VITE_MOCK_API="true"` (see `useEmailIntegration`). The real endpoints exist
// (`ConfigProperty.GetEmailIntegration` / `SetEmailIntegration` / `TestEmailIntegration`), so
// unlike a not-yet-built resource this stub is not a placeholder for missing server work — it
// exists so the settings screen can be demoed and driven end-to-end without sending anything
// through a real mail server.
//
// It keeps a session-scoped in-memory record keyed by orgId, so a Save inside mock mode persists
// for the rest of the session and reopening the tab shows the saved values. The password is
// modelled the way the server models it: only "a password is stored" is ever readable, never the
// value — a stub that echoed it back would let a UI bug that renders it pass unnoticed.
import type {
  EmailIntegrationInput,
  EmailIntegrationProbeResult,
  EmailIntegrationSettings,
  EmailIntegrationTestResult,
} from "@/core/types/emailIntegration";
import { buildDefaultEmailIntegrationSettings } from "@/core/utils/emailIntegration";

const store = new Map<string, EmailIntegrationSettings>();

/** Mirrors GET: the stored record for this org, seeded from defaults on first read. */
export function readEmailIntegrationStub(orgId: string): EmailIntegrationSettings {
  const existing = store.get(orgId);
  if (existing) {
    return existing;
  }
  const seeded = buildDefaultEmailIntegrationSettings();
  store.set(orgId, seeded);
  return seeded;
}

/**
 * Mirrors PUT: replace the editable fields and persist for the session.
 *
 * The password is accepted and dropped, exactly like the real endpoint: a configured record comes
 * back with an empty `password`, so the stub must not invent a password flag the server never
 * sends.
 */
export function patchEmailIntegrationStub(
  orgId: string,
  input: EmailIntegrationInput
): EmailIntegrationSettings {
  const next: EmailIntegrationSettings = {
    provider: input.provider,
    host: input.host,
    port: input.port,
    username: input.username,
    fromEmail: input.fromEmail,
    fromName: input.fromName,
    secure: input.secure,
    active: input.active,
    imapHost: input.imapHost,
    imapPort: input.imapPort,
  };
  store.set(orgId, next);
  return next;
}

/**
 * Mirrors POST /organization/integrations/email/test: a deterministic connectivity result that
 * persists NOTHING. Valid input (already checked by the form) reports both configured probes as
 * reachable; a partial/incomplete configuration reports the failing probe, so the mock screen
 * behaves like the real one without touching the network.
 */
export function testEmailIntegrationStub(input: EmailIntegrationInput): EmailIntegrationTestResult {
  const smtpOk = input.host.trim() !== "" && input.password.trim() !== "";
  const smtp: EmailIntegrationProbeResult = smtpOk
    ? { ok: true, latencyMs: 1 }
    : { ok: false, error: "smtp not configured", latencyMs: 0 };

  const hasImapHost = input.imapHost.trim() !== "";
  const hasImapPort = input.imapPort !== null;
  let imap: EmailIntegrationProbeResult | null = null;
  if (hasImapHost || hasImapPort) {
    const imapOk = hasImapHost && hasImapPort;
    imap = imapOk
      ? { ok: true, latencyMs: 1, messageCount: 0 }
      : { ok: false, error: "imap host/port must be configured together", latencyMs: 0, messageCount: 0 };
  }

  return {
    ok: smtp.ok && (imap === null || imap.ok),
    smtp,
    imap,
    message: "Success",
  };
}
