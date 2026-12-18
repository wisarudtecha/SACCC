import { describe, expect, it } from "vitest";
import type { SendCaseEscalationInput } from "@/cms/types/caseEscalationSend";
import type { SendEmailDraft } from "./previewDraftState";
import {
  buildSendCaseEscalationInput,
  isValidEmailAddress,
  normalizeRecipients,
  readSendOutcome,
  validateSendEmailDraft
} from "./sendEmailModel";

const draft = (overrides: Partial<SendEmailDraft> = {}): SendEmailDraft => ({
  to: [],
  cc: [],
  bcc: [],
  subject: "",
  body: "",
  ...overrides
});

describe("isValidEmailAddress", () => {
  it("accepts an ordinary address and rejects a bare word or a missing domain", () => {
    expect(isValidEmailAddress("customer@example.com")).toBe(true);
    expect(isValidEmailAddress("  customer@example.com  ")).toBe(true);
    expect(isValidEmailAddress("customer")).toBe(false);
    expect(isValidEmailAddress("customer@")).toBe(false);
    expect(isValidEmailAddress("customer@example")).toBe(false);
    expect(isValidEmailAddress("a b@example.com")).toBe(false);
    expect(isValidEmailAddress("")).toBe(false);
  });
});

describe("normalizeRecipients", () => {
  it("trims, drops blanks and refuses duplicates regardless of case", () => {
    expect(normalizeRecipients([" a@x.com ", "A@X.com", "", "  ", "b@y.com"])).toEqual([
      "a@x.com",
      "b@y.com"
    ]);
  });
});

describe("validateSendEmailDraft", () => {
  it("requires a recipient, a subject and a body", () => {
    expect(validateSendEmailDraft(draft(), { bodyIsHtml: true })).toEqual({
      to: "required",
      subject: "required",
      body: "required"
    });
  });

  it("treats an empty rich-text document as empty but a placeholder token as content", () => {
    const withBody = (body: string) =>
      validateSendEmailDraft(draft({ to: ["a@x.com"], subject: "s", body }), { bodyIsHtml: true }).body;

    expect(withBody("<p></p>")).toBe("required");
    expect(withBody("<p><br></p>")).toBe("required");
    expect(withBody("{{case.id}}")).toBeUndefined();
    expect(withBody("<p>{{case.id}}</p>")).toBeUndefined();
  });

  it("treats whitespace as empty in plain text mode", () => {
    const validate = (body: string) =>
      validateSendEmailDraft(draft({ to: ["a@x.com"], subject: "s", body }), { bodyIsHtml: false });

    expect(validate("   \n  ").body).toBe("required");
    expect(validate("{{case.id}}").body).toBeUndefined();
  });

  it("reports an invalid address without hiding a missing one", () => {
    expect(validateSendEmailDraft(draft({ to: ["not-an-address"], subject: "s", body: "b" }), { bodyIsHtml: true })).toEqual({
      to: "invalid"
    });
    expect(validateSendEmailDraft(draft({ to: ["a@x.com", "bad"], subject: "s", body: "b" }), { bodyIsHtml: true }).to)
      .toBe("invalid");
  });

  it("checks cc and bcc too, but never demands them", () => {
    expect(
      validateSendEmailDraft(draft({ to: ["a@x.com"], cc: ["nope"], subject: "s", body: "b" }), { bodyIsHtml: true })
    ).toEqual({ cc: "invalid" });
    expect(
      validateSendEmailDraft(draft({ to: ["a@x.com"], bcc: ["nope"], subject: "s", body: "b" }), { bodyIsHtml: true })
    ).toEqual({ bcc: "invalid" });
    expect(
      validateSendEmailDraft(draft({ to: ["a@x.com"], subject: "  ", body: "b" }), { bodyIsHtml: true })
    ).toEqual({ subject: "required" });
  });

  it("returns no error for a complete draft", () => {
    expect(
      validateSendEmailDraft(
        draft({ to: ["a@x.com"], cc: ["c@x.com"], bcc: [], subject: "Subject {{case.id}}", body: "<p>Hi</p>" }),
        { bodyIsHtml: true }
      )
    ).toEqual({});
  });
});

describe("buildSendCaseEscalationInput", () => {
  const build = (overrides: Partial<SendEmailDraft> = {}): SendCaseEscalationInput =>
    buildSendCaseEscalationInput(
      "D261215-00008",
      draft({
        to: [" a@x.com ", "A@X.com", ""],
        cc: [],
        bcc: ["b@y.com"],
        subject: "Case {{case.id}} requires attention",
        body: "<p>Case Number: D261215-00008</p>",
        ...overrides
      })
    );

  it("maps a draft to exactly the documented input", () => {
    expect(build()).toEqual({
      channel: "email",
      caseId: "D261215-00008",
      email: {
        to: ["a@x.com"],
        cc: [],
        bcc: ["b@y.com"],
        subject: "Case {{case.id}} requires attention",
        body: "<p>Case Number: D261215-00008</p>"
      }
    });
  });

  it("sends exactly channel, caseId and email - and exactly the five email fields", () => {
    const input = build();
    expect(Object.keys(input).sort()).toEqual(["caseId", "channel", "email"]);
    expect(Object.keys(input.email).sort()).toEqual(["bcc", "body", "cc", "subject", "to"]);
  });

  it("keeps placeholder tokens in the subject and the body untouched", () => {
    const input = build();
    expect(input.email.subject).toContain("{{case.id}}");
    // The backend substitutes variables; a resolved value from the client would be frozen text.
    expect(input.email.body).toContain("D261215-00008");
  });

  it("never sends a sender, a content type or a template reference", () => {
    const serialized = JSON.stringify(build());
    for (const forbidden of ["from", "contentType", "msgId", "templateId", "clientId", "level"]) {
      expect(serialized).not.toContain(forbidden);
    }
  });
});

describe("readSendOutcome", () => {
  it("reads a rejected call that arrived as HTTP 200 with the BFF's own sentence", () => {
    expect(
      readSendOutcome({
        status: "401",
        msg: "Unauthorized",
        data: null,
        desc: "Missing Authorization header"
      })
    ).toEqual({ ok: false, message: "Unauthorized" });
  });

  it("treats a conclusive business failure as a failure", () => {
    expect(readSendOutcome({ status: "-1", msg: "Failure", data: null, desc: "SMTP rejected" })).toEqual({
      ok: false,
      message: "Failure"
    });
  });

  it("treats a success envelope as sent, whatever the payload is", () => {
    expect(readSendOutcome({ status: "0", msg: "Success", data: null, desc: "" })).toEqual({
      ok: true,
      message: "Success"
    });
    // `data` shape is not in the schema; an id may or may not be there and must not be relied on.
    expect(readSendOutcome({ status: "0", msg: "Success", data: { msgId: "abc" } }).ok).toBe(true);
  });

  it("treats an empty status as not-a-failure, because many endpoints omit the field", () => {
    expect(readSendOutcome({ msg: "Success", data: null }).ok).toBe(true);
  });

  it("says nothing when the server said nothing", () => {
    expect(readSendOutcome({ status: "0" }).message).toBe("");
  });
});
