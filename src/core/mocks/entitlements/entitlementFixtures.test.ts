// Mock-mode fixture data (VITE_MOCK_API). These assertions describe the DEMO tenants
// only — a real tenant's entitlements live in its `org.entitlement.properties` row and
// are covered by entitlementDocument.test.ts / entitlementResponse.test.ts.
import { describe, it, expect } from "vitest";
import {
  ENTITLEMENT_FIXTURES,
  FIXTURE_TENANT_NAMES,
  isTenantEntitlements,
  normalizeOrgKey,
  resolveFixture,
} from "./index";
import { FEATURE_CATALOG } from "@/core/config/entitlements/featureCatalog";

describe("entitlement fixture registry", () => {
  it("every registered fixture satisfies the TenantEntitlements shape", () => {
    for (const [key, fixture] of Object.entries(ENTITLEMENT_FIXTURES)) {
      expect(isTenantEntitlements(fixture), `fixture ${key}`).toBe(true);
    }
  });

  it("resolves fixtures by organization name", () => {
    expect(resolveFixture("BMA").plan).toBe("enterprise");
    expect(resolveFixture("SIH").plan).toBe("professional");
    expect(resolveFixture("SKY-AI").plan).toBe("essential");
    expect(resolveFixture("SKYICT").plan).toBe("enterprise");
    expect(resolveFixture("LOTUSS").plan).toBe("enterprise");
  });

  it("matches organization names trim + case-insensitively", () => {
    expect(resolveFixture("bma").plan).toBe("enterprise");
    expect(resolveFixture(" BMA ").plan).toBe("enterprise");
    expect(resolveFixture("Sih").plan).toBe("professional");
    expect(resolveFixture("sky-ai").plan).toBe("essential");
    expect(resolveFixture("skyict").plan).toBe("enterprise");
    expect(resolveFixture("lotuss").plan).toBe("enterprise");
  });

  it("treats every apostrophe style as the registered code", () => {
    // "Lotus's" is the display name; LOTUSS is the tenant code. Someone typing the brand
    // name must land on the enterprise fixture, not the Essential fallback — with either
    // the ASCII apostrophe or the typographic one a phone keyboard produces.
    expect(resolveFixture("Lotus's").plan).toBe("enterprise");
    expect(resolveFixture("Lotus\u2019s").plan).toBe("enterprise");
    expect(resolveFixture(" L\u2019OTUSS ").plan).toBe("enterprise");
    expect(normalizeOrgKey("Lotus's")).toBe("LOTUSS");
  });

  it("grants the whole catalogue to the Enterprise 'everything' tenant", () => {
    const fixture = resolveFixture("LOTUSS");
    // "Uses everything" means every key the catalogue knows, including the GIS add-on the
    // SKYICT/SKYCC fixtures deliberately leave out. Asserted against FEATURE_CATALOG so a
    // newly catalogued feature forces a decision here instead of going quietly missing.
    for (const feature of Object.keys(FEATURE_CATALOG)) {
      expect(fixture.features, `missing ${feature}`).toContain(feature);
    }
    expect(fixture.features).toContain("entitlement.gis");
    expect(fixture.skus).toContain("CC-GIS");
    expect(fixture.seats.max).toBe(fixture.limits.maxAgents);
  });

  it("falls back to the Essential default for unknown or missing orgs", () => {
    expect(resolveFixture("UNKNOWN-ORG").plan).toBe("essential");
    expect(resolveFixture(undefined).plan).toBe("essential");
    expect(resolveFixture(null).plan).toBe("essential");
  });

  it("stamps the requesting org key onto the resolved payload", () => {
    expect(resolveFixture("UNKNOWN-ORG").orgId).toBe("UNKNOWN-ORG");
    expect(resolveFixture("BMA").orgId).toBe("BMA");
  });

  it("does not share mutable state between resolutions", () => {
    const first = resolveFixture("SIH");
    first.seats.used = 9999;
    first.features.length = 0;
    const second = resolveFixture("SIH");
    expect(second.seats.used).toBe(80);
    expect(second.features.length).toBeGreaterThan(0);
    // Deliberately a feature the SKYICT fixture carries, not the GIS add-on: as of
    // 2026-11-17 the GIS SKU is no longer part of the SKYICT/SKYCC enterprise fixtures, so
    // asserting it here would make this immutability test fail for a packaging reason.
    expect(resolveFixture("SKYICT").features).toContain("entitlement.cad");
  });

  it("exposes tenant display names for the login selector", () => {
    expect(FIXTURE_TENANT_NAMES).toEqual(
      expect.arrayContaining(["BMA", "SIH", "SKY-AI", "SKYICT", "LOTUSS"]),
    );
    // The suggestions ARE the login keys, so the punctuated brand spelling must never be
    // one of them: authentication would be attempted against a tenant that does not exist.
    expect(FIXTURE_TENANT_NAMES).not.toContain("Lotus's");
  });
});

describe("isTenantEntitlements", () => {
  it("rejects truthy-but-wrong payloads", () => {
    expect(isTenantEntitlements([])).toBe(false);
    expect(isTenantEntitlements({ status: "-1", msg: "failed", data: null })).toBe(false);
    expect(isTenantEntitlements({ orgId: "X", plan: "essential" })).toBe(false);
  });
});
