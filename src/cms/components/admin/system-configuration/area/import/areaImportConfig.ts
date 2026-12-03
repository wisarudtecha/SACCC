// /src/cms/components/admin/system-configuration/area/import/areaImportConfig.ts
/**
 * Area's half of the import feature: what is sent, and how the answer is phrased.
 *
 * The flow itself (file checks, upload states, messages plumbing) lives in
 * `@/core/components/import/useFileImport`; this module supplies the
 * `ImportDefinition` it runs on. Nothing here is re-implemented in core, and
 * nothing in core knows what an Area counter is.
 */
import { useMemo } from "react";
import type { ImportDefinition } from "@/core/types/import";
import { readGraphQLErrorMessage } from "@/core/utils/apiResponseStatus";
import { resolveOptionalPublicAssetUrl } from "@/core/utils/importTemplate";
import { useTranslation } from "@/core/hooks/useTranslation";
import { isAreaImportConfigured, useImportAreaFileMutation } from "@/cms/store/api/area";
import { resolveApiError, resolveApiMessage } from "@/cms/utils/apiResponse";
import { buildAreaImportReport, pickAreaImportSuccessMessage } from "@/cms/utils/areaImportResponse";
import type { AreaImportReport } from "@/cms/types/areaImport";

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

/**
 * Everything the shared import flow needs from Area.
 *
 * A hook, not a constant: `upload` has to close over the RTK Query mutation, which
 * only exists inside a component. The result type is the report the panel renders,
 * so the dialog never handles a raw wire payload.
 *
 * `mapResult` unwraps `data` itself because the two transports disagree: GraphQL
 * hands over the whole `{ status, msg, data, desc }` envelope, REST hands over the
 * bare payload. The adapter ignores keys it was not told to read, so passing the
 * wrong one is harmless rather than wrong.
 */
export const useAreaImportDefinition = (): ImportDefinition<AreaImportReport | null> => {
  const { t } = useTranslation();
  const [importAreaFile, { reset: resetTransport }] = useImportAreaFileMutation();

  return useMemo(
    () => ({
      isConfigured: isAreaImportConfigured(),
      notConfiguredMessage: t("crud.area.import.error.not_configured"),

      upload: (file: File) => importAreaFile({ file }).unwrap(),

      mapResult: (response: unknown) => {
        const payload = (response as { data?: unknown } | null)?.data ?? response;
        return buildAreaImportReport(payload);
      },

      // The server answers a successful import with `msg: "Success"`, which is an
      // acknowledgement rather than a sentence - see pickAreaImportSuccessMessage.
      getSuccessMessage: (response: unknown) =>
        pickAreaImportSuccessMessage(
          resolveApiMessage(response as Parameters<typeof resolveApiMessage>[0], ""),
          t("crud.area.import.success.message")
        ),
      successFallbackMessage: t("crud.area.import.success.message"),

      // GraphQL rejections carry their wording in `errors[]`, which resolveApiError
      // does not read; without this the one actionable line is replaced by the
      // generic sentence (it is how a wrong input-type name becomes visible).
      getErrorMessage: (error: unknown) =>
        resolveApiError(error) || readGraphQLErrorMessage(error) || null,
      unknownErrorMessage: t("crud.area.import.error.unknown"),

      onResetTransport: resetTransport
    }),
    [importAreaFile, resetTransport, t]
  );
};
