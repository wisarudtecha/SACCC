// Shape guard for the Email integration payload.
//
// `ApiResponse.data` is the GraphQL `JSON` scalar, so the payload has no schema behind it: the
// guard is the only thing standing between "the server sent a record" and "the server sent
// something we cannot read". Its job is deliberately narrow — is this a plain object? — because
// the field-level tolerance lives in `decodeEmailIntegration` (a missing field is "not set", not
// "malformed"), while an array or a primitive is a different answer entirely.
import { describe, expect, it } from "vitest";
import { isEmailIntegrationPayload } from "./emailIntegration";

describe("isEmailIntegrationPayload", () => {
  it("accepts a plain object", () => {
    expect(isEmailIntegrationPayload({ host: "smtp.gmail.com" })).toBe(true);
  });

  it("rejects null, arrays and primitives", () => {
    expect(isEmailIntegrationPayload(null)).toBe(false);
    expect(isEmailIntegrationPayload([])).toBe(false);
    expect(isEmailIntegrationPayload("smtp")).toBe(false);
    expect(isEmailIntegrationPayload(0)).toBe(false);
    expect(isEmailIntegrationPayload(undefined)).toBe(false);
  });
});
