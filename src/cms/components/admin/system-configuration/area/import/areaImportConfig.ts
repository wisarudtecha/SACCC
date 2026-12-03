// /src/cms/components/admin/system-configuration/area/import/areaImportConfig.ts
/**
 * Area's half of the import feature: what is sent, and how the answer is phrased.
 *
 * The flow and the dialog itself live in `@/core/components/import`; this module
 * supplies the `ImportDialogDefinition` they run on. Nothing generic is
 * re-implemented here, and nothing in core knows what an Area counter is.
 */
import { useMemo } from "react";
import type { ImportDialogDefinition } from "@/core/components/import/types";
import { readGraphQLErrorMessage } from "@/core/utils/apiResponseStatus";
import { resolveOptionalPublicAssetUrl } from "@/core/utils/importTemplate";
import { useTranslation } from "@/core/hooks/useTranslation";
import { isAreaImportConfigured, useImportAreaFileMutation } from "@/cms/store/api/area";
import { resolveApiError, resolveApiMessage } from "@/cms/utils/apiResponse";
import { buildAreaImportReport, pickAreaImportSuccessMessage } from "@/cms/utils/areaImportResponse";
import type { AreaImportReport } from "@/cms/types/areaImport";
import AreaImportResultPanel from "./AreaImportResultPanel";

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
 * Everything the shared import dialog needs from Area.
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
export const useAreaImportDefinition = (): ImportDialogDefinition<AreaImportReport | null> => {
  const { t } = useTranslation();
  const [importAreaFile, { reset: resetTransport }] = useImportAreaFileMutation();
  // The path is a module constant, so the URL is computed once per mount rather
  // than on every render of the dialog.
  const templateUrl = useMemo(() => getAreaImportTemplateUrl(), []);

  return useMemo(
    () => ({
      title: t("crud.area.import.title"),
      description: t("crud.area.import.description"),
      templateUrl,

      isConfigured: isAreaImportConfigured(),
      notConfiguredMessage: t("common.file_import.error.not_configured"),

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
      unknownErrorMessage: t("common.file_import.error.unknown"),

      onResetTransport: resetTransport,

      // The panel is Area's: core knows nothing about rows, countries or dry runs.
      // Its props are the dialog's render props, so no adapter is needed.
      renderResult: AreaImportResultPanel
    }),
    [importAreaFile, resetTransport, t, templateUrl]
  );
};
