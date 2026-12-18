// The URL is the screen's state: a folder, a page, a page size and the open message. These two
// functions are the whole contract, and they are pure so the page stays thin.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_FOLDER,
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  readMessageHistoryParams,
  writeMessageHistoryParams
} from "./messageHistoryUrl";

const read = (query: string) => readMessageHistoryParams(new URLSearchParams(query));

describe("readMessageHistoryParams", () => {
  it("reads a full parameter set", () => {
    expect(read("folder=sent&page=3&pageSize=20&message=abc")).toEqual({
      folder: "sent",
      page: 3,
      pageSize: 20,
      messageId: "abc"
    });
  });

  it("falls back to Inbox, page 1 and size 10 when every parameter is absent", () => {
    expect(read("")).toEqual({
      folder: DEFAULT_FOLDER,
      page: DEFAULT_PAGE,
      pageSize: DEFAULT_PAGE_SIZE,
      messageId: null
    });
  });

  it("rejects a nonsense page", () => {
    expect(read("page=0").page).toBe(DEFAULT_PAGE);
    expect(read("page=-2").page).toBe(DEFAULT_PAGE);
    expect(read("page=abc").page).toBe(DEFAULT_PAGE);
    expect(read("page=").page).toBe(DEFAULT_PAGE);
  });

  it("rejects a page size the footer cannot offer", () => {
    // 7 is a positive number but not a choice in the page-size control, so restoring it would
    // leave that control showing nothing.
    expect(read("pageSize=7").pageSize).toBe(DEFAULT_PAGE_SIZE);
    expect(read("pageSize=abc").pageSize).toBe(DEFAULT_PAGE_SIZE);
    expect(read("pageSize=50").pageSize).toBe(50);
  });

  it("rejects an unknown folder", () => {
    expect(read("folder=archive").folder).toBe(DEFAULT_FOLDER);
    expect(read("folder=").folder).toBe(DEFAULT_FOLDER);
  });

  it("treats a blank message id as no selection", () => {
    expect(read("message=").messageId).toBeNull();
    expect(read("message=%20").messageId).toBeNull();
  });
});

describe("writeMessageHistoryParams", () => {
  it("omits every default, so a pristine screen has a clean URL", () => {
    expect(
      writeMessageHistoryParams({ folder: "inbox", page: 1, pageSize: 10, messageId: null }).toString()
    ).toBe("");
  });

  it("round-trips a non-default state", () => {
    const state = { folder: "sent" as const, page: 4, pageSize: 50, messageId: "m-1" };
    expect(readMessageHistoryParams(writeMessageHistoryParams(state))).toEqual(state);
  });

  it("writes only the keys that differ from the defaults", () => {
    const params = writeMessageHistoryParams({
      folder: "inbox",
      page: 2,
      pageSize: 10,
      messageId: null
    });
    expect(params.toString()).toBe("page=2");
  });
});
