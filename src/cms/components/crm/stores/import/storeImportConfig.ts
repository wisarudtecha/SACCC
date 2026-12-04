// /src/cms/components/crm/stores/import/storeImportConfig.ts
/**
 * Stores' half of the shared import feature: what is sent, and how the answer is
 * phrased.
 *
 * The flow and the dialog itself live in `@/core/components/import`; this module
 * supplies the `ImportDialogDefinition` they run on. Nothing generic is
 * re-implemented here, and nothing in core knows what a store is.
 *
 * ── Why there is no result panel ──────────────────────────────────────────────
 * `ImportStore` returns `ApiResponse { status msg data desc }` whose `data` is the
 * **JSON scalar** (confirmed by read-only introspection, 2026-12-04 - see
 * @/cms/utils/storeImportContract). No schema can name the fields inside it, and the
 * team has not supplied them, so `renderResult` is deliberately ABSENT: the dialog
 * then shows its own success block, which states only what is true for certain -
 * that the import finished. Inventing "storesCreated"/"rowsSkipped" counters would
 * put numbers on screen that nobody measured. When the owner supplies the real field
 * names, add a panel here and set `renderResult`; nothing else has to change.
 */
import { useMemo } from "react";
import type { ImportDialogDefinition } from "@/core/components/import/types";
import { readGraphQLErrorMessage } from "@/core/utils/apiResponseStatus";
import { resolveOptionalPublicAssetUrl } from "@/core/utils/importTemplate";
import { useTranslation } from "@/core/hooks/useTranslation";
import { useImportStoreFileMutation } from "@/cms/store/api/storeApi";
import { isStoreImportConfigured } from "@/cms/utils/storeImportContract";
import { resolveApiError, resolveApiMessage } from "@/cms/utils/apiResponse";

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
 * What a successful import hands to a result panel - the payload, not the envelope.
 *
 * `Record<string, unknown>` rather than a named interface on purpose: the shape is
 * genuinely unknown (JSON scalar), and a guessed interface would be a claim nobody
 * verified. It is `null` when the response carried no object at all.
 */
export type StoreImportPayload = Record<string, unknown> | null;

/**
 * Unwraps `data` from whichever shape the transport returned.
 *
 * GraphQL hands over the whole `{ status, msg, data, desc }` envelope; REST hands
 * over the bare payload (hybridBaseQuery's `normalizeToApiResponse` already unwrapped
 * it). `?? response` is what makes one expression cover both, and taking `data` when
 * it is absent simply yields the payload itself.
 */
export const unwrapStoreImportPayload = (response: unknown): StoreImportPayload => {
  const payload = (response as { data?: unknown } | null)?.data ?? response;

  return payload && typeof payload === "object"
    ? payload as Record<string, unknown>
    : null;
};

/**
 * A bare acknowledgement is not a sentence.
 *
 * The BFF's usual success answer is `msg: "Success"`. Printing that over a green
 * panel tells the user nothing, so it falls through to the module's own sentence.
 * The list is a guess about wording, not a verified contract - **OPEN QUESTION** for
 * the owner, recorded in docs/superpowers/plans/2026-12-04-store-import-adoption.md:
 * once a real ImportStore response is seen, replace this with whatever that response
 * actually says.
 */
const ACKNOWLEDGEMENT_MESSAGES = new Set(["success", "ok", "done", "completed", "finished"]);

/**
 * The success sentence, or `null` to let the shared chain decide.
 *
 * `null` (not "") matters: the hook reads a falsy return as "this module has no
 * wording" and falls back to the envelope's message and then to
 * `successFallbackMessage`. Returning "" would be the same value but reads like a
 * decision the module made.
 */
export const pickStoreImportSuccessMessage = (serverMessage: string): string | null => {
  const message = (serverMessage ?? "").trim();

  if (!message) {
    return null;
  }

  return ACKNOWLEDGEMENT_MESSAGES.has(message.toLowerCase()) ? null : message;
};

/**
 * Everything the shared import dialog needs from Stores.
 *
 * A hook, not a constant: `upload` has to close over the RTK Query mutation, which
 * only exists inside a component. Built the same way as
 * `useAreaImportDefinition`.
 */
export const useStoreImportDefinition = (): ImportDialogDefinition<StoreImportPayload> => {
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

      mapResult: (response: unknown) => unwrapStoreImportPayload(response),

      // Success wording is the module's own: the shared layer must not pretend to know
      // what an ImportStore response means.
      getSuccessMessage: (response: unknown) =>
        pickStoreImportSuccessMessage(
          resolveApiMessage(response as Parameters<typeof resolveApiMessage>[0], "")
        ),
      successFallbackMessage: t("crud.store.import.success.message"),

      // GraphQL rejections carry their wording in `errors[]`, which resolveApiError
      // does not read; without this the one actionable line (e.g. a wrong input-type
      // name, or "Cannot query field ImportStore" on a BFF that has not shipped it) is
      // replaced by the generic sentence.
      getErrorMessage: (error: unknown) =>
        resolveApiError(error) || readGraphQLErrorMessage(error) || null,
      unknownErrorMessage: t("common.file_import.error.unknown"),

      onResetTransport: resetTransport,

      // `rules` is intentionally omitted: the shared default (.xlsx/.csv, 10 MB) is what
      // was agreed for this import, and a second copy of it here would be a place to
      // drift from.
    }),
    [importStoreFile, resetTransport, t, templateUrl]
  );
};
