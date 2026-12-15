// Deterministic stand-in for the organization's mail integration.
//
// Used ONLY when `VITE_MOCK_API="true"` (see `useEmailIntegration`). The real endpoints exist
// (`OrganizationIntegration.GetEmailIntegration` / `SetEmailIntegration`), so unlike a
// not-yet-built resource this stub is not a placeholder for missing server work — it exists so the
// settings screen can be demoed and driven end-to-end without sending anything through a real
// mail server.
//
// It keeps a session-scoped in-memory record keyed by orgId, so a Save inside mock mode persists
// for the rest of the session and reopening the tab shows the saved values. The password is
// modelled the way the server models it: only "a password is stored" is ever readable, never the
// value — a stub that echoed it back would let a UI bug that renders it pass unnoticed.
import type {
  EmailIntegrationInput,
  EmailIntegrationSettings,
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
 * A body without `password` keeps the stored `hasPassword` flag — the same meaning as the real
 * contract, where an absent `password` means "leave the stored one alone".
 */
export function patchEmailIntegrationStub(
  orgId: string,
  input: EmailIntegrationInput
): EmailIntegrationSettings {
  const current = readEmailIntegrationStub(orgId);
  const next: EmailIntegrationSettings = {
    provider: input.provider,
    host: input.host,
    port: input.port,
    username: input.username,
    fromEmail: input.fromEmail,
    fromName: input.fromName,
    secure: input.secure,
    active: input.active,
    hasPassword: typeof input.password === "string" ? input.password.trim() !== "" : current.hasPassword,
  };
  store.set(orgId, next);
  return next;
}
