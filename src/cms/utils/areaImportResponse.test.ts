// The Import summary adapter. The behaviour that matters is what it does with a
// payload it cannot fully understand:
// - with no field map configured it returns null, so the dialog states a plain
//   success instead of inventing counts;
// - a field the server omitted stays out of the result - it never becomes 0;
// - a value that is not a number is dropped, not coerced;
// - numeric strings are read, because this BFF sends counts as strings.
import { describe, expect, it } from "vitest";
import type { AreaImportSummaryFieldMap } from "@/cms/types/areaImport";
import { AREA_IMPORT_SUMMARY_FIELDS, mapAreaImportSummary } from "./areaImportResponse";

const fields: AreaImportSummaryFieldMap = {
  total: "totalRows",
  created: "createdCount",
  updated: "updatedCount"
};

describe("mapAreaImportSummary", () => {
  it("returns null while no contract is configured", () => {
    expect(AREA_IMPORT_SUMMARY_FIELDS).toEqual({});
    expect(mapAreaImportSummary({ totalRows: 10, createdCount: 9 })).toBeNull();
  });

  it("returns null for a payload that is not an object", () => {
    expect(mapAreaImportSummary(null, fields)).toBeNull();
    expect(mapAreaImportSummary("ok", fields)).toBeNull();
    expect(mapAreaImportSummary([], fields)).toBeNull();
  });

  it("reads only the configured fields and keeps the configured names", () => {
    expect(
      mapAreaImportSummary(
        { totalRows: 12, createdCount: 10, updatedCount: 2, failed: 5 },
        fields
      )
    ).toEqual({ total: 12, created: 10, updated: 2 });
  });

  it("leaves an omitted field out rather than defaulting it to 0", () => {
    const summary = mapAreaImportSummary({ totalRows: 12 }, fields);

    expect(summary).toEqual({ total: 12 });
    expect(summary).not.toHaveProperty("created");
  });

  it("drops values that are not numbers", () => {
    expect(
      mapAreaImportSummary(
        { totalRows: "n/a", createdCount: null, updatedCount: "" },
        fields
      )
    ).toBeNull();
  });

  it("reads numeric strings and rejects non-finite numbers", () => {
    expect(
      mapAreaImportSummary({ totalRows: "7", createdCount: 3.5, updatedCount: Infinity }, fields)
    ).toEqual({ total: 7, created: 3.5 });
  });
});
