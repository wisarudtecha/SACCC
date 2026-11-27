// src/core/config/entitlements/entitlementResponse.test.ts
//
// The §5.2 table of docs/ENTITLEMENT-Provisioning-Contract-Plan.md, one case per row.
// The distinction this file protects is the expensive one:
//
//   "no package provisioned" (→ baseline is fine)
//   vs
//   "we could not read it"   (→ deny)
//
// Both look like "no data" on the wire, and conflating them either locks out every
// unprovisioned tenant or grants entitlements during an outage.
import { describe, it, expect } from "vitest";
import type { ApiResponse } from "@/core/types";
import { ENTITLEMENT_PROP_KEY } from "./entitlementDocument";
import { classifyEntitlementResponse } from "./entitlementResponse";

const ORG_ID = "0f2b6c1e-0000-4000-8000-000000000001";

const validDoc = () => ({
  schemaVersion: 1,
  plan: "professional",
  skus: ["CC-CORE", "CC-KB", "CC-CHAT"],
  features: ["entitlement.core", "entitlement.kb", "entitlement.chat"],
  limits: { maxAgents: 120 },
});

/** A config-properties row exactly as the BFF returns it. */
const row = (propVal: unknown, orgId = ORG_ID, updatedAt = "2026-11-27T08:00:00Z") => ({
  id: 5,
  orgId,
  propKey: ENTITLEMENT_PROP_KEY,
  propVal,
  createdAt: "2026-11-01T08:00:00Z",
  updatedAt,
});

/** `ApiResponse.status` is declared `boolean` but the BFF sends strings. */
const envelope = (status: unknown, data?: unknown, desc?: string): ApiResponse<unknown> =>
  ({ status, msg: desc, desc, data }) as unknown as ApiResponse<unknown>;

describe("classifyEntitlementResponse — a readable document", () => {
  it("decodes the row's propVal and reports the row provenance", () => {
    const result = classifyEntitlementResponse(envelope("0", row(validDoc())), ORG_ID);

    expect(result.outcome).toBe("settled");
    if (result.outcome !== "settled") return;
    expect(result.payload.status).toBe("ready");
    expect(result.payload.source).toBe("api");
    expect(result.payload.updatedAt).toBe("2026-11-27T08:00:00Z");
    expect(result.payload.data?.features).toContain("entitlement.chat");
  });

  it("accepts the document sent bare (no row wrapper)", () => {
    const result = classifyEntitlementResponse(envelope("0", validDoc()), ORG_ID);

    expect(result.outcome).toBe("settled");
    if (result.outcome !== "settled") return;
    expect(result.payload.status).toBe("ready");
    // No row ⇒ no provenance to show.
    expect(result.payload.updatedAt).toBeNull();
  });

  it("reports an undecodable document as invalid, with its version", () => {
    const result = classifyEntitlementResponse(
      envelope("0", row({ ...validDoc(), schemaVersion: 2 })),
      ORG_ID,
    );

    expect(result.outcome).toBe("settled");
    if (result.outcome !== "settled") return;
    expect(result.payload.status).toBe("invalid");
    expect(result.payload.data).toBeNull();
    expect(result.payload.documentVersion).toBe(2);
  });
});

describe("classifyEntitlementResponse — nothing provisioned yet", () => {
  it("uses the baseline for a conclusive success with no payload", () => {
    const result = classifyEntitlementResponse(envelope("0"), ORG_ID);

    expect(result.outcome).toBe("settled");
    if (result.outcome !== "settled") return;
    expect(result.payload.status).toBe("not_provisioned");
    expect(result.payload.source).toBe("fallback");
    expect(result.payload.data?.features).toContain("entitlement.kb");
    expect(result.payload.data?.features).not.toContain("entitlement.gis");
  });

  it("recognises the BFF's missing-key wording even under a failure status", () => {
    const result = classifyEntitlementResponse(
      envelope(
        "-1",
        null,
        "Config property not found",
      ),
      ORG_ID,
    );

    expect(result.outcome).toBe("settled");
    if (result.outcome !== "settled") return;
    expect(result.payload.status).toBe("not_provisioned");
  });
});

describe("classifyEntitlementResponse — an unreadable read denies", () => {
  it("denies an inconclusive envelope that carries no record", () => {
    const result = classifyEntitlementResponse(
      envelope("401", null, "Unauthorized"),
      ORG_ID,
    );

    expect(result.outcome).toBe("unreadable");
    if (result.outcome !== "unreadable") return;
    expect(result.reason).toBe("Unauthorized");
  });

  it("denies a failure whose wording is not about a missing key", () => {
    const result = classifyEntitlementResponse(
      envelope("-1", null, "Internal server error"),
      ORG_ID,
    );

    expect(result.outcome).toBe("unreadable");
  });

  it("denies a row that belongs to another organisation", () => {
    const result = classifyEntitlementResponse(
      envelope("0", row(validDoc(), "another-tenant")),
      ORG_ID,
    );

    expect(result.outcome).toBe("unreadable");
    if (result.outcome !== "unreadable") return;
    // The foreign id is never echoed back to the UI.
    expect(result.reason).not.toContain("another-tenant");
  });

  it("denies a failure envelope that still carries a payload", () => {
    const result = classifyEntitlementResponse(
      envelope("-1", row(validDoc()), "Something went wrong"),
      ORG_ID,
    );

    expect(result.outcome).toBe("unreadable");
  });

  it("denies an empty response object", () => {
    expect(classifyEntitlementResponse(undefined, ORG_ID).outcome).toBe("unreadable");
    expect(classifyEntitlementResponse(null, ORG_ID).outcome).toBe("unreadable");
  });
});
