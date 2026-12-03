// The template download's URL join.
//
// What is proved here is the part a deployed sub-path breaks: a template that
// resolves to "/crm/import/templates/x.csv" in one environment and
// "/import/templates/x.csv" in another must come from ONE configured value.
// A wrong join is invisible in local dev, where the base is always "/".
import { describe, expect, it } from "vitest";
import {
  AREA_IMPORT_TEMPLATE_PUBLIC_PATH,
  getAreaImportTemplateUrl,
  resolvePublicAssetUrl
} from "./areaImportConfig";

describe("resolvePublicAssetUrl", () => {
  it("joins a public-relative path onto the root base", () => {
    expect(resolvePublicAssetUrl("import/templates/area.csv", "/")).toBe(
      "/import/templates/area.csv"
    );
  });

  it("keeps the deployed sub-path", () => {
    expect(resolvePublicAssetUrl("import/templates/area.csv", "/crm/")).toBe(
      "/crm/import/templates/area.csv"
    );
  });

  it("adds the missing separator rather than requiring it", () => {
    expect(resolvePublicAssetUrl("import/templates/area.csv", "/crm")).toBe(
      "/crm/import/templates/area.csv"
    );
  });

  it("never produces a double slash from a leading path slash", () => {
    expect(resolvePublicAssetUrl("/import/templates/area.csv", "/crm/")).toBe(
      "/crm/import/templates/area.csv"
    );
  });

  it("treats an empty base as the root", () => {
    expect(resolvePublicAssetUrl("import/templates/area.csv", "")).toBe(
      "/import/templates/area.csv"
    );
  });
});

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
