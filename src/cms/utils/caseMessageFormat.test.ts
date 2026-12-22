// @vitest-environment jsdom
//
// jsdom because `formatDate` (`@/core/utils/crud`) reads the active language from
// localStorage; in the default node environment that global does not exist.
import { beforeEach, describe, expect, it } from "vitest";
import { formatDate } from "@/core/utils/crud";
import type { CaseMessageHistoryItem } from "@/cms/types/caseMessage";
import {
  additionalRecipientCount,
  displayOrDash,
  displaySubject,
  formatMessageTimestamp,
  primaryRecipient,
  readRecipientList
} from "./caseMessageFormat";

const item = (to: string[] | null, subject = "Subject"): CaseMessageHistoryItem => ({
  id: "m-1",
  caseId: "D261217-00002",
  channel: "email",
  direction: "inbound",
  source: "customer_reply",
  status: 1,
  parentMessageId: null,
  description: "",
  createdAt: "2026-12-17T05:04:05Z",
  data: { from: "a@b.c", to, cc: null, bcc: null, subject, body: "" }
});

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("language", "en");
});

describe("readRecipientList", () => {
  it("returns the addresses of a populated list", () => {
    expect(readRecipientList(["a@b.c", "d@e.f"])).toEqual(["a@b.c", "d@e.f"]);
  });

  it("returns an empty list for null, a bare string, or blanks", () => {
    expect(readRecipientList(null)).toEqual([]);
    expect(readRecipientList("a@b.c")).toEqual([]);
    expect(readRecipientList(["  ", ""])).toEqual([]);
    expect(readRecipientList(undefined)).toEqual([]);
  });
});

describe("primaryRecipient", () => {
  it("uses the first recipient as the Sent list's primary recipient", () => {
    expect(primaryRecipient(item(["first@x.y", "second@x.y"]))).toBe("first@x.y");
  });

  it("returns '-' when the recipient list is null", () => {
    // The captured payload really contains `"to": null`.
    expect(primaryRecipient(item(null))).toBe("-");
    expect(primaryRecipient(item([]))).toBe("-");
  });
});

describe("additionalRecipientCount", () => {
  it("counts the remaining recipients for the +N indicator", () => {
    expect(additionalRecipientCount(item(["only@x.y"]))).toBe(0);
    expect(additionalRecipientCount(item(null))).toBe(0);
    expect(additionalRecipientCount(item(["a@x.y", "b@x.y", "c@x.y"]))).toBe(2);
  });
});

describe("displaySubject", () => {
  it("returns the subject as it arrived", () => {
    expect(displaySubject(item(["a@x.y"], "Re: Accident"), "(No subject)")).toBe("Re: Accident");
  });

  it("falls back to the placeholder for an empty or blank subject", () => {
    expect(displaySubject(item(["a@x.y"], ""), "(No subject)")).toBe("(No subject)");
    expect(displaySubject(item(["a@x.y"], "   "), "(No subject)")).toBe("(No subject)");
  });
});

describe("formatMessageTimestamp", () => {
  it("delegates to the application formatter, adding no offset of its own", () => {
    expect(formatMessageTimestamp("2026-12-17T05:04:05Z")).toBe(formatDate("2026-12-17T05:04:05Z"));
  });

  it("never renders 'Invalid Date'", () => {
    expect(formatMessageTimestamp("2026-12-17T05:04:05Z")).not.toContain("Invalid");
  });

  it("renders '-' for an empty, missing or invalid timestamp", () => {
    expect(formatMessageTimestamp("")).toBe("-");
    expect(formatMessageTimestamp("   ")).toBe("-");
    expect(formatMessageTimestamp("not-a-date")).toBe("-");
    expect(formatMessageTimestamp(null)).toBe("-");
    expect(formatMessageTimestamp(undefined)).toBe("-");
  });
});

describe("displayOrDash", () => {
  it("shows the value when there is one and '-' when there is not", () => {
    expect(displayOrDash("value")).toBe("value");
    expect(displayOrDash("")).toBe("-");
    expect(displayOrDash("   ")).toBe("-");
    expect(displayOrDash(null)).toBe("-");
    expect(displayOrDash(undefined)).toBe("-");
  });
});
