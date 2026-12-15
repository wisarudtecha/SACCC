// "An HTTP-style code is a failure" — the rule the shared classifier deliberately does not
// state, generalised out of the case-escalation feature.
//
// MEASURED, NOT ASSUMED: the BFF answers an unauthenticated call with **HTTP 200** and
// `{ status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" }`
// (probed anonymously against staging on 2026-12-14 for `ApiResponse` and `ListResult`; the same
// probe on 2026-12-15 returned it for `OrganizationIntegration.GetEmailIntegration` and
// `SetEmailIntegration` too). `readEnvelopeStatus("401")` answers `"unknown"`, not `"failure"`,
// because its `"unknown"` bucket also holds the `-1` that `normalizeToApiResponse` substitutes
// when a server omits `status` — so treating "unknown" as failure would break every endpoint
// that does not return the field.
//
// Both halves of that argument are pinned here: the 401 must be a failure, and a status-omitting
// success must not be.
import { describe, expect, it } from "vitest";
import { readEnvelopeStatus } from "./apiResponseStatus";
import { hasHttpStyleEnvelopeFailure, readHttpStyleFailureMessage } from "./httpEnvelopeFailure";

const capturedUnauthorized = {
  status: "401",
  msg: "Unauthorized",
  data: null,
  desc: "Missing Authorization header",
};

describe("hasHttpStyleEnvelopeFailure", () => {
  it("treats the captured 401 envelope as a failure, although the shared classifier says unknown", () => {
    expect(readEnvelopeStatus(capturedUnauthorized.status)).toBe("unknown");
    expect(hasHttpStyleEnvelopeFailure(capturedUnauthorized)).toBe(true);
  });

  it("treats every HTTP-style code at or above 400 as a failure", () => {
    for (const status of ["400", "401", "403", "404", "422", "500", "503", 400, 500]) {
      expect(hasHttpStyleEnvelopeFailure({ status })).toBe(true);
    }
  });

  it("treats a conclusive business failure as a failure", () => {
    expect(hasHttpStyleEnvelopeFailure({ status: "-1", msg: "nope", data: null })).toBe(true);
    expect(hasHttpStyleEnvelopeFailure({ status: false })).toBe(true);
  });

  it("leaves a status-omitting success as a success", () => {
    // The REST transport hands callers the unwrapped payload, with no `status` at all.
    expect(hasHttpStyleEnvelopeFailure({ msg: "", data: [] })).toBe(false);
    expect(hasHttpStyleEnvelopeFailure({ status: -1, msg: "", data: [] })).toBe(false);
    expect(hasHttpStyleEnvelopeFailure({ status: "0", msg: "Success", data: [] })).toBe(false);
    expect(hasHttpStyleEnvelopeFailure({ status: "1" })).toBe(false);
    expect(hasHttpStyleEnvelopeFailure({ status: "abc" })).toBe(false);
  });

  it("does not treat a non-envelope value as a failure", () => {
    expect(hasHttpStyleEnvelopeFailure(undefined)).toBe(false);
    expect(hasHttpStyleEnvelopeFailure(null)).toBe(false);
    expect(hasHttpStyleEnvelopeFailure([])).toBe(false);
    expect(hasHttpStyleEnvelopeFailure({ msgId: "abc" })).toBe(false);
  });
});

describe("readHttpStyleFailureMessage", () => {
  it("prefers the server's own sentence", () => {
    expect(readHttpStyleFailureMessage(capturedUnauthorized)).toBe("Missing Authorization header");
  });

  it("falls back through message -> desc -> msg and then to empty", () => {
    expect(readHttpStyleFailureMessage({ message: "one", desc: "two", msg: "three" })).toBe("one");
    expect(readHttpStyleFailureMessage({ desc: "two", msg: "three" })).toBe("two");
    expect(readHttpStyleFailureMessage({ msg: "three" })).toBe("three");
    expect(readHttpStyleFailureMessage({ msg: "   " })).toBe("");
    expect(readHttpStyleFailureMessage(null)).toBe("");
  });
});
