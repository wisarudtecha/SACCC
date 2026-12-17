// Deterministic stand-in for the escalation settings config property.
//
// Used ONLY when VITE_MOCK_API="true" (see `useEscalationEmailSettings`), so the Escalation tab
// can be demoed end-to-end before a tenant has a stored key. It is NOT wired to any live data and
// MUST NOT be imported by production code paths outside the hook that selects it.
//
// Like `orgAssignmentRulesStub.ts` and `emailIntegrationStub.ts`, it keeps a session-scoped
// in-memory store keyed by orgId, so a Save inside mock mode persists for the rest of the session
// and reopening the section shows the saved values.
import type { EscalationEmailSettings } from "@/cms/types/escalationEmail";
import {
  buildDefaultEscalationEmailSettings,
  decodeEscalationEmailSettings,
  encodeEscalationEmailSettings,
} from "@/cms/utils/escalationEmailSettings";

const store = new Map<string, EscalationEmailSettings>();

/** Mirrors GET: the stored record for this org, seeded from the defaults on first read. */
export function readEscalationEmailSettingsStub(orgId: string): EscalationEmailSettings {
  const existing = store.get(orgId);
  if (existing) {
    return existing;
  }
  const seeded = buildDefaultEscalationEmailSettings();
  store.set(orgId, seeded);
  return seeded;
}

/**
 * Mirrors a save: the document is encoded onto the stored one and decoded back, so the round trip
 * exercises the same adapter the real transport does (a key the client does not model would be
 * dropped by a shortcut here and only fail against the server).
 */
export function patchEscalationEmailSettingsStub(
  orgId: string,
  settings: EscalationEmailSettings
): EscalationEmailSettings {
  const stored = readEscalationEmailSettingsStub(orgId);
  const merged = decodeEscalationEmailSettings(
    encodeEscalationEmailSettings(stored, settings)
  );
  store.set(orgId, merged);
  return merged;
}
