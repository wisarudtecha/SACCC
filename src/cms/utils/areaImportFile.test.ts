// The import dialog's file gate, proved without a DOM.
//
// The rules pinned here are the ones that are invisible when wrong:
// - an .xls (or any other extension) is refused even when it declares a
//   spreadsheet MIME type, because the backend parses a different format;
// - an empty file is refused before anything else, since "0 bytes" is not a file
//   the backend could import;
// - an empty `File.type` is accepted: browsers report the OS file association for
//   .csv and it is routinely blank, so rejecting it would refuse real CSV files;
// - the size limit is inclusive at exactly the limit and refuses one byte past it.
import { describe, expect, it } from "vitest";
import type { AreaImportFileRules } from "@/cms/types/areaImport";
import {
  AREA_IMPORT_FILE_RULES,
  getFileExtension,
  validateAreaImportFile
} from "./areaImportFile";

const file = (
  name: string,
  options: { size?: number; type?: string } = {}
): Pick<File, "name" | "size" | "type"> => ({
  name,
  // Comfortably under the 1024-byte limit the local `rules` below use, so a
  // test that is not about size never trips it.
  size: options.size ?? 512,
  type: options.type ?? ""
});

const rules: AreaImportFileRules = {
  extensions: [".xlsx", ".csv"],
  mimeTypes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/csv"],
  maxSizeBytes: 1024
};

describe("getFileExtension", () => {
  it("returns the lower-case extension", () => {
    expect(getFileExtension("Area.XLSX")).toBe(".xlsx");
    expect(getFileExtension("areas.q1.csv")).toBe(".csv");
  });

  it("returns an empty string when there is no extension", () => {
    expect(getFileExtension("areas")).toBe("");
    expect(getFileExtension(".env")).toBe("");
    expect(getFileExtension("trailing.")).toBe("");
  });
});

describe("validateAreaImportFile", () => {
  it("accepts a .csv whose type the browser did not report", () => {
    expect(validateAreaImportFile(file("areas.csv"), rules)).toEqual({ valid: true });
  });

  it("refuses an empty file before looking at its name", () => {
    expect(validateAreaImportFile(file("areas.csv", { size: 0 }), rules)).toEqual({
      valid: false,
      code: "empty"
    });
  });

  it("refuses an unsupported extension even with a spreadsheet MIME type", () => {
    expect(
      validateAreaImportFile(file("areas.xls", { type: "application/vnd.ms-excel" }), rules)
    ).toEqual({ valid: false, code: "extension" });
  });

  it("accepts the extension regardless of case", () => {
    expect(validateAreaImportFile(file("AREAS.CSV"), rules)).toEqual({ valid: true });
  });

  it("refuses a declared type that is clearly not a spreadsheet", () => {
    expect(validateAreaImportFile(file("areas.csv", { type: "image/png" }), rules)).toEqual({
      valid: false,
      code: "mime"
    });
  });

  it("accepts a file exactly at the size limit and refuses one byte past it", () => {
    expect(validateAreaImportFile(file("areas.csv", { size: 1024 }), rules)).toEqual({ valid: true });
    expect(validateAreaImportFile(file("areas.csv", { size: 1025 }), rules)).toEqual({
      valid: false,
      code: "size"
    });
  });

  it("uses the shipped rules by default: .xlsx and .csv are allowed", () => {
    const size = AREA_IMPORT_FILE_RULES.maxSizeBytes;
    expect(validateAreaImportFile(file("areas.xlsx", { size }))).toEqual({ valid: true });
    expect(validateAreaImportFile(file("areas.csv", { size }))).toEqual({ valid: true });
    // .txt is out on its extension alone - the MIME rule never runs for it.
    expect(validateAreaImportFile(file("areas.txt", { size }))).toEqual({
      valid: false,
      code: "extension"
    });
  });
});
