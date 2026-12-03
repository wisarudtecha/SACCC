// /src/cms/components/admin/system-configuration/area/import/areaImportI18nKeys.ts
/**
 * The Area import dialog's i18n keys, in a leaf module with no imports.
 *
 * They live here rather than in `areaImportConfig.ts` because the result panel needs
 * them and the config needs the panel (it is passed to `renderResult`). Keeping them
 * in the config made that a cycle, which `tsc` and the test suite both accept and the
 * browser does not: the panel read the constant before the config module had
 * initialised it and the dialog threw "Cannot access ... before initialization".
 *
 * Whole key strings, not `report.group.${key}` at the call site: a template literal is
 * invisible to every source scan, so a typo would render a dotted path inside the
 * success panel. Read by areaImportI18n.test.ts.
 */
export const AREA_IMPORT_DETAIL_GROUP_KEYS = {
  rows: "crud.area.import.report.group.rows",
  countries: "crud.area.import.report.group.countries",
  provinces: "crud.area.import.report.group.provinces",
  districts: "crud.area.import.report.group.districts"
} as const;
