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
  mapAreaImportSummary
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
