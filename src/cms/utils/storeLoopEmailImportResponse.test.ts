// Reads the counts and the refused rows out of a BulkUpdateStoreEmail response.
//
// The fixture is the response published in src/cms/mocks/storeCURL.sh for this
// operation, reduced to the part `hybridBaseQuery` hands the caller. The rules under
// test are the ones that keep the panel honest: an absent count stays absent, a
// server-sent 0 survives, and the issue list keeps "did not say" apart from "said none".
import { describe, expect, it } from "vitest";
import { buildLoopEmailImportReport } from "./storeLoopEmailImportResponse";

/** `data` exactly as the mock documents it: 2,492 rows, 121 unmatched districts. */
const REAL_PAYLOAD = {
  total: 2492,
  updated: 2371,
  notFound: 121,
  failed: 0,
  dryRun: false,
  issues: [
    {
      row: 2264,
      distId: "110035",
      status: "notFound",
      error: "no existing store with this District ID"
    },
    {
      row: 2271,
      distId: "110159",
      status: "notFound",
      error: "no existing store with this District ID"
    }
  ]
};

describe("buildLoopEmailImportReport", () => {
  it("maps every count and every issue the real response carries", () => {
    expect(buildLoopEmailImportReport(REAL_PAYLOAD)).toEqual({
      counts: { total: 2492, updated: 2371, notFound: 121, failed: 0 },
      issues: [
        {
          row: 2264,
          distId: "110035",
          status: "notFound",
          error: "no existing store with this District ID"
        },
        {
          row: 2271,
          distId: "110159",
          status: "notFound",
          error: "no existing store with this District ID"
        }
      ],
      dryRun: false
    });
  });

  it("keeps notFound apart from failed", () => {
    // "there is no store with that district" is a missing target, not a broken row, and
    // the two are fixed by different people.
    const report = buildLoopEmailImportReport({ notFound: 121, failed: 0 });

    expect(report?.counts.notFound).toBe(121);
    expect(report?.counts.failed).toBe(0);
  });

  it("keeps a 0 the server sent and leaves out a count it did not", () => {
    const report = buildLoopEmailImportReport({ total: 10, updated: 10 });

    expect(report?.counts).toEqual({ total: 10, updated: 10 });
    expect(report?.counts.notFound).toBeUndefined();
    expect(report?.counts.failed).toBeUndefined();
  });

  it("accepts numeric strings", () => {
    expect(buildLoopEmailImportReport({ total: "3", updated: "2" })?.counts).toEqual({
      total: 3,
      updated: 2
    });
  });

  it("drops a value that is not a count instead of turning it into 0", () => {
    const report = buildLoopEmailImportReport({
      total: "n/a",
      updated: null,
      notFound: "",
      failed: Number.POSITIVE_INFINITY
    });

    expect(report).toBeNull();
  });

  it("returns null rather than an empty report when nothing usable came back", () => {
    expect(buildLoopEmailImportReport(null)).toBeNull();
    expect(buildLoopEmailImportReport(undefined)).toBeNull();
    expect(buildLoopEmailImportReport("Success")).toBeNull();
    expect(buildLoopEmailImportReport({})).toBeNull();
  });

  it("keeps a missing dryRun as null, never false", () => {
    expect(buildLoopEmailImportReport({ total: 1 })?.dryRun).toBeNull();
    expect(buildLoopEmailImportReport({ total: 1, dryRun: "true" })?.dryRun).toBeNull();
    expect(buildLoopEmailImportReport({ total: 1, dryRun: true })?.dryRun).toBe(true);
  });

  it("tells 'no issues array' apart from 'an empty array'", () => {
    expect(buildLoopEmailImportReport({ total: 1 })?.issues).toBeNull();
    expect(buildLoopEmailImportReport({ total: 1, issues: [] })?.issues).toEqual([]);
    expect(buildLoopEmailImportReport({ total: 1, issues: "none" })?.issues).toBeNull();
  });

  it("keeps an issue that names only a row, and drops one with nothing usable", () => {
    const report = buildLoopEmailImportReport({
      total: 2,
      issues: [
        { row: 5 },
        { distId: "110035" },
        { error: "bad row" },
        {},
        null,
        "not an object",
        { row: "n/a", distId: "   " }
      ]
    });

    expect(report?.issues).toEqual([
      { row: 5 },
      { distId: "110035" },
      { error: "bad row" }
    ]);
  });

  it("ignores a row number that is not a usable integer", () => {
    const report = buildLoopEmailImportReport({
      total: 1,
      issues: [
        { row: 1.5, error: "fractional" },
        { row: -3, error: "negative" },
        { row: "7", error: "numeric string" }
      ]
    });

    expect(report?.issues).toEqual([
      { error: "fractional" },
      { error: "negative" },
      { row: 7, error: "numeric string" }
    ]);
  });

  it("still reports a dry run that carried no counters", () => {
    expect(buildLoopEmailImportReport({ dryRun: true })).toEqual({
      counts: {},
      issues: null,
      dryRun: true
    });
  });

  it("ignores fields it was not told to read", () => {
    const report = buildLoopEmailImportReport({ ...REAL_PAYLOAD, created: 9, areaMatched: 4 });

    expect(report?.counts).toEqual({ total: 2492, updated: 2371, notFound: 121, failed: 0 });
  });
});
