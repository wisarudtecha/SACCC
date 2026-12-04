// Which Organization Settings sections a tenant may actually use.
//
// Two gates answer different questions on this page. RBAC decides whether the USER may
// open the page at all (`organization_settings.manage`); entitlement decides which
// sections of it the TENANT bought:
//
//   map                → entitlement.gis   (map SDK / routing providers)
//   assignment-rules   → entitlement.cad   (the routing + allocation rules CAD executes)
//   subscription       → ungated (it is the page that reports the entitlement set)
//
// A locked section is not merely hidden. The page shell must also stop VALIDATING it
// (an error there can never be fixed by this tenant) and stop FOCUSING its tab (the tab
// may not be rendered at all) — otherwise Save looks inert on a form nobody can see.
// Keeping the rule here, pure and in one place, is what keeps those decisions in step.
import type { EntitlementFeature } from "@/core/types/entitlement";

/** The minimum a section must expose to be gated. */
export interface GatedSection {
  id: string;
  /** Undefined = the section is not sold separately. */
  feature?: EntitlementFeature;
}

export type SectionAccess = "editable" | "locked";

export function sectionAccess(
  section: GatedSection,
  hasFeature: (feature: EntitlementFeature) => boolean
): SectionAccess {
  if (!section.feature) {
    return "editable";
  }
  return hasFeature(section.feature) ? "editable" : "locked";
}

/** True when the form may be shown AND its errors may block a Save. */
export function canEditSection(
  section: GatedSection,
  hasFeature: (feature: EntitlementFeature) => boolean
): boolean {
  return sectionAccess(section, hasFeature) === "editable";
}

/**
 * The sections to put in the nav.
 *
 * A locked section stays visible only when the deployment announces upsells
 * (`VITE_SHOW_ENTITLEMENT_UPSELL`): then its tab shows the lock panel, which is the
 * notice. With the flag off, the tab would open an EMPTY pane — that reads as a broken
 * page, not as a hidden feature — so it is dropped, exactly like the sidebar entries
 * `hideLockedNavItems` drops.
 */
export function visibleSettingsSections<T extends GatedSection>(
  sections: readonly T[],
  hasFeature: (feature: EntitlementFeature) => boolean,
  upsellEnabled: boolean
): T[] {
  return sections.filter(
    (section) => canEditSection(section, hasFeature) || upsellEnabled
  );
}
