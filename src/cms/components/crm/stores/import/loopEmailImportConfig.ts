// /src/cms/components/crm/stores/import/loopEmailImportConfig.ts
/**
 * The Loop Email half of Stores' bulk uploads: what is sent, and how the answer is
 * phrased.
 *
 * Same shared layer as the roster import (`@/core/components/import`), a different
 * endpoint and a different result: this one only fills in the TO/CC addresses of stores
 * that already exist, and reports how many rows matched nothing.
 *
 * ── The template ──────────────────────────────────────────────────────────────
 * `public/import/templates/LoopMail.csv` - six columns whose headers carry an embedded
 * newline and a TO/CC marker:
 *
 *   District ID | TO:01 Email - Store | CC:01 AGM - Email | CC:02 GPM - Email |
 *   CC:3 SFC - Email | CC:4 Operation HO - Email
 *
 * The TemplateUrl is served from `public/`, like the roster template.
 */
import { useMemo } from "react";
import type { ImportDialogDefinition } from "@/core/components/import/types";
import { resolveOptionalPublicAssetUrl } from "@/core/utils/importTemplate";
import { useTranslation } from "@/core/hooks/useTranslation";
import { useImportStoreLoopEmailFileMutation } from "@/cms/store/api/storeApi";
import { isLoopEmailImportConfigured } from "@/cms/utils/storeLoopEmailImportContract";
import { buildLoopEmailImportReport } from "@/cms/utils/storeLoopEmailImportResponse";
import { unwrapStoreImportPayload } from "@/cms/utils/storeImportPayload";
import {
  pickStoreImportSuccessMessage,
  resolveStoreImportErrorMessage
} from "@/cms/utils/storeImportMessages";
import { resolveApiMessage } from "@/cms/utils/apiResponse";
import type { StoreLoopEmailImportReport } from "@/cms/types/storeLoopEmailImport";
import LoopEmailImportResultPanel from "./LoopEmailImportResultPanel";

/**
 * Where the downloadable Loop Email template lives, relative to `public/`.
 *
 * The file is committed at public/import/templates/LoopMail.csv. Its header is the
 * original one byte for byte - including the `Oparetion` spelling and the embedded
 * newlines - because those header labels are what the backend maps, and "fixing" the
 * typo here would be a silent contract change. The data rows are terminated with a
 * semicolon-separated CC list, as the customer's own file has them.
 *
 * The file the customer handed over carried 2,492 rows of real staff mailboxes, which is
 * personal data and deliberately NOT in this repository - the committed template is the
 * header plus one fabricated row (a `loopEmailImportConfig.test.ts` case guards the
 * header).
 */
export const LOOP_EMAIL_IMPORT_TEMPLATE_PUBLIC_PATH = "import/templates/LoopMail.csv";

/** The template's URL, or `null` while no template is configured. */
export const getLoopEmailImportTemplateUrl = (): string | null =>
  resolveOptionalPublicAssetUrl(LOOP_EMAIL_IMPORT_TEMPLATE_PUBLIC_PATH);

/**
 * Everything the shared import dialog needs from Stores for the Loop Email import.
 *
 * A hook, not a constant, because `upload` closes over the RTK Query mutation.
 */
export const useLoopEmailImportDefinition =
  (): ImportDialogDefinition<StoreLoopEmailImportReport | null> => {
    const { t } = useTranslation();
    const [importLoopEmailFile, { reset: resetTransport }] =
      useImportStoreLoopEmailFileMutation();
    const templateUrl = useMemo(() => getLoopEmailImportTemplateUrl(), []);

    return useMemo(
      () => ({
        title: t("crud.store.loopEmailImport.title"),
        description: t("crud.store.loopEmailImport.description"),
        templateUrl,

        isConfigured: isLoopEmailImportConfigured(),
        notConfiguredMessage: t("common.file_import.error.not_configured"),

        upload: (file: File) => importLoopEmailFile({ file }).unwrap(),

        mapResult: (response: unknown) =>
          buildLoopEmailImportReport(unwrapStoreImportPayload(response)),

        // The shared sentence rule: the server's own wording when it says something, the
        // localized sentence when it only acknowledges "Success".
        getSuccessMessage: (response: unknown) =>
          pickStoreImportSuccessMessage(
            resolveApiMessage(response as Parameters<typeof resolveApiMessage>[0], ""),
            t("crud.store.loopEmailImport.success.message")
          ),
        successFallbackMessage: t("crud.store.loopEmailImport.success.message"),

        // Same failure chain as the roster import, in one shared place.
        getErrorMessage: (error: unknown) => resolveStoreImportErrorMessage(error),
        unknownErrorMessage: t("common.file_import.error.unknown"),

        onResetTransport: resetTransport,

        renderResult: LoopEmailImportResultPanel,

        // `rules` omitted: the shared default (.xlsx/.csv, 10 MB) applies here too.
      }),
      [importLoopEmailFile, resetTransport, t, templateUrl]
    );
  };
