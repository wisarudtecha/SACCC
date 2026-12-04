// Reads the counts out of a real ImportStore response.
//
// The fixture below is the payload the backend actually answered with on 2026-12-04
// (GraphQL transport), reduced to the part `hybridBaseQuery` hands the caller. Every
// expectation here is about NOT inventing a number: an absent field must stay absent,
// a server-sent 0 must survive, and the two three-state fields (`dryRun`, `issues`)
// must keep "did not say" apart from "said none".
import { describe, expect, it } from "vitest";
import { buildStoreImportReport } from "./storeImportResponse";

/** `data` exactly as the server sent it (one row updated, nothing created). */
const REAL_PAYLOAD = {
  total: 1,
  created: 0,
  updated: 1,
  skipped: 0,
  failed: 0,
  areaMatched: 1,
  dryRun: false,
  issues: []
};

describe("buildStoreImportReport", () => {
  it("maps every count the real response carries", () => {
    expect(buildStoreImportReport(REAL_PAYLOAD)).toEqual({
      counts: {
        total: 1,
        created: 0,
        updated: 1,
        skipped: 0,
        failed: 0,
        areaMatched: 1
      },
      issuesCount: 0,
      dryRun: false
    });
  });

  it("keeps a 0 the server actually sent", () => {
    // `created: 0` is a measurement ("nothing was new"). Dropping it would leave the
    // tile empty and read as "the server did not say", which is a different fact.
    const report = buildStoreImportReport({ created: 0 });

    expect(report?.counts).toEqual({ created: 0 });
    expect("created" in (report?.counts ?? {})).toBe(true);
  });

  it("leaves a field the server did not send out of the result", () => {
    const report = buildStoreImportReport({ total: 7 });

    expect(report?.counts).toEqual({ total: 7 });
    expect(report?.counts.created).toBeUndefined();
    expect(report?.issuesCount).toBeNull();
    expect(report?.dryRun).toBeNull();
  });

  it("accepts numeric strings, which this BFF sends alongside status: \"0\"", () => {
    expect(buildStoreImportReport({ total: "3", created: "2" })?.counts).toEqual({
      total: 3,
      created: 2
    });
  });

  it("drops a value that is not a count instead of turning it into 0", () => {
    const report = buildStoreImportReport({
      total: "n/a",
      created: null,
      updated: "",
      skipped: Number.POSITIVE_INFINITY,
      failed: 4
    });

    expect(report?.counts).toEqual({ failed: 4 });
  });

  it("returns null rather than an empty report when nothing usable came back", () => {
    // The panel reads null as "state success generically"; a `{}` would render six
    // dashes that look like a failed read of a real result.
    expect(buildStoreImportReport(null)).toBeNull();
    expect(buildStoreImportReport(undefined)).toBeNull();
    expect(buildStoreImportReport("Success")).toBeNull();
    expect(buildStoreImportReport({})).toBeNull();
    expect(buildStoreImportReport({ somethingElse: 1 })).toBeNull();
  });

  it("keeps a missing dryRun as null, never false", () => {
    // false would present a simulation as a completed import; null lets the panel stay
    // silent about a flag the server did not send.
    expect(buildStoreImportReport({ total: 1 })?.dryRun).toBeNull();
    expect(buildStoreImportReport({ total: 1, dryRun: "true" })?.dryRun).toBeNull();
    expect(buildStoreImportReport({ total: 1, dryRun: true })?.dryRun).toBe(true);
  });

  it("tells 'no issues array' apart from 'an empty array'", () => {
    expect(buildStoreImportReport({ total: 1 })?.issuesCount).toBeNull();
    expect(buildStoreImportReport({ total: 1, issues: [] })?.issuesCount).toBe(0);
    expect(buildStoreImportReport({ total: 1, issues: [{}, {}] })?.issuesCount).toBe(2);
    // A non-array is not a report of zero issues either.
    expect(buildStoreImportReport({ total: 1, issues: "none" })?.issuesCount).toBeNull();
  });

  it("still reports a dry run that carried no counters", () => {
    // Otherwise the one thing the user MUST see - that nothing was written - would be
    // dropped along with the numbers.
    expect(buildStoreImportReport({ dryRun: true })).toEqual({
      counts: {},
      issuesCount: null,
      dryRun: true
    });
  });

  it("ignores fields it was not told to read", () => {
    const report = buildStoreImportReport({ ...REAL_PAYLOAD, orgId: "x", rowsParsed: 99 });

    expect(report?.counts).toEqual({
      total: 1,
      created: 0,
      updated: 1,
      skipped: 0,
      failed: 0,
      areaMatched: 1
    });
  });
});
