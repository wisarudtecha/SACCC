// /src/cms/components/admin/system-configuration/area/import/areaImportConfig.ts
/**
 * Configuration for the Area Management import that is not part of the API
 * contract (the endpoint and its GraphQL names live in `@/cms/utils/areaImportContract`).
 *
 * The module-agnostic half of this file - the template URL join - moved to
 * `@/core/utils/importTemplate` when the import UI was extracted, so `core` can
 * build the same URL without importing anything from here.
 */
import { resolveOptionalPublicAssetUrl } from "@/core/utils/importTemplate";

/**
 * Heading keys for the collapsed detail sections of the result panel.
 *
 * Whole key strings, not `report.group.${key}` at the call site: a template literal
 * is invisible to every source scan, so a typo would render a dotted path inside
 * the success panel. Kept in this React-free module so areaImportI18n.test.ts can
 * assert every one of them against the real catalogs.
 */
export const AREA_IMPORT_DETAIL_GROUP_KEYS = {
  rows: "crud.area.import.report.group.rows",
  countries: "crud.area.import.report.group.countries",
  provinces: "crud.area.import.report.group.provinces",
  districts: "crud.area.import.report.group.districts"
} as const;

/**
 * Where the downloadable import template lives, relative to `public/`.
 *
 * The file is committed at public/import/templates/areaLists_with_IDs.csv - the
 * same template the area data was built from, with the column order the import
 * expects (Country ID / Country Name / Province ID / Province Name / District ID /
 * District Name, TH + EN).
 *
 * The path is relative to `public/` and must not start with "/": the leading slash
 * is added against the deployed base URL by getAreaImportTemplateUrl, so a build
 * served from a sub-path keeps working.
 */
export const AREA_IMPORT_TEMPLATE_PUBLIC_PATH = "import/templates/areaLists_with_IDs.csv";

/**
 * The template's URL, or `null` while no template is configured.
 *
 * The join itself is shared (`@/core/utils/importTemplate`); this module only names
 * which file in `public/` is its template.
 */
export const getAreaImportTemplateUrl = (): string | null =>
  resolveOptionalPublicAssetUrl(AREA_IMPORT_TEMPLATE_PUBLIC_PATH);
