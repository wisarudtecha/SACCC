// src/cms/store/api/caseMessageTag.test.ts
//
// The three-way agreement that makes "the Sent list refreshes after a send" actually happen, and
// that no type check can see:
//
//   1. the mutation invalidates a tag,
//   2. the query provides that tag,
//   3. the tag name is registered in the api slice's `tagTypes`.
//
// Miss (3) and the tag is silently inert (recorded twice in the anti-regression log, for "Store"
// and "Organization"). Miss (1) and nothing refetches. Miss (2) and the invalidation finds no
// subscriber. Each failure looks exactly like success: the send works, the list does not change.
//
// Read as source text on purpose: the registration lives in a module-level `const` that the api
// slice consumes internally, and the definitions are injected per module, so a behavioural test
// would have to mount a store, two hooks and a mutation to observe the same three strings.
import fs from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => fs.readFileSync(path, "utf8");

const BASE_API = "src/core/store/api/baseApi.ts";
const MESSAGE_API = "src/cms/store/api/caseMessageApi.ts";
const SEND_API = "src/cms/store/api/caseEscalationSendApi.ts";

/** Crude but sufficient: the slice's tag list, from `const tagTypes` to the closing bracket. */
const tagTypeBlock = (source: string): string => {
  const start = source.indexOf("const commonTagTypes = [");
  expect(start).toBeGreaterThan(-1);
  const end = source.indexOf("]", start);
  return source.slice(start, end);
};

describe("CaseMessage cache tag wiring", () => {
  it("registers the tag on the api slice", () => {
    expect(tagTypeBlock(read(BASE_API))).toContain('"CaseMessage"');
  });

  it("is provided by the outbound list query", () => {
    expect(read(MESSAGE_API)).toMatch(/providesTags:\s*\["CaseMessage"\]/);
  });

  it("is invalidated by the manual send mutation", () => {
    expect(read(SEND_API)).toMatch(/invalidatesTags:\s*\["CaseMessage"\]/);
  });

  it("is not provided by the inbound list, which a send cannot change", () => {
    // The inbound endpoint block, up to the outbound one.
    const source = read(MESSAGE_API);
    const inbound = source.slice(
      source.indexOf("getCaseMessageInboundList:"),
      source.indexOf("getCaseMessageOutboundList:")
    );
    expect(inbound).not.toContain("providesTags");
  });
});
