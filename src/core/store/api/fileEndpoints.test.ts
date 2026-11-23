// @vitest-environment node
//
// Closes the loop between the attachment-delete ENDPOINT and its GraphQL MAPPING.
//
// `deleteFileMutation` (core/store/api/file.ts) requests `DELETE /delete/` with a body, and
// `GQL_ATTACHMENT` maps exactly that key to `Attachment.DeleteFileCMS`. Nothing in the type system
// connects the two: `matchUrl` builds its regex straight from the map key (`^/delete/$`), so a URL
// that loses its trailing slash - or a key that gains one - stops matching, and with
// `VITE_USE_GRAPHQL="true"` there is no REST fallback. The request would fail with "No GraphQL
// mapping found" and every delete would look like a server problem.
//
// The mapping's own rules (`mutation: true` on a DELETE method, body-as-input) are covered by
// gqlMapper.test.ts; this file only asserts that the endpoint feeds it the right request.
import { describe, expect, it } from "vitest";
import { baseApi } from "@/core/store/api/baseApi";
import "@/core/store/api/file";
import { buildGraphQLQuery } from "@/core/utils/gqlMapper";

interface CapturedDefinition {
  query: (args: unknown) => { url: string; method?: string; body?: unknown };
  invalidatesTags?: unknown;
}

/**
 * Reads the LIVE definition of one endpoint.
 *
 * `endpointDefinitions` is not public, but `enhanceEndpoints` hands the stored definition of a
 * named endpoint to its callback - the same accessor `organizationEndpoints.test.ts` uses, and the
 * only supported way to see which definition a name currently resolves to.
 */
const captureLiveDefinition = (name: string): CapturedDefinition => {
  const captured: Record<string, CapturedDefinition> = {};
  baseApi.enhanceEndpoints({
    endpoints: Object.fromEntries(
      [name].map(n => [n, (definition: CapturedDefinition) => { captured[n] = definition; }])
    ),
  });
  return captured[name];
};

const deleteArgs = {
  attId: "ATT-1",
  filename: "damage.jpg",
  caseId: "C-1",
  path: "close",
};

describe("attachment delete endpoint", () => {
  it("issues DELETE /delete/ with the identifiers in the body", () => {
    const definition = captureLiveDefinition("deleteFileMutation");
    const request = definition.query(deleteArgs);

    // The trailing slash is load-bearing, not cosmetic - see the file header.
    expect(request.url).toBe("/delete/");
    expect(request.method).toBe("DELETE");
    expect(request.body).toEqual(deleteArgs);
  });

  it("feeds a request the GraphQL mapper recognises as DeleteFileCMS", () => {
    const definition = captureLiveDefinition("deleteFileMutation");
    const request = definition.query(deleteArgs);

    const gql = buildGraphQLQuery({
      url: request.url,
      method: request.method,
      body: request.body,
    });

    // A null here is the silent failure mode: `hybridBaseQuery` turns it into a hard
    // "No GraphQL mapping found" error, i.e. the button does nothing and no request is sent.
    expect(gql, "DELETE /delete/ has no GraphQL mapping").not.toBeNull();
    expect(gql!.query).toContain("mutation");
    expect(gql!.query).toContain("DeleteFileCMS");
    expect(gql!.query).toContain("DeleteFileCMSInput!");
    // The folder must survive as-is: "close" identifies the close/cancel result attachment.
    expect(gql!.variables.input).toEqual(deleteArgs);
  });

  it("invalidates the Files tag so a viewer of the list can refresh", () => {
    // The case SOP itself is refreshed by the caller (`finally { refetch() }`), because a failed
    // delete cannot rely on tag invalidation - see CaseDetailView.handleConfirmRemoveFile.
    expect(captureLiveDefinition("deleteFileMutation").invalidatesTags).toContain("Files");
  });
});
