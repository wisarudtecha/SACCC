// /src/cms/components/crm/stores/import/storeImportConfig.ts
/**
 * Stores' half of the shared import feature: what is sent, and how the answer is
 * phrased.
 *
 * The flow and the dialog itself live in `@/core/components/import`; this module
 * supplies the `ImportDialogDefinition` they run on. Nothing generic is
 * re-implemented here, and nothing in core knows what a store is.
 *
 * ── The result panel ──────────────────────────────────────────────────────────
 * `renderResult` is Stores' own `StoreImportResultPanel`, fed by
 * `buildStoreImportReport`. The counters come from a REAL ImportStore response
 * (2026-12-04): `total / created / updated / skipped / failed / areaMatched`, plus a
 * `dryRun` boolean and an `issues` array. `ApiResponse.data` is the JSON scalar, so no
 * schema could have described those names - they are taken from the response itself,
 * which is why nothing here is derived or renamed.
 */
import { useMemo } from "react";
import type { ImportDialogDefinition } from "@/core/components/import/types";
import { resolveOptionalPublicAssetUrl } from "@/core/utils/importTemplate";
import { useTranslation } from "@/core/hooks/useTranslation";
import { useImportStoreFileMutation } from "@/cms/store/api/storeApi";
import { isStoreImportConfigured } from "@/cms/utils/storeImportContract";
import { buildStoreImportReport } from "@/cms/utils/storeImportResponse";
import { unwrapStoreImportPayload } from "@/cms/utils/storeImportPayload";
import {
  pickStoreImportSuccessMessage,
  resolveStoreImportErrorMessage
} from "@/cms/utils/storeImportMessages";
import { resolveApiMessage } from "@/cms/utils/apiResponse";
import type { StoreImportReport } from "@/cms/types/storeImport";
import StoreImportResultPanel from "./StoreImportResultPanel";

/**
 * Where the downloadable import template lives, relative to `public/`.
 *
 * The file is committed at public/import/templates/StoreListTemplate.csv and carries
 * the import's 26-column header plus ONE fabricated example row (District ID, Location
 * Code, Store Name EN/TH, Email-Store, AGM ZONE, RD, AGM No./Name/Mail, GPM / GPM Mail,
 * Store Mgr Name / Tel., SFC Assignment / SFC / Mail / Tel., GO Date, Open, Address,
 * Store_Tel., Tel.2, Lat/Long, ZONE, Remark).
 *
 * The example row is invented on purpose. What the customer handed over was their own
 * roster - 2,491 rows of real store manager names, emails, mobile numbers and
 * addresses - which is personal data and is deliberately NOT in this repository. The
 * "Download template" action therefore gives a fillable template, not their data; a
 * `storeImportConfig.test.ts` case fails if real rows are added here.
 *
 * The path is relative to `public/` and must not start with "/": the leading slash
 * is added against the deployed base URL by the shared join, so a build served from
 * a sub-path keeps working.
 */
export const STORE_IMPORT_TEMPLATE_PUBLIC_PATH = "import/templates/StoreListTemplate.csv";

/**
 * The template's URL, or `null` while no template is configured.
 *
 * The join itself is shared (`@/core/utils/importTemplate`); this module only names
 * which file in `public/` is its template.
 */
export const getStoreImportTemplateUrl = (): string | null =>
  resolveOptionalPublicAssetUrl(STORE_IMPORT_TEMPLATE_PUBLIC_PATH);

/**
/**
 * Everything the shared import dialog needs from Stores.
 *
 * A hook, not a constant: `upload` has to close over the RTK Query mutation, which
 * only exists inside a component. Built the same way as
 * `useAreaImportDefinition`.
 */
export const useStoreImportDefinition = (): ImportDialogDefinition<StoreImportReport | null> => {
  const { t } = useTranslation();
  const [importStoreFile, { reset: resetTransport }] = useImportStoreFileMutation();
  // The path is a module constant, so the URL is computed once per mount rather than
  // on every render of the dialog.
  const templateUrl = useMemo(() => getStoreImportTemplateUrl(), []);

  return useMemo(
    () => ({
      title: t("crud.store.import.title"),
      description: t("crud.store.import.description"),
      templateUrl,

      isConfigured: isStoreImportConfigured(),
      notConfiguredMessage: t("common.file_import.error.not_configured"),

      upload: (file: File) => importStoreFile({ file }).unwrap(),

      // Two steps, each with its own reason: the first covers the transport difference
      // (GraphQL hands over the whole envelope, REST the bare payload), the second reads
      // the confirmed counters out of that payload and returns `null` when there are none
      // - which the panel renders as a plain success, never as zeros.
      mapResult: (response: unknown) =>
        buildStoreImportReport(unwrapStoreImportPayload(response)),

      // Success wording is the module's own: the shared layer must not pretend to know
      // what an ImportStore response means. The localized sentence is passed IN as the
      // fallback (not returned as null) because the hook would otherwise fall back to the
      // envelope's `msg` - which is the bare "Success" this call exists to replace.
      getSuccessMessage: (response: unknown) =>
        pickStoreImportSuccessMessage(
          resolveApiMessage(response as Parameters<typeof resolveApiMessage>[0], ""),
          t("crud.store.import.success.message")
        ),
      successFallbackMessage: t("crud.store.import.success.message"),

      // The whole failure chain (envelope msg before desc, then the shared helpers that
      // still cover `errors[]`) lives in @/cms/utils/storeImportMessages, so both store
      // uploads phrase a rejection the same way.
      getErrorMessage: (error: unknown) => resolveStoreImportErrorMessage(error),
      unknownErrorMessage: t("common.file_import.error.unknown"),

      onResetTransport: resetTransport,

      // Stores' panel, over the counters the real response carries. Its props are the
      // dialog's render props, so no adapter is needed.
      renderResult: StoreImportResultPanel,

      // `rules` is intentionally omitted: the shared default (.xlsx/.csv, 10 MB) is what
      // was agreed for this import, and a second copy of it here would be a place to
      // drift from.
    }),
    [importStoreFile, resetTransport, t, templateUrl]
  );
};
