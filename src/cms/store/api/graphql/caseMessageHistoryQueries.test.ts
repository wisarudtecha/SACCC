// src/cms/store/api/graphql/caseMessageHistoryQueries.test.ts
//
// The mapper is the only thing between a REST-shaped url and a GraphQL document, and
// `/case/:id` already claims `GET /case/<anything>` (caseQueries.ts). These assertions
// exist so that a future re-ordering of GQL_MAP cannot silently route the Message History
// screens to GetCaseById with id="message-inbound".
import { describe, expect, it } from "vitest";
import { buildGraphQLQuery } from "@/core/utils/gqlMapper";

const build = (url: string) => buildGraphQLQuery({ url, method: "GET" });

describe("message history GraphQL mappings", () => {
  it("maps GET /case/message-inbound to GetCaseMessageInboundList, not GetCaseById", () => {
    const body = build("/case/message-inbound");
    expect(body?.query).toContain("CaseMessageHistory");
    expect(body?.query).toContain("GetCaseMessageInboundList");
  });

  it("maps GET /case/message-outbound to GetCaseMessageOutboundList", () => {
    expect(build("/case/message-outbound")?.query).toContain("GetCaseMessageOutboundList");
  });

  it("maps the ById urls with the required input type", () => {
    // The mapper emits `Field (input: $input)` with a space before the paren (legal GraphQL
    // whitespace), so the operation name and the input type are asserted separately.
    const inbound = build("/case/message-inbound/5a94eaf9-b796-46c8-b66b-d1fbfa26a54c");
    expect(inbound?.query).toContain("GetCaseMessageInboundById");
    expect(inbound?.query).toContain("$input: GetIdInput!");

    const outbound = build("/case/message-outbound/5a94eaf9-b796-46c8-b66b-d1fbfa26a54c");
    expect(outbound?.query).toContain("GetCaseMessageOutboundById");
  });

  it("keeps caseId when it is the empty string (global context)", () => {
    const body = buildGraphQLQuery({
      url: "/case/message-inbound",
      method: "GET",
      params: { caseId: "", start: 0, length: 10 }
    });
    expect(body?.variables).toEqual({ input: { caseId: "", start: 0, length: 10 } });
  });

  it("keeps start when it is 0", () => {
    const body = buildGraphQLQuery({
      url: "/case/message-outbound",
      method: "GET",
      params: { caseId: "D261217-00002", start: 0, length: 10 }
    });
    expect(body?.variables).toEqual({
      input: { caseId: "D261217-00002", start: 0, length: 10 }
    });
  });

  it("requests the pagination fields the ListResult type actually has", () => {
    const query = build("/case/message-inbound")?.query ?? "";
    for (const field of ["currentPage", "pageSize", "totalFiltered", "totalPage", "data"]) {
      expect(query).toContain(field);
    }
  });
});
