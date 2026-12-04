// src/cms/components/admin/system-configuration/settings/settingsSectionAccess.test.ts
//
// Pins the three decisions the shell derives from ONE rule, because getting them out of
// step is how a locked section ends up blocking a Save the admin cannot fix:
//   visible in the nav  ·  editable (may block a Save)  ·  focusable
import { describe, it, expect } from "vitest";
import type { EntitlementFeature } from "@/core/types/entitlement";
import { canEditSection, sectionAccess, visibleSettingsSections } from "./settingsSectionAccess";

const SECTIONS = [
  { id: "map", feature: "entitlement.gis" as EntitlementFeature },
  { id: "assignment-rules", feature: "entitlement.cad" as EntitlementFeature },
  { id: "subscription" },
];

const holds =
  (...features: EntitlementFeature[]) =>
  (feature: EntitlementFeature) =>
    features.includes(feature);

describe("sectionAccess", () => {
  it("treats an ungated section as editable", () => {
    expect(sectionAccess(SECTIONS[2], holds())).toBe("editable");
  });

  it("locks a section whose feature the tenant does not hold", () => {
    expect(sectionAccess(SECTIONS[0], holds("entitlement.cad"))).toBe("locked");
  });

  it("unlocks a section whose feature the tenant holds", () => {
    expect(sectionAccess(SECTIONS[0], holds("entitlement.gis"))).toBe("editable");
  });
});

describe("visibleSettingsSections", () => {
  it("hides a locked section when upsells are off, so no tab opens an empty pane", () => {
    const visible = visibleSettingsSections(SECTIONS, holds(), false);

    expect(visible.map((section) => section.id)).toEqual(["subscription"]);
  });

  it("keeps a locked section when upsells are on, because the lock panel is the notice", () => {
    const visible = visibleSettingsSections(SECTIONS, holds(), true);

    expect(visible.map((section) => section.id)).toEqual([
      "map",
      "assignment-rules",
      "subscription",
    ]);
  });

  it("keeps a section the tenant holds in both flag states", () => {
    const hasGis = holds("entitlement.gis");

    expect(visibleSettingsSections(SECTIONS, hasGis, false).map((s) => s.id)).toEqual([
      "map",
      "subscription",
    ]);
    expect(visibleSettingsSections(SECTIONS, hasGis, true).map((s) => s.id)).toEqual([
      "map",
      "assignment-rules",
      "subscription",
    ]);
  });

  it("canEditSection is the complement of a lock, per section", () => {
    const hasCad = holds("entitlement.cad");

    expect(canEditSection(SECTIONS[0], hasCad)).toBe(false);
    expect(canEditSection(SECTIONS[1], hasCad)).toBe(true);
    expect(canEditSection(SECTIONS[2], hasCad)).toBe(true);
  });
});
