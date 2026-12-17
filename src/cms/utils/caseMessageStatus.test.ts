// Outbound status is the ONLY status this feature interprets. Inbound has no confirmed
// meaning, so it has no mapper at all - a missing function is easier to notice than a function
// that happens to return "New".
import { describe, expect, it } from "vitest";
import { readOutboundStatus, shouldShowStatus } from "./caseMessageStatus";

describe("readOutboundStatus", () => {
  it("maps 0 to New", () => {
    expect(readOutboundStatus(0)).toEqual({
      tone: "new",
      labelKey: "message_history.status.new"
    });
  });

  it("maps 1 to Sent successfully", () => {
    expect(readOutboundStatus(1)).toEqual({
      tone: "sent",
      labelKey: "message_history.status.sent"
    });
  });

  it("maps every other value to Unknown", () => {
    for (const status of [2, 3, -1, 99, null, undefined, "1", "0", "oops", true, {}]) {
      expect(readOutboundStatus(status)).toEqual({
        tone: "unknown",
        labelKey: "message_history.status.unknown"
      });
    }
  });

  it("claims nothing beyond New, Sent and Unknown", () => {
    const labels = new Set(
      [0, 1, 2, -1, null, "1", "oops"].map(status => readOutboundStatus(status).labelKey)
    );
    expect([...labels].sort()).toEqual([
      "message_history.status.new",
      "message_history.status.sent",
      "message_history.status.unknown"
    ]);
  });
});

describe("shouldShowStatus", () => {
  it("shows a status badge for the Sent folder only", () => {
    expect(shouldShowStatus("sent")).toBe(true);
    // Inbound status has no confirmed meaning, so it is never displayed.
    expect(shouldShowStatus("inbox")).toBe(false);
  });
});
