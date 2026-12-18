import { describe, expect, it } from "vitest";
import {
  readCaseEscalationPreview,
  readCaseEscalationPreviewFailureMessage,
  type EscalationPreviewItem
} from "./caseEscalationPreview";

/**
 * A payload shaped like the captured `GetCaseEscalationPreview` answer
 * (`src/cms/mocks/caseEscalationCURL.sh`): an envelope of `{ status, msg, data }` whose `data` is
 * the array of emails, each with `channel`/`orgId`/`caseId`/`email`.
 *
 * Deliberately carries a `level` and `msgId` on the raw rows even though the real response does not:
 * a reader that copies whatever the server happens to send would leak them into the UI model, and
 * the UI must never claim a level it was not given.
 */
const envelope = (data: unknown) => ({ status: "0", msg: "OK", data });

const rawEmail = (overrides: Record<string, unknown> = {}) => ({
  channel: "email",
  orgId: "5c5a444c-1232-48ed-a1f7-298eb02b9c9c",
  caseId: "D261215-00008",
  email: {
    to: ["customer@example.com"],
    cc: [],
    bcc: [],
    subject: "Case D261215-00008 requires attention",
    body: "<p>Case Number: D261215-00008</p>"
  },
  ...overrides
});

describe("readCaseEscalationPreview", () => {
  it("returns every active-level email in backend order with positional client ids", () => {
    const items = readCaseEscalationPreview(
      envelope([
        rawEmail({ email: { ...rawEmail().email, subject: "first" } }),
        rawEmail({ email: { ...rawEmail().email, subject: "second" } }),
        rawEmail({ email: { ...rawEmail().email, subject: "third" } })
      ])
    );

    expect(items).toHaveLength(3);
    expect(items?.map((item) => item.clientId)).toEqual(["preview-1", "preview-2", "preview-3"]);
    expect(items?.map((item) => item.index)).toEqual([1, 2, 3]);
    expect(items?.map((item) => item.email.subject)).toEqual(["first", "second", "third"]);
  });

  it("invents no level, type or message id, even when the raw row carries one", () => {
    const items = readCaseEscalationPreview(
      envelope([rawEmail({ level: 2, msgId: "02213556-7988-412b-99ef-5c664cab48d9" })])
    );

    const serialized = JSON.stringify(items);
    expect(serialized).not.toMatch(/level/i);
    expect(serialized).not.toMatch(/msgId/i);
    expect(serialized).not.toMatch(/02213556/);
    expect(Object.keys(items?.[0] ?? {}).sort()).toEqual(["clientId", "email", "index"]);
    expect(Object.keys(items?.[0]?.email ?? {}).sort()).toEqual(["bcc", "body", "cc", "subject", "to"]);
  });

  it("passes an html body through byte-identical", () => {
    const body = '<p style="margin:0">Case <strong>D261215-00008</strong></p><p>ล็อตัส</p>';
    const items = readCaseEscalationPreview(envelope([rawEmail({ email: { ...rawEmail().email, body } })]));

    expect(items?.[0].email.body).toBe(body);
  });

  it("turns missing, null and blank recipients into empty arrays and trims the rest", () => {
    const items = readCaseEscalationPreview(
      envelope([
        rawEmail({
          email: {
            to: ["  a@x.com  ", ""],
            cc: null,
            bcc: undefined,
            subject: "s",
            body: "<p>b</p>"
          }
        })
      ])
    );

    expect(items?.[0].email).toEqual({
      to: ["a@x.com"],
      cc: [],
      bcc: [],
      subject: "s",
      body: "<p>b</p>"
    });
  });

  it("drops a row without an email object and keeps the remaining numbering contiguous", () => {
    const items = readCaseEscalationPreview(
      envelope([
        { channel: "sms", orgId: "o", caseId: "c" },
        rawEmail({ email: { ...rawEmail().email, subject: "only" } })
      ])
    );

    expect(items).toHaveLength(1);
    expect(items?.[0].clientId).toBe("preview-1");
    expect(items?.[0].email.subject).toBe("only");
  });

  it("returns an empty collection for a successful read with no active level", () => {
    expect(readCaseEscalationPreview(envelope([]))).toEqual([]);
    // `normalizeToApiResponse` coerces a null payload into `[]`; the same answer arrives this way.
    expect(readCaseEscalationPreview({ status: "0", msg: "OK", data: null })).toEqual([]);
  });

  it("returns null for a rejected read, including an HTTP-style code on a 200 response", () => {
    expect(
      readCaseEscalationPreview({
        status: "401",
        msg: "Unauthorized",
        data: null,
        desc: "Missing Authorization header"
      })
    ).toBeNull();
    expect(readCaseEscalationPreview({ status: "-1", msg: "Failure", data: null })).toBeNull();
    expect(readCaseEscalationPreview(null)).toBeNull();
  });

  it("returns null when the payload is not a collection at all", () => {
    expect(readCaseEscalationPreview(envelope({ email: "not-an-array" }))).toBeNull();
    expect(readCaseEscalationPreview(envelope("nope"))).toBeNull();
  });

  it("ignores rows that are not objects", () => {
    const items = readCaseEscalationPreview(envelope(["nope", 42, null, rawEmail()]));
    expect(items).toHaveLength(1);
  });
});

describe("readCaseEscalationPreviewFailureMessage", () => {
  it("prefers the sentence over the detail", () => {
    expect(
      readCaseEscalationPreviewFailureMessage({
        status: "401",
        msg: "Unauthorized",
        desc: "Missing Authorization header"
      })
    ).toBe("Unauthorized");
  });

  it("says nothing when the server said nothing", () => {
    expect(readCaseEscalationPreviewFailureMessage({ status: "-1" })).toBe("");
    expect(readCaseEscalationPreviewFailureMessage(null)).toBe("");
  });
});

/** Compile-time guard: the reader's element type is the one the send input consumes. */
const _assignable: EscalationPreviewItem["email"]["to"] = ["a@x.com"];
void _assignable;
