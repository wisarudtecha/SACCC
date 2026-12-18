// src/cms/store/api/graphql/caseEscalationSendQueries.test.ts
//
// Two operations, two ways they can silently break:
//
//  1. ROUTING. `GQL_MAP` returns the FIRST key whose pattern matches, and caseQueries.ts already
//     claims `GET /case/caseId/:id`. The preview url has more segments, so it must not be answered
//     by that entry — nor by `/case/:id`.
//  2. PAYLOAD. The mapper strips empty strings and undefined at the TOP level only, and forwards a
//     nested object untouched. The send input's `cc`/`bcc` are empty arrays on a real request, so
//     they have to arrive as `[]` rather than disappear, and nothing the schema does not define
//     (`from`, `contentType`, `msgId`) may be added.
//
// The entries are also asserted to be full literals: `scripts/validate-gql-map.mjs` reads the file
// as TEXT and reports a spread-built entry as "no operationName/root", i.e. silently unvalidated.
import { describe, expect, it } from "vitest";
import { buildGraphQLQuery } from "@/core/utils/gqlMapper";
import type { SendCaseEscalationInput } from "@/cms/types/caseEscalationSend";
import { GQL_CASE_ESCALATION_SEND } from "./caseEscalationSendQueries";

const CASE_ID = "D261215-00008";

const sendInput: SendCaseEscalationInput = {
  channel: "email",
  caseId: CASE_ID,
  email: {
    to: ["customer@example.com"],
    cc: [],
    bcc: [],
    subject: "Case D261215-00008 requires attention",
    body: "<p>Case Number: D261215-00008</p>"
  }
};

const flattenKeys = (value: unknown, prefix = ""): string[] => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return [];
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    return child && typeof child === "object" && !Array.isArray(child)
      ? [path, ...flattenKeys(child, path)]
      : [path];
  });
};

describe("escalation preview mapping", () => {
  const buildPreview = () =>
    buildGraphQLQuery({ url: `/case/caseId/${CASE_ID}/escalation-preview`, method: "GET" });

  it("maps to GetCaseEscalationPreview on the CaseEscalation root", () => {
    const body = buildPreview();
    expect(body?.query).toContain("CaseEscalation");
    expect(body?.query).toContain("GetCaseEscalationPreview");
    expect(body?.query).toContain("$input: CaseEscalationPreviewInput!");
  });

  it("is not answered by the existing /case/caseId/:id mapping", () => {
    const query = buildPreview()?.query ?? "";
    expect(query).not.toContain("GetCaseByCaseId");
    expect(query).not.toContain("GetCaseById");
  });

  it("passes the case id as the input field the schema declares", () => {
    expect(buildPreview()?.variables).toEqual({ input: { caseId: CASE_ID } });
  });

  it("selects the four ApiResponse fields, and no pagination field", () => {
    const query = buildPreview()?.query ?? "";
    for (const field of ["status", "msg", "data", "desc"]) {
      expect(query).toContain(field);
    }
    expect(query).not.toContain("currentPage");
  });
});

describe("manual send mapping", () => {
  const buildSend = () =>
    buildGraphQLQuery({ url: "/case/escalation-manual", method: "POST", body: sendInput });

  it("maps to a mutation on SendCaseEscalationManual with the required input type", () => {
    const body = buildSend();
    expect(body?.query.startsWith("mutation")).toBe(true);
    expect(body?.query).toContain("SendCaseEscalationManual");
    expect(body?.query).toContain("$input: CaseEscalationManualInput!");
  });

  it("forwards the whole input, keeping empty recipient arrays as arrays", () => {
    expect(buildSend()?.variables).toEqual({ input: sendInput });
    const variables = buildSend()?.variables as { input: SendCaseEscalationInput };
    expect(Array.isArray(variables.input.email.cc)).toBe(true);
    expect(Array.isArray(variables.input.email.bcc)).toBe(true);
  });

  it("sends nothing the schema does not define", () => {
    const variables = buildSend()?.variables as { input: Record<string, unknown> };
    const keys = flattenKeys(variables.input);
    for (const forbidden of ["from", "contentType", "msgId", "clientId", "index", "templateId"]) {
      expect(keys).not.toContain(`input.${forbidden}`);
      expect(keys).not.toContain(`input.email.${forbidden}`);
    }
  });
});

describe("mapping entries are literals the validator can read", () => {
  it("declares root, operationName, inputType and fields on every entry", () => {
    const entries = Object.values(GQL_CASE_ESCALATION_SEND).flatMap((entry) =>
      "operationName" in entry ? [entry] : Object.values(entry)
    );

    expect(entries.length).toBeGreaterThanOrEqual(2);
    for (const entry of entries) {
      expect(typeof entry.root).toBe("string");
      expect(typeof entry.operationName).toBe("string");
      expect(typeof entry.inputType).toBe("string");
      expect(typeof entry.fields).toBe("string");
    }
  });
});
