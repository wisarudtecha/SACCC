// Area's template wiring only.
//
// The URL join itself is shared and proved in @/core/utils/importTemplate.test.ts -
// what is left to guard here is that THIS module points at the template that is
// actually committed, and that it builds a same-origin public URL from it.
import { describe, expect, it } from "vitest";
import { AREA_IMPORT_TEMPLATE_PUBLIC_PATH, getAreaImportTemplateUrl } from "./areaImportConfig";

describe("getAreaImportTemplateUrl", () => {
  it("is configured to the committed template, not a placeholder", () => {
    expect(AREA_IMPORT_TEMPLATE_PUBLIC_PATH).toBe("import/templates/areaLists_with_IDs.csv");
  });

  it("builds a same-origin public URL", () => {
    expect(getAreaImportTemplateUrl()).toBe(
      `${import.meta.env.BASE_URL}${AREA_IMPORT_TEMPLATE_PUBLIC_PATH}`
    );
  });
});
