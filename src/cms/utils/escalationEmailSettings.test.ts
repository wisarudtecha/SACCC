// The wire <-> form adapter for `org.escalation.email.external`.
//
// Two behaviours carry the weight and both fail silently when broken:
//
//   1. DECODE NEVER TRUSTS THE STORED SHAPE. `propVal` is a JSON scalar, so a legacy row, a
//      hand-edited value or a row written by another client can arrive as text, as a
//      half-populated object or as something this client cannot represent. Each of those has to
//      land on a usable record instead of putting a string into a numeric control.
//   2. ENCODE MERGES ONTO THE STORED DOCUMENT. A rebuild from the typed model would drop every
//      key this client does not model - and the stored document is the contract, not our
//      TypeScript shape.
//
// The ceiling is pinned against `MAX_CASE_ESCALATION_LEVELS`: the two constants live in different
// modules, and nothing else would notice them drifting apart.
import { describe, expect, it } from "vitest";
import { MAX_CASE_ESCALATION_LEVELS } from "@/cms/types/caseEscalation";
import {
  ESCALATION_EMAIL_PROP_KEY,
  ESCALATION_MAX_LIMIT_MAX,
  ESCALATION_MAX_LIMIT_MIN,
  buildDefaultEscalationEmailSettings,
  decodeEscalationEmailSettings,
  encodeEscalationEmailSettings,
  readMaxLimit,
  validateEscalationEmailSettings,
} from "./escalationEmailSettings";

/** The document the requirement names: `{"assign":{"mode":"auto"},"maxLimit":3}`. */
const DEFAULT_DOCUMENT = { assign: { mode: "auto" }, maxLimit: 3 };

describe("escalation email settings adapter", () => {
  it("uses the documented config-property key", () => {
    expect(ESCALATION_EMAIL_PROP_KEY).toBe("org.escalation.email.external");
  });

  it("defaults to the documented document", () => {
    expect(buildDefaultEscalationEmailSettings()).toEqual(DEFAULT_DOCUMENT);
  });

  it("keeps the max-limit ceiling in step with the case-escalation level cap", () => {
    expect(ESCALATION_MAX_LIMIT_MAX).toBe(MAX_CASE_ESCALATION_LEVELS);
  });

  it("decodes a stored document unchanged", () => {
    expect(decodeEscalationEmailSettings({ assign: { mode: "manual" }, maxLimit: 8 })).toEqual({
      assign: { mode: "manual" },
      maxLimit: 8,
    });
  });

  it("decodes a propVal that arrived as JSON text", () => {
    expect(decodeEscalationEmailSettings('{"assign":{"mode":"manual"},"maxLimit":2}')).toEqual({
      assign: { mode: "manual" },
      maxLimit: 2,
    });
  });

  it("falls back to defaults on a shape it cannot represent", () => {
    for (const raw of [null, undefined, [], "not json", 7, { assign: "auto" }]) {
      expect(decodeEscalationEmailSettings(raw)).toEqual(DEFAULT_DOCUMENT);
    }
  });

  it("accepts a numeric string for maxLimit and clamps it into range", () => {
    expect(decodeEscalationEmailSettings({ maxLimit: "4" }).maxLimit).toBe(4);
    expect(readMaxLimit(0)).toBe(ESCALATION_MAX_LIMIT_MIN);
    expect(readMaxLimit(99)).toBe(ESCALATION_MAX_LIMIT_MAX);
    expect(readMaxLimit(2.6)).toBe(3);
    expect(readMaxLimit("abc")).toBe(DEFAULT_DOCUMENT.maxLimit);
  });

  it("merges a save onto the stored document instead of rebuilding it", () => {
    const stored = { assign: { mode: "auto" }, maxLimit: 3, futureKey: "keep-me" };

    expect(
      encodeEscalationEmailSettings(stored, { assign: { mode: "manual" }, maxLimit: 5 })
    ).toEqual({
      assign: { mode: "manual" },
      maxLimit: 5,
      futureKey: "keep-me",
    });
  });

  it("writes no orgId or audit fields into propVal", () => {
    const encoded = encodeEscalationEmailSettings(
      { orgId: "org-1", updatedAt: "2026-12-17T00:00:00Z", createdBy: "someone" },
      buildDefaultEscalationEmailSettings()
    );

    expect(encoded).toEqual(DEFAULT_DOCUMENT);
  });

  it("refuses a maxLimit outside 1..10 or not a whole number", () => {
    const key = "settings.escalation.email_external.field.max_limit.error";

    for (const maxLimit of [0, 11, 2.5, Number.NaN]) {
      expect(validateEscalationEmailSettings({ assign: { mode: "auto" }, maxLimit })).toEqual({
        maxLimit: key,
      });
    }
    expect(validateEscalationEmailSettings(DEFAULT_DOCUMENT)).toEqual({});
  });
});
