// src/cms/utils/caseMessageResponse.test.ts
//
// The fixtures are SHAPED AFTER the payload captured in
// `src/core/mocks/messageHistoryCURL.sh` (envelope status "0", msg "OK", three rows, one of
// them with `to: null` / `cc: null` / `body: ""`).
import { describe, expect, it } from "vitest";
import {
  isCaseMessageHistoryItem,
  readCaseMessageFailureMessage,
  readCaseMessageListPage,
  readCaseMessageRecord
} from "./caseMessageResponse";

const row = (overrides: Record<string, unknown> = {}) => ({
  id: "5a94eaf9-b796-46c8-b66b-d1fbfa26a54c",
  caseId: "D261217-00002",
  channel: "email",
  direction: "inbound",
  source: "customer_reply",
  status: 1,
  parentMessageId: "e521367c-a94b-4baf-aebd-60acafcc9c64@gmail.com",
  createdAt: "2026-12-17T05:04:05Z",
  data: {
    from: "apiwat.jane@gmail.com",
    to: ["callvoice.aws.aeon.nonprd@gmail.com"],
    cc: [],
    bcc: null,
    subject: "Re: Accident + D261217-00002",
    body: "Reply  scenario test and full body message\r\n\r\n> Case Number : D261217-00002\r\n"
  },
  ...overrides
});

const listEnvelope = (data: unknown, envelope: Record<string, unknown> = {}) => ({
  status: "0",
  msg: "OK",
  currentPage: 1,
  pageSize: 10,
  totalFiltered: 3,
  totalPage: 1,
  data,
  ...envelope
});

describe("readCaseMessageListPage", () => {
  it("maps a successful list envelope to a page", () => {
    const page = readCaseMessageListPage(listEnvelope([row(), row(), row({ to: null, body: "" })]));
    expect(page).not.toBeNull();
    expect(page?.items).toHaveLength(3);
    expect(page?.totalFiltered).toBe(3);
    expect(page?.currentPage).toBe(1);
    expect(page?.pageSize).toBe(10);
    expect(page?.totalPage).toBe(1);
  });

  it("returns an empty page, not null, for an empty data array", () => {
    const page = readCaseMessageListPage(listEnvelope([], { totalFiltered: 0, totalPage: 1 }));
    expect(page).not.toBeNull();
    expect(page?.items).toEqual([]);
    expect(page?.totalFiltered).toBe(0);
  });

  it("keeps the server's total when a page beyond the end comes back empty", () => {
    // Real possibility: the list shrank between requests. The total is the server's answer,
    // so the pagination footer must still describe the collection it counted.
    const page = readCaseMessageListPage(listEnvelope([], { currentPage: 4, totalFiltered: 31, totalPage: 4 }));
    expect(page?.items).toEqual([]);
    expect(page?.totalFiltered).toBe(31);
  });

  it("returns null for a 401 envelope, not an empty page", () => {
    expect(
      readCaseMessageListPage({
        status: "401",
        msg: "Unauthorized",
        data: null,
        desc: "Missing Authorization header"
      })
    ).toBeNull();
  });

  it("returns null for a conclusive failure envelope", () => {
    expect(readCaseMessageListPage({ status: "-1", msg: "Failure", data: null })).toBeNull();
  });

  it("treats a non-array data payload as a failure, not as an empty list", () => {
    for (const data of [{}, "", null, 7, true]) {
      expect(readCaseMessageListPage(listEnvelope(data))).toBeNull();
    }
  });

  it("coerces pagination numbers that arrive as strings", () => {
    const page = readCaseMessageListPage(
      listEnvelope([row()], { currentPage: "2", pageSize: "20", totalFiltered: "21", totalPage: "2" })
    );
    expect(page?.currentPage).toBe(2);
    expect(page?.pageSize).toBe(20);
    expect(page?.totalFiltered).toBe(21);
    expect(page?.totalPage).toBe(2);
  });

  it("falls back to sane pagination defaults when the fields are absent", () => {
    const page = readCaseMessageListPage({ status: "0", data: [row()] });
    expect(page?.currentPage).toBe(1);
    expect(page?.pageSize).toBe(10);
    expect(page?.totalFiltered).toBe(1);
    expect(page?.totalPage).toBe(1);
  });

  it("normalises missing or non-string recipient arrays to null", () => {
    const [item] = readCaseMessageListPage(listEnvelope([row({ data: {
      from: "a@b.c",
      to: "not-an-array",
      cc: [1, null, "x@y.z"],
      bcc: null,
      subject: "s",
      body: "b"
    } })]))?.items ?? [];

    expect(item.data.to).toBeNull();
    expect(item.data.cc).toEqual(["x@y.z"]);
    expect(item.data.bcc).toBeNull();
  });

  it("trims recipient addresses and drops the blank ones", () => {
    const [item] = readCaseMessageListPage(listEnvelope([row({ data: {
      from: " a@b.c ",
      to: ["  x@y.z  ", "   ", ""],
      cc: [],
      bcc: [],
      subject: "s",
      body: "b"
    } })]))?.items ?? [];

    expect(item.data.from).toBe("a@b.c");
    expect(item.data.to).toEqual(["x@y.z"]);
    expect(item.data.cc).toEqual([]);
  });

  it("reads the description carried in the response body", () => {
    const page = readCaseMessageListPage(
      listEnvelope([row({ description: "  SMTP: mailbox unavailable  " })])
    );
    expect(page?.items[0].description).toBe("SMTP: mailbox unavailable");
  });

  it("falls back to a description inside data, and uses an empty string when absent", () => {
    const nested = readCaseMessageListPage(
      listEnvelope([row({ data: { ...row().data, description: "Nested reason" } })])
    );
    expect(nested?.items[0].description).toBe("Nested reason");

    const absent = readCaseMessageListPage(listEnvelope([row()]));
    expect(absent?.items[0].description).toBe("");
  });

  it("keeps an item whose body is the empty string", () => {
    const page = readCaseMessageListPage(listEnvelope([row({ body: undefined, data: {
      from: "a@b.c", to: null, cc: null, bcc: null, subject: "s", body: ""
    } })]));
    expect(page?.items[0].data.body).toBe("");
  });

  it("drops rows without a string id and keeps the rest", () => {
    const page = readCaseMessageListPage(
      listEnvelope([row({ id: "" }), row({ id: 5 }), row({ id: "keep-me" }), null, "x"])
    );
    expect(page?.items.map(item => item.id)).toEqual(["keep-me"]);
  });

  it("survives a row whose data object is missing entirely", () => {
    const page = readCaseMessageListPage(listEnvelope([row({ data: null })]));
    expect(page?.items[0].data).toEqual({
      from: null,
      to: null,
      cc: null,
      bcc: null,
      subject: "",
      body: ""
    });
  });
});

describe("readCaseMessageRecord", () => {
  it("reads a single record for the ById response", () => {
    const record = readCaseMessageRecord({ status: "0", msg: "OK", data: row() });
    expect(record?.id).toBe("5a94eaf9-b796-46c8-b66b-d1fbfa26a54c");
    expect(record?.data.subject).toContain("D261217-00002");
  });

  it("returns null when the ById payload is an array or empty", () => {
    expect(readCaseMessageRecord({ status: "0", data: [] })).toBeNull();
    expect(readCaseMessageRecord({ status: "0", data: null })).toBeNull();
    expect(readCaseMessageRecord({ status: "0", data: { caseId: "no-id" } })).toBeNull();
  });

  it("returns null for a rejected ById read", () => {
    expect(
      readCaseMessageRecord({ status: "401", msg: "Unauthorized", data: null })
    ).toBeNull();
  });

  it("reads the outbound ById payload captured on 2026-12-22 (status 2 + description)", () => {
    const record = readCaseMessageRecord({
      status: "0",
      msg: "OK",
      data: {
        id: "5b6a54c4-f5aa-43c0-8650-3c8c406e117f",
        caseId: "D261222-00006",
        channel: "email",
        direction: "outbound",
        source: "auto",
        status: 2,
        createdAt: "2026-12-22T08:58:19Z",
        createdBy: "watee.tha",
        description: "smtp send failed: dial tcp smtp.gmail.com:587: i/o timeout",
        data: {
          from: "SuperApp - Lotus <callvoice.aws.aeon.nonprd@gmail.com>",
          to: ["nathamon.sawangpop@lotuss_.com", "apiwat.jane@gmail.com"],
          cc: ["sutthasinee.pongnumkul@lotuss_.com"],
          bcc: [],
          subject: "Accident + D261222-00006 (simulated SMTP failure)",
          body: "<p>simulated outbound send failure for testing description field</p>"
        }
      },
      desc: null
    });
    expect(record).not.toBeNull();
    expect(record?.status).toBe(2);
    expect(record?.description).toBe("smtp send failed: dial tcp smtp.gmail.com:587: i/o timeout");
    expect(record?.parentMessageId).toBeNull();
    expect(record?.data.bcc).toEqual([]);
  });
});

describe("readCaseMessageFailureMessage", () => {
  it("reads the envelope's own wording", () => {
    expect(
      readCaseMessageFailureMessage({
        status: "401",
        msg: "Unauthorized",
        desc: "Missing Authorization header"
      })
    ).toBe("Unauthorized");
  });

  it("returns an empty string when the server said nothing", () => {
    expect(readCaseMessageFailureMessage({ status: "-1", data: null })).toBe("");
    expect(readCaseMessageFailureMessage(null)).toBe("");
  });
});

describe("isCaseMessageHistoryItem", () => {
  it("accepts a row with a string id and rejects arrays and blanks", () => {
    expect(isCaseMessageHistoryItem(row())).toBe(true);
    expect(isCaseMessageHistoryItem([])).toBe(false);
    expect(isCaseMessageHistoryItem(row({ id: "   " }))).toBe(false);
    expect(isCaseMessageHistoryItem(null)).toBe(false);
    expect(isCaseMessageHistoryItem("message")).toBe(false);
  });
});
