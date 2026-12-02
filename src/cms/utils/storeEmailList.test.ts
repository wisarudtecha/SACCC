// The Loop Email CC fields hold several addresses in ONE string, separated by `;` - the customer's
// own format (see `docs/loop Email Update (Mar 25).csv`). These are the rules that keep a pasted
// list from becoming three mail targets or a silently dropped address.
import { describe, expect, it } from "vitest";
import {
  EMAIL_LIST_SEPARATOR,
  hasInvalidEmail,
  isValidEmail,
  normalizeEmailList,
  parseEmailList,
  splitEmailList
} from "./storeEmailList";

describe("parseEmailList", () => {
  it("splits on ';' and trims every entry", () => {
    expect(parseEmailList(" a@x.co.th ;  b@y.co.th ")).toEqual({
      emails: ["a@x.co.th", "b@y.co.th"],
      invalid: []
    });
  });

  it("treats an empty value as no entries, not as an invalid one", () => {
    for (const value of ["", "   ", null, undefined, ";", " ; ; "]) {
      expect(parseEmailList(value)).toEqual({ emails: [], invalid: [] });
    }
  });

  it("reports the entries that are not addresses instead of dropping them", () => {
    expect(parseEmailList("a@x.co.th; not-an-address; b@y")).toEqual({
      emails: ["a@x.co.th"],
      invalid: ["not-an-address", "b@y"]
    });
  });

  it("accepts a dotted domain and rejects the shapes that only look like mail", () => {
    for (const valid of ["a@x.co.th", "first.last@sub.example.com", "a+tag@x.io"]) {
      expect(isValidEmail(valid), valid).toBe(true);
    }
    for (const invalid of ["a@b", "a@b.c", "a b@x.co.th", "@x.co.th", "a@", "a@x.co.th;b@y.co.th"]) {
      expect(isValidEmail(invalid), invalid).toBe(false);
    }
  });
});

describe("normalizeEmailList", () => {
  it("de-duplicates case-insensitively, keeping the first spelling", () => {
    expect(normalizeEmailList("A@x.co.th; a@X.CO.TH; b@y.co.th"))
      .toBe(`A@x.co.th${EMAIL_LIST_SEPARATOR} b@y.co.th`);
  });

  it("drops empty entries so a trailing ';' cannot become a blank recipient", () => {
    expect(normalizeEmailList("a@x.co.th; ")).toBe("a@x.co.th");
    expect(normalizeEmailList(" ; a@x.co.th ;; ")).toBe("a@x.co.th");
  });

  it("keeps an address's own spacing out of the stored value", () => {
    expect(normalizeEmailList("  a@x.co.th  ")).toBe("a@x.co.th");
  });

  it("drops addresses it cannot parse, because the form refuses them before submission", () => {
    // The guard for this case is `hasInvalidEmail` at submit time; here the normaliser's job is
    // only to produce a sendable list from what it was given.
    expect(normalizeEmailList("a@x.co.th; nope")).toBe("a@x.co.th");
  });
});

describe("splitEmailList", () => {
  it("gives a reader one line per address", () => {
    expect(splitEmailList("a@x.co.th; b@y.co.th")).toEqual(["a@x.co.th", "b@y.co.th"]);
  });

  it("keeps an entry it does not recognise, because a reader must see what is stored", () => {
    expect(splitEmailList("a@x.co.th; nope")).toEqual(["a@x.co.th", "nope"]);
  });

  it("returns nothing for an empty value", () => {
    expect(splitEmailList("")).toEqual([]);
    expect(splitEmailList(undefined)).toEqual([]);
  });
});

describe("hasInvalidEmail", () => {
  it("is false for an empty value and for a clean list", () => {
    expect(hasInvalidEmail("")).toBe(false);
    expect(hasInvalidEmail("a@x.co.th; b@y.co.th")).toBe(false);
  });

  it("is true as soon as one entry is not an address", () => {
    expect(hasInvalidEmail("a@x.co.th; b@y")).toBe(true);
  });
});
