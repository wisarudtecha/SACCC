// src/core/config/entitlements/provisioningContract.test.ts
//
// Guards the two things the Provisioning team depends on:
//
//   1. `scripts/validate-entitlement-doc.mjs` carries a COPY of the SKU/plan tables
//      (it runs under plain Node, so it cannot import the TS catalogues). This test
//      fails the moment the copy and `skuCatalog.ts` / `packages.ts` disagree — so a
//      new SKU or a repackaged tier cannot leave the validator blessing documents the
//      frontend will reject.
//   2. The validator's verdict actually matches the contract: a document the frontend
//      decodes as `invalid` must be a HARD failure here, not a warning.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { decodeEntitlementDocument } from "./entitlementDocument";
import { SKU_CATALOG } from "./skuCatalog";
import { ENTERPRISE_EXTRA_FEATURES, PACKAGE_PRESETS } from "./packages";

const schema = JSON.parse(
  readFileSync(
    new URL("../../../../docs/contracts/entitlement.v1.schema.json", import.meta.url),
    "utf8",
  ),
);

const script = await import("../../../../scripts/validate-entitlement-doc.mjs");

const ORG_ID = "0f2b6c1e-0000-4000-8000-000000000001";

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
  limits: { maxAgents: 120, maxStorageGB: 50 },
});

const validate = (document: unknown) => script.validateDocument(document, schema);

describe("validator tables vs the frontend catalogues", () => {
  it("mirrors SKU → features exactly", () => {
    const fromCatalog = Object.fromEntries(
      Object.entries(SKU_CATALOG).map(([sku, entry]) => [sku, entry.features]),
    );
    expect(script.SKU_FEATURES).toEqual(fromCatalog);
  });

  it("mirrors plan → bundled SKUs exactly", () => {
    const fromPresets = Object.fromEntries(
      Object.entries(PACKAGE_PRESETS).map(([tier, preset]) => [tier, preset.skus]),
    );
    expect(script.PLAN_SKUS).toEqual(fromPresets);
  });

  it("mirrors the enterprise-only extra grants", () => {
    expect(script.PLAN_EXTRA_FEATURES.enterprise).toEqual([...ENTERPRISE_EXTRA_FEATURES]);
  });
});

describe("validateDocument — a document the frontend accepts", () => {
  it("reports no hard failures for a consistent document", () => {
    const result = validate(validDoc());

    expect(result.errors).toEqual([]);
    expect(decodeEntitlementDocument(validDoc(), ORG_ID).status).toBe("ready");
  });

  it("accepts an enterprise document that grants the tier extras", () => {
    const result = validate({
      schemaVersion: 1,
      plan: "enterprise",
      skus: [...script.PLAN_SKUS.enterprise],
      features: [
        ...new Set([
          ...script.PLAN_SKUS.enterprise.flatMap((sku: string) => script.SKU_FEATURES[sku]),
          ...script.PLAN_EXTRA_FEATURES.enterprise,
        ]),
      ],
      limits: { maxAgents: 500 },
    });

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});

describe("validateDocument — what the frontend would call invalid is a HARD failure", () => {
  it("fails when features is missing entirely", () => {
    const withoutFeatures: Record<string, unknown> = { ...validDoc() };
    delete withoutFeatures.features;

    expect(validate(withoutFeatures).errors.join(" ")).toContain("features");
  });

  it("fails on a mistyped feature key (the failure mode that silently costs a tenant its licence)", () => {
    const result = validate({ ...validDoc(), features: ["entitlement.KB"] });

    expect(result.errors.join(" ")).toContain("entitlement.KB");
  });

  it("fails on an unsupported document version", () => {
    expect(validate({ ...validDoc(), schemaVersion: 2 }).errors.join(" ")).toContain(
      "schemaVersion",
    );
  });

  it("fails on an unknown plan tier", () => {
    expect(validate({ ...validDoc(), plan: "platinum" }).errors.join(" ")).toContain("plan");
  });

  it("fails when maxAgents is below the contract minimum", () => {
    const result = validate({ ...validDoc(), limits: { maxAgents: 0 } });

    expect(result.errors.join(" ")).toContain("maxAgents");
  });

  it("fails on an unknown field inside limits", () => {
    const result = validate({
      ...validDoc(),
      limits: { maxAgents: 10, maxBotsPerDay: 5 },
    });

    expect(result.errors.join(" ")).toContain("maxBotsPerDay");
  });

  it("fails on a non-ISO date", () => {
    const result = validate({ ...validDoc(), expiresAt: "next year" });

    expect(result.errors.join(" ")).toContain("expiresAt");
  });
});

describe("validateDocument — advisory warnings", () => {
  it("warns when features cannot be explained by plan/skus", () => {
    const result = validate({ ...validDoc(), features: [...validDoc().features, "entitlement.gis"] });

    expect(result.errors).toEqual([]);
    expect(result.warnings.join(" ")).toContain("entitlement.gis");
  });

  it("warns when a planned grant is missing from features", () => {
    const result = validate({
      ...validDoc(),
      features: ["entitlement.core", "entitlement.agent.desktop"],
    });

    expect(result.warnings.join(" ")).toContain("entitlement.kb");
  });

  it("warns about a bundled SKU that is absent from skus", () => {
    const result = validate({ ...validDoc(), skus: ["CC-CORE"] });

    expect(result.warnings.join(" ")).toContain("CC-KB");
  });

  it("warns about fields the client ignores instead of failing them", () => {
    const result = validate({
      ...validDoc(),
      orgId: "BMA",
      seats: { used: 320, max: 500 },
    });

    expect(result.errors).toEqual([]);
    expect(result.warnings.join(" ")).toContain("orgId");
    expect(result.warnings.join(" ")).toContain("seats");
  });
});
