// Where the case screen's own Back button should go.
//
// It used to go to /cms/case/assignment unconditionally, which is right for the case list and the
// dashboard but wrong for a reader who arrived from Message History: their place in the history is
// one entry back, not in the assignment queue. The origin travels as a query parameter so the
// decision is explicit, testable and visible in the URL.
import { describe, expect, it } from "vitest";
import {
  CASE_FROM_MESSAGE_HISTORY,
  buildCaseDetailPath,
  readCaseBackTarget
} from "./caseBackTarget";

describe("buildCaseDetailPath", () => {
  it("carries the origin so the case screen knows where Back belongs", () => {
    expect(buildCaseDetailPath("D261217-00002")).toBe(
      `/cms/case/D261217-00002?from=${CASE_FROM_MESSAGE_HISTORY}`
    );
  });

  it("encodes a case id that needs it", () => {
    expect(buildCaseDetailPath("A B/C")).toBe(`/cms/case/A%20B%2FC?from=${CASE_FROM_MESSAGE_HISTORY}`);
  });
});

describe("readCaseBackTarget", () => {
  it("returns 'history' when the origin marker is present", () => {
    expect(readCaseBackTarget("?from=message-history")).toBe("history");
  });

  it("returns 'history' when the marker sits among other parameters", () => {
    expect(readCaseBackTarget("?commentId=abc&from=message-history")).toBe("history");
  });

  it("returns 'assignment' for an empty or unrelated query string", () => {
    expect(readCaseBackTarget("")).toBe("assignment");
    expect(readCaseBackTarget("?commentId=abc")).toBe("assignment");
  });

  it("ignores a marker with another value", () => {
    expect(readCaseBackTarget("?from=elsewhere")).toBe("assignment");
  });
});
