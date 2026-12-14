// src/cms/case-escalation/utils/caseEscalationEnvelope.test.ts
//
// Guards the check that stops a rejected write being reported as a success.
//
// The payloads below are what the BFF actually answers, captured from an anonymous
// probe of `https://cc-bff-stg.one-sky.ai/graphql` on 2026-12-14: an unauthenticated
// call returns **HTTP 200** with `status: "401"`. `readEnvelopeStatus` classifies
// that as "unknown" (its "unknown" bucket also holds the `-1` used for a missing
// status), so without this module a rejected save would have toasted "saved".
import { describe, expect, it } from "vitest";
import { readEnvelopeStatus } from "@/core/utils/apiResponseStatus";
import {
  hasCaseEscalationEnvelopeFailure,
  readCaseEscalationFailureMessage
} from "@/cms/case-escalation/utils/caseEscalationEnvelope";

/** The captured unauthenticated `ListResult` envelope. */
const capturedUnauthorized = {
  status: "401",
  msg: "Unauthorized",
  currentPage: null,
  pageSize: null,
  totalFiltered: null,
  totalRecords: null,
  totalPage: null,
  data: null,
  desc: "Missing Authorization header"
};

describe("hasCaseEscalationEnvelopeFailure", () => {
  it("treats the captured 401 envelope as a failure, though the classifier calls it unknown", () => {
    // The premise: this is exactly the gap being closed.
    expect(readEnvelopeStatus(capturedUnauthorized.status)).toBe("unknown");
    expect(hasCaseEscalationEnvelopeFailure(capturedUnauthorized)).toBe(true);
  });

  it("treats a conclusive failure envelope as a failure", () => {
    expect(
      hasCaseEscalationEnvelopeFailure({ status: "-1", msg: "nope", data: null })
    ).toBe(true);
    expect(hasCaseEscalationEnvelopeFailure({ status: false })).toBe(true);
  });

  it("treats the success envelope as a success", () => {
    expect(
      hasCaseEscalationEnvelopeFailure({ status: "0", msg: "Success", data: [] })
    ).toBe(false);
  });

  it("keeps working for a BFF that omits the status entirely", () => {
    // `normalizeToApiResponse` substitutes -1; that must NOT read as a failure or
    // every endpoint without the field would look broken.
    expect(hasCaseEscalationEnvelopeFailure({ status: -1, msg: "", data: [] })).toBe(false);
    expect(hasCaseEscalationEnvelopeFailure({ msg: "", data: [] })).toBe(false);
  });

  it("reads a REST-transport payload with no envelope as a success", () => {
    // On the REST transport the envelope is unwrapped, so a conclusive failure has
    // already become an RTK rejection before it reaches this check.
    expect(hasCaseEscalationEnvelopeFailure(undefined)).toBe(false);
    expect(hasCaseEscalationEnvelopeFailure(null)).toBe(false);
    expect(hasCaseEscalationEnvelopeFailure([])).toBe(false);
    expect(hasCaseEscalationEnvelopeFailure({ msgId: "abc" })).toBe(false);
  });

  it("covers the other HTTP-style codes the BFF may use", () => {
    for (const status of ["400", "401", "403", "404", "500", 400, 500]) {
      expect(hasCaseEscalationEnvelopeFailure({ status })).toBe(true);
    }
  });

  it("does not promote an unrelated numeric string to a failure", () => {
    // Only 400+ codes are unambiguous. A code like "1" must stay "unknown" so this
    // check does not invent a rule the shared classifier does not have.
    expect(hasCaseEscalationEnvelopeFailure({ status: "1" })).toBe(false);
    expect(hasCaseEscalationEnvelopeFailure({ status: "abc" })).toBe(false);
  });
});

describe("readCaseEscalationFailureMessage", () => {
  it("returns the most specific sentence the envelope carries", () => {
    // Same precedence as the shared `readEnvelopeMessage` (message -> desc -> msg):
    // "Missing Authorization header" is the actionable line, "Unauthorized" is only
    // the reason token.
    expect(readCaseEscalationFailureMessage(capturedUnauthorized)).toBe(
      "Missing Authorization header"
    );
    expect(readCaseEscalationFailureMessage({ status: "401", msg: "Unauthorized" })).toBe(
      "Unauthorized"
    );
  });

  it("falls back to desc, then msg", () => {
    expect(readCaseEscalationFailureMessage({ desc: "row 2" })).toBe("row 2");
    expect(readCaseEscalationFailureMessage({ msg: "Success" })).toBe("Success");
  });

  it("returns an empty string when the server said nothing", () => {
    expect(readCaseEscalationFailureMessage({})).toBe("");
    expect(readCaseEscalationFailureMessage(null)).toBe("");
    expect(readCaseEscalationFailureMessage({ msg: 42 })).toBe("");
  });
});
