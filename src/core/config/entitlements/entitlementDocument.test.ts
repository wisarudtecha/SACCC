// src/core/config/entitlements/entitlementDocument.test.ts
//
// Pins the decoder against the contract in
// docs/ENTITLEMENT-Provisioning-Contract-Plan.md §4 and the test matrix in §9.1.
//
// The cases are grouped by the question they answer:
//   - valid shapes (object, string-encoded, row-wrapped) decode the same;
//   - the two enforcement-critical fields (`schemaVersion`, `features`) deny;
//   - everything else degrades a label and never a capability.
import { describe, it, expect } from "vitest";
import {
  ENTITLEMENT_DOCUMENT_VERSION,
  ENTITLEMENT_PROP_KEY,
  buildBaselineEntitlements,
  decodeEntitlementDocument,
  isEntitlementDocument,
  readEntitlementPropVal,
} from "./entitlementDocument";

const ORG_ID = "0f2b6c1e-0000-4000-8000-000000000001";

/** A complete, contract-valid v1 document (professional tier). */
const validDoc = () => ({
  schemaVersion: 1,
  plan: "professional",
  skus: ["CC-CORE", "CC-AGENT", "CC-KB", "CC-CHAT", "CC-CHANNEL"],
  features: [
    "entitlement.core",
    "entitlement.agent.desktop",
    "entitlement.kb",
    "entitlement.chat",
    "entitlement.channel.social",
  ],
  limits: {
    maxAgents: 120,
    maxStorageGB: 50,
    maxCasesPerMonth: 20000,
    maxAPICallsPerDay: 50000,
  },
  renewedAt: "2026-11-01T00:00:00Z",
  expiresAt: "2027-11-01T00:00:00Z",
});

describe("decodeEntitlementDocument — valid documents", () => {
  it("decodes a complete v1 document", () => {
    const result = decodeEntitlementDocument(validDoc(), ORG_ID);

    expect(result.status).toBe("ready");
    expect(result.issues).toEqual([]);
    expect(result.documentVersion).toBe(ENTITLEMENT_DOCUMENT_VERSION);
    expect(result.data).not.toBeNull();
    expect(result.data?.features).toContain("entitlement.chat");
    expect(result.data?.features).not.toContain("entitlement.gis");
    expect(result.data?.plan).toBe("professional");
    expect(result.data?.limits.maxAgents).toBe(120);
    expect(result.data?.renewedAt).toBe("2026-11-01T00:00:00Z");
  });

  it("stamps the session orgId and never trusts one carried by the payload", () => {
    // A legacy/hand-written document may carry `orgId`; it must be ignored, because
    // the tenant identity is the session's (D8).
    const result = decodeEntitlementDocument(
      { ...validDoc(), orgId: "SOME-OTHER-TENANT" },
      ORG_ID,
    );

    expect(result.status).toBe("ready");
    expect(result.data?.orgId).toBe(ORG_ID);
  });

  it("accepts a propVal that arrives as JSON text", () => {
    const result = decodeEntitlementDocument(JSON.stringify(validDoc()), ORG_ID);

    expect(result.status).toBe("ready");
    expect(result.data?.plan).toBe("professional");
  });

  it("derives seats from limits and leaves used unknown", () => {
    const result = decodeEntitlementDocument(validDoc(), ORG_ID);

    // Seats are not stored (D3): `max` is limits.maxAgents, `used` has no source yet.
    expect(result.data?.seats).toEqual({ used: null, max: 120 });
  });

  it("accepts an empty feature list — a tenant who bought nothing", () => {
    const result = decodeEntitlementDocument({ ...validDoc(), features: [] }, ORG_ID);

    expect(result.status).toBe("ready");
    expect(result.data?.features).toEqual([]);
  });

  it("drops duplicate feature keys", () => {
    const result = decodeEntitlementDocument(
      { ...validDoc(), features: ["entitlement.kb", "entitlement.kb"] },
      ORG_ID,
    );

    expect(result.data?.features).toEqual(["entitlement.kb"]);
  });
});

describe("decodeEntitlementDocument — enforcement-critical failures deny", () => {
  it("rejects an unsupported document version", () => {
    const result = decodeEntitlementDocument({ ...validDoc(), schemaVersion: 2 }, ORG_ID);

    expect(result.status).toBe("invalid");
    expect(result.data).toBeNull();
    expect(result.documentVersion).toBe(2);
    expect(result.issues[0]).toContain("not supported");
  });

  it("rejects a version that is not a number", () => {
    const result = decodeEntitlementDocument({ ...validDoc(), schemaVersion: "1" }, ORG_ID);

    expect(result.status).toBe("invalid");
    expect(result.data).toBeNull();
    expect(result.documentVersion).toBeNull();
  });

  it("rejects a document with no schemaVersion", () => {
    const withoutVersion: Record<string, unknown> = { ...validDoc() };
    delete withoutVersion.schemaVersion;

    const result = decodeEntitlementDocument(withoutVersion, ORG_ID);

    expect(result.status).toBe("invalid");
    expect(result.issues[0]).toContain("(missing)");
  });

  it("rejects a document whose features is not an array", () => {
    const result = decodeEntitlementDocument(
      { ...validDoc(), features: "entitlement.kb" },
      ORG_ID,
    );

    expect(result.status).toBe("invalid");
    expect(result.data).toBeNull();
  });

  it("rejects a features array containing a non-string", () => {
    // Guessing around it would enforce a list the provisioner never wrote.
    const result = decodeEntitlementDocument(
      { ...validDoc(), features: ["entitlement.kb", 42] },
      ORG_ID,
    );

    expect(result.status).toBe("invalid");
    expect(result.data).toBeNull();
  });

  it("rejects a propVal that is not an object at all", () => {
    for (const value of [null, undefined, 42, "900", [], [validDoc()]]) {
      const result = decodeEntitlementDocument(value, ORG_ID);
      expect(result.status, `propVal ${JSON.stringify(value)}`).toBe("invalid");
      expect(result.data).toBeNull();
    }
  });
});

describe("decodeEntitlementDocument — non-critical problems are tolerated", () => {
  it("ignores unknown feature keys and still enforces the known ones", () => {
    const result = decodeEntitlementDocument(
      { ...validDoc(), features: ["entitlement.kb", "entitlement.telepathy"] },
      ORG_ID,
    );

    expect(result.status).toBe("ready");
    expect(result.data?.features).toEqual(["entitlement.kb"]);
    expect(result.issues.join(" ")).toContain("ignored unknown feature key");
  });

  it("reports an unknown plan without failing the document", () => {
    const result = decodeEntitlementDocument({ ...validDoc(), plan: "platinum" }, ORG_ID);

    expect(result.status).toBe("ready");
    expect(result.data?.plan).toBeNull();
    expect(result.issues.join(" ")).toContain("unknown plan");
  });

  it("drops unknown SKU codes instead of failing", () => {
    const result = decodeEntitlementDocument(
      { ...validDoc(), skus: ["CC-KB", "CC-UNOBTAINIUM"] },
      ORG_ID,
    );

    expect(result.status).toBe("ready");
    expect(result.data?.skus).toEqual(["CC-KB"]);
    expect(result.issues.join(" ")).toContain("ignored unknown sku");
  });

  it("turns a malformed limit into null, never into a lock or a zero", () => {
    const result = decodeEntitlementDocument(
      { ...validDoc(), limits: { maxAgents: "120", maxStorageGB: 0, maxCasesPerMonth: -5 } },
      ORG_ID,
    );

    expect(result.status).toBe("ready");
    expect(result.data?.limits).toEqual({
      maxAgents: null,
      maxStorageGB: 0,
      maxCasesPerMonth: null,
      maxAPICallsPerDay: null,
    });
    // No cap ⇒ no seat card, and nothing else changes.
    expect(result.data?.seats).toEqual({ used: null, max: null });
  });

  it("survives a missing limits object", () => {
    const withoutLimits: Record<string, unknown> = { ...validDoc() };
    delete withoutLimits.limits;

    const result = decodeEntitlementDocument(withoutLimits, ORG_ID);

    expect(result.status).toBe("ready");
    expect(result.data?.limits.maxAgents).toBeNull();
    expect(result.issues.join(" ")).toContain("limits is missing");
  });

  it("drops an unparseable date (display-only by decision D5)", () => {
    const result = decodeEntitlementDocument(
      { ...validDoc(), expiresAt: "not-a-date" },
      ORG_ID,
    );

    expect(result.status).toBe("ready");
    expect(result.data?.expiresAt).toBeUndefined();
    expect(result.issues.join(" ")).toContain("expiresAt");
  });
});

describe("isEntitlementDocument", () => {
  it("accepts a version-1 document with a features array", () => {
    expect(isEntitlementDocument(validDoc())).toBe(true);
  });

  it("rejects wrong versions, missing features, arrays and null", () => {
    expect(isEntitlementDocument({ ...validDoc(), schemaVersion: 3 })).toBe(false);
    expect(isEntitlementDocument({ schemaVersion: 1 })).toBe(false);
    expect(isEntitlementDocument([])).toBe(false);
    expect(isEntitlementDocument(null)).toBe(false);
  });
});

describe("readEntitlementPropVal", () => {
  it("unwraps a config-properties row and keeps the row's orgId", () => {
    const payload = {
      id: 5,
      orgId: ORG_ID,
      propKey: ENTITLEMENT_PROP_KEY,
      propVal: validDoc(),
      updatedAt: "2026-11-27T08:00:00Z",
    };

    expect(readEntitlementPropVal(payload)).toEqual({
      propVal: expect.objectContaining({ schemaVersion: 1 }),
      rowOrgId: ORG_ID,
      fromRow: true,
      rowUpdatedAt: "2026-11-27T08:00:00Z",
    });
  });

  it("accepts the document sent bare, ignoring its embedded orgId", () => {
    const payload = { ...validDoc(), orgId: "SOME-OTHER-TENANT" };

    const result = readEntitlementPropVal(payload);

    expect(result?.fromRow).toBe(false);
    // Document-embedded identity is not row provenance, so it must not be reported.
    expect(result?.rowOrgId).toBeNull();
  });

  it("accepts a string-encoded propVal inside a row", () => {
    const result = readEntitlementPropVal({
      orgId: ORG_ID,
      propVal: JSON.stringify(validDoc()),
    });

    expect(result?.fromRow).toBe(true);
    expect(decodeEntitlementDocument(result?.propVal, ORG_ID).status).toBe("ready");
  });

  it("returns null for payloads that carry no document", () => {
    expect(readEntitlementPropVal(null)).toBeNull();
    expect(readEntitlementPropVal([])).toBeNull();
    expect(readEntitlementPropVal("not json")).toBeNull();
  });
});

describe("buildBaselineEntitlements", () => {
  it("grants the essential baseline with no seat usage", () => {
    const baseline = buildBaselineEntitlements(ORG_ID);

    expect(baseline.orgId).toBe(ORG_ID);
    expect(baseline.plan).toBe("essential");
    expect(baseline.features).toEqual(
      expect.arrayContaining(["entitlement.core", "entitlement.agent.desktop", "entitlement.kb"]),
    );
    expect(baseline.features).not.toContain("entitlement.gis");
    expect(baseline.seats).toEqual({ used: null, max: 20 });
  });

  it("hands out fresh objects so one consumer cannot mutate the baseline", () => {
    const first = buildBaselineEntitlements(ORG_ID);
    first.features.length = 0;
    first.limits.maxAgents = 9999;

    const second = buildBaselineEntitlements(ORG_ID);

    expect(second.features.length).toBeGreaterThan(0);
    expect(second.limits.maxAgents).toBe(20);
  });
});
