// The Import summary adapter, pinned to the response a real import returns.
//
// The behaviour that matters is what it does with a payload it cannot fully
// understand:
// - a field the server omitted stays out of the result - it never becomes 0;
// - a value that is not a number is dropped, not coerced;
// - numeric strings are read, because this BFF sends some counts as strings;
// - a non-boolean like `dryRun` is never rendered as a count.
//
// The first test is the contract itself: one real 1-row import that was skipped
// at every level, copied verbatim from the dialog's actual GraphQL response.
import { describe, expect, it } from "vitest";
import type { AreaImportSummaryFieldMap } from "@/cms/types/areaImport";
import {
  AREA_IMPORT_SUMMARY_FIELDS,
  AREA_IMPORT_SUMMARY_FIELD_ORDER,
  buildAreaImportReport,
  deriveAreaImportRowTotals,
  mapAreaImportSummary,
  pickAreaImportSuccessMessage
} from "./areaImportResponse";

/** The `data` block of a real ImportArea response (2026-12-03). */
const REAL_IMPORT_DATA = {
  countriesCreated: 0,
  countriesSkipped: 1,
  districtsCreated: 0,
  districtsSkipped: 1,
  dryRun: false,
  provincesCreated: 0,
  provincesSkipped: 1,
  rowsParsed: 1,
  rowsSkippedBadDist: 0,
  rowsSkippedDupDist: 0
};

describe("mapAreaImportSummary", () => {
  it("maps a real ImportArea payload, keeping every count the server sent", () => {
    expect(mapAreaImportSummary(REAL_IMPORT_DATA)).toEqual({
      rowsParsed: 1,
      countriesCreated: 0,
      countriesSkipped: 1,
      provincesCreated: 0,
      provincesSkipped: 1,
      districtsCreated: 0,
      districtsSkipped: 1,
      rowsSkippedBadDist: 0,
      rowsSkippedDupDist: 0
    });
  });

  it("never renders a non-count as a count", () => {
    const summary = mapAreaImportSummary(REAL_IMPORT_DATA);

    expect(summary).not.toHaveProperty("dryRun");
  });

  it("declares a wire name for every field it renders, in a stable order", () => {
    expect(Object.keys(AREA_IMPORT_SUMMARY_FIELDS).sort()).toEqual(
      [...AREA_IMPORT_SUMMARY_FIELD_ORDER].sort()
    );
    expect(new Set(AREA_IMPORT_SUMMARY_FIELD_ORDER).size).toBe(
      AREA_IMPORT_SUMMARY_FIELD_ORDER.length
    );
  });

  it("returns null for a payload that is not an object", () => {
    expect(mapAreaImportSummary(null)).toBeNull();
    expect(mapAreaImportSummary(undefined)).toBeNull();
    expect(mapAreaImportSummary("ok")).toBeNull();
    expect(mapAreaImportSummary([])).toBeNull();
  });

  const fields: AreaImportSummaryFieldMap = {
    rowsParsed: "totalRows",
    countriesCreated: "createdCount"
  };

  it("reads only the configured fields and keeps the configured names", () => {
    expect(
      mapAreaImportSummary(
        { totalRows: 12, createdCount: 10, provincesSkipped: 2, dryRun: true },
        fields
      )
    ).toEqual({ rowsParsed: 12, countriesCreated: 10 });
  });

  it("leaves an omitted field out rather than defaulting it to 0", () => {
    const summary = mapAreaImportSummary({ totalRows: 12 }, fields);

    expect(summary).toEqual({ rowsParsed: 12 });
    expect(summary).not.toHaveProperty("countriesCreated");
  });

  it("drops values that are not numbers", () => {
    expect(
      mapAreaImportSummary({ totalRows: "n/a", createdCount: null }, fields)
    ).toBeNull();
    expect(mapAreaImportSummary({ totalRows: "" }, fields)).toBeNull();
  });

  it("reads numeric strings and rejects non-finite numbers", () => {
    expect(
      mapAreaImportSummary({ totalRows: "7", createdCount: Infinity }, fields)
    ).toEqual({ rowsParsed: 7 });
  });
});

// The row totals the panel leads with, and the dry-run flag that decides whether
// they describe a real write. Both are derived, so what matters is that a partial
// input never produces a confident-looking number.
describe("deriveAreaImportRowTotals", () => {
  it("maps districts to rows and sums both skip reasons into failed", () => {
    expect(
      deriveAreaImportRowTotals({
        rowsParsed: 2492,
        districtsCreated: 248,
        districtsSkipped: 30,
        rowsSkippedBadDist: 18,
        rowsSkippedDupDist: 12
      })
    ).toEqual({ created: 248, existing: 30, failed: 30, succeeded: 278, parsed: 2492 });
  });

  it("counts a row whose district already existed as succeeded, not failed", () => {
    const rows = deriveAreaImportRowTotals({ districtsCreated: 0, districtsSkipped: 1 });

    expect(rows.existing).toBe(1);
    expect(rows.succeeded).toBe(1);
    expect(rows).not.toHaveProperty("failed");
  });

  it("refuses a partial sum rather than reporting a smaller failure count", () => {
    expect(
      deriveAreaImportRowTotals({ rowsSkippedBadDist: 18 })
    ).not.toHaveProperty("failed");
  });

  it("leaves created/existing out when the server did not report them", () => {
    const rows = deriveAreaImportRowTotals({ rowsParsed: 10 });

    expect(rows).toEqual({ failed: undefined, succeeded: undefined, parsed: 10, created: undefined, existing: undefined });
    expect(rows).not.toHaveProperty("succeeded");
  });

  it("never derives a total from the country or province counters", () => {
    // One country is shared by many rows; adding it would multiply the total.
    const rows = deriveAreaImportRowTotals({ countriesCreated: 5, provincesCreated: 9 });

    expect(rows).toEqual({ created: undefined, existing: undefined, failed: undefined, succeeded: undefined, parsed: undefined });
  });
});

describe("buildAreaImportReport", () => {
  it("keeps the raw counts alongside the derived rows", () => {
    const report = buildAreaImportReport(REAL_IMPORT_DATA);

    expect(report?.counts).toEqual(expect.objectContaining({ rowsParsed: 1, districtsCreated: 0 }));
    expect(report?.rows).toEqual({
      created: 0,
      existing: 1,
      failed: 0,
      succeeded: 1,
      parsed: 1
    });
    expect(report?.dryRun).toBe(false);
  });

  it("keeps a missing dry-run flag as unknown, never as false", () => {
    const report = buildAreaImportReport({ rowsParsed: 5 });

    expect(report?.dryRun).toBeNull();
  });

  it("reports a simulation as a simulation", () => {
    expect(buildAreaImportReport({ ...REAL_IMPORT_DATA, dryRun: true })?.dryRun).toBe(true);
  });

  it("returns null when the response carried nothing usable", () => {
    expect(buildAreaImportReport({})).toBeNull();
    expect(buildAreaImportReport({ unrelated: 1 })).toBeNull();
    expect(buildAreaImportReport(null)).toBeNull();
  });
});

describe("pickAreaImportSuccessMessage", () => {
  it("replaces a bare acknowledgement with the dialog's own sentence", () => {
    expect(pickAreaImportSuccessMessage("Success", "the file was imported")).toBe(
      "the file was imported"
    );
    expect(pickAreaImportSuccessMessage("  OK  ", "the file was imported")).toBe(
      "the file was imported"
    );
  });

  it("keeps a server message that actually says something", () => {
    expect(
      pickAreaImportSuccessMessage("นำเข้าข้อมูลพื้นที่สำเร็จ", "the file was imported")
    ).toBe("นำเข้าข้อมูลพื้นที่สำเร็จ");
    expect(pickAreaImportSuccessMessage("Imported 2492 rows", "x")).toBe("Imported 2492 rows");
  });

  it("falls back when the server said nothing", () => {
    expect(pickAreaImportSuccessMessage("", "the file was imported")).toBe(
      "the file was imported"
    );
  });
});
