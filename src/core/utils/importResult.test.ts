// Reading the outcome out of an import response or rejection.
//
// The chain is ordered on purpose, and each step exists because some real shape in
// this codebase only exposes the server's wording there:
// - a rejected RTK mutation carries the envelope in `error.data`;
// - a FetchBaseQueryError puts its short reason in `error` (e.g. an unmapped url);
// - graphqlBaseQuery answers a rejected document with an `errors` array, which is
//   where a wrong input-type name shows up and the only place it can be read;
// - and when none of that is there, the caller's translated sentence is used rather
//   than an empty string or an invented one.
import { describe, expect, it } from "vitest";
import { readImportFailureMessage, readImportSuccessMessage } from "./importResult";

describe("readImportSuccessMessage", () => {
  it("reads the envelope's msg", () => {
    expect(readImportSuccessMessage({ status: "0", msg: "Imported 2492 rows", data: {} })).toBe(
      "Imported 2492 rows"
    );
  });

  it("prefers message over desc over msg", () => {
    expect(
      readImportSuccessMessage({ message: "message wins", desc: "desc", msg: "msg" })
    ).toBe("message wins");
  });

  it("returns an empty string for a payload with no wording", () => {
    expect(readImportSuccessMessage({ status: "0", data: { rowsParsed: 1 } })).toBe("");
    expect(readImportSuccessMessage(null)).toBe("");
    expect(readImportSuccessMessage("ok")).toBe("");
  });
});

describe("readImportFailureMessage", () => {
  it("reads the envelope a rejected mutation carries in error.data", () => {
    expect(
      readImportFailureMessage({ status: "ENVELOPE_ERROR", data: { status: "-1", msg: "File rejected" } })
    ).toBe("File rejected");
  });

  it("reads the short reason a FetchBaseQueryError carries", () => {
    expect(
      readImportFailureMessage({ status: "CUSTOM_ERROR", error: "No GraphQL mapping found for POST /x" })
    ).toBe("No GraphQL mapping found for POST /x");
  });

  it("reads a GraphQL errors array", () => {
    expect(
      readImportFailureMessage({
        status: "GRAPHQL_ERROR",
        errors: [{ message: 'Unknown type "ImportAreaInput".' }]
      })
    ).toBe('Unknown type "ImportAreaInput".');
  });

  it("prefers an Error's own message over the GraphQL array", () => {
    expect(
      readImportFailureMessage(new Error("thrown by the module"), "")
    ).toBe("thrown by the module");
  });

  it("falls back to the caller's translated sentence", () => {
    expect(readImportFailureMessage({ status: "FETCH_ERROR" }, "the file could not be imported")).toBe(
      "the file could not be imported"
    );
    expect(readImportFailureMessage(null, "fallback")).toBe("fallback");
  });

  it("does not let an empty Error message hide a usable GraphQL one", () => {
    const error = Object.assign(new Error(""), {
      errors: [{ message: "Field file is required" }]
    });

    expect(readImportFailureMessage(error, "fallback")).toBe("Field file is required");
  });
});
