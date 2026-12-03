// The template download's URL join, shared by every importer.
//
// What is proved here is the part a deployed sub-path breaks: a template that
// resolves to "/crm/import/templates/x.csv" in one environment and
// "/import/templates/x.csv" in another must come from ONE configured value.
// A wrong join is invisible in local dev, where the base is always "/".
import { describe, expect, it } from "vitest";
import { resolveOptionalPublicAssetUrl, resolvePublicAssetUrl } from "./importTemplate";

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

describe("resolveOptionalPublicAssetUrl", () => {
  it("returns null when no template is configured, so the action can be hidden", () => {
    expect(resolveOptionalPublicAssetUrl("", "/")).toBeNull();
    expect(resolveOptionalPublicAssetUrl("   ", "/")).toBeNull();
    expect(resolveOptionalPublicAssetUrl(undefined, "/")).toBeNull();
    expect(resolveOptionalPublicAssetUrl(null, "/")).toBeNull();
  });

  it("builds the URL when a path is configured", () => {
    expect(resolveOptionalPublicAssetUrl("import/templates/area.csv", "/crm/")).toBe(
      "/crm/import/templates/area.csv"
    );
  });
});
