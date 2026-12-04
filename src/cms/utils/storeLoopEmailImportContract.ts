// /src/cms/utils/storeLoopEmailImportContract.ts
/**
 * The BulkUpdateStoreEmail (Loop Email import) wire contract, declared once.
 *
 * Same arrangement as `storeImportContract.ts`, and for the same reason: the REST
 * endpoint and the GraphQL mapping must agree on the url CHARACTER FOR CHARACTER
 * (`matchUrl` in `core/utils/gqlMapper.ts` looks a request up by it), and importing one
 * from the other would close the cycle
 * `storeApi -> baseApi -> hybridBaseQuery -> gqlMapper -> storeQueries -> storeApi`.
 *
 * ── Where these values come from ──────────────────────────────────────────────
 * `src/cms/mocks/storeCURL.sh` (the BulkUpdateStoreEmail entry), CONFIRMED on
 * 2026-12-04 by read-only GraphQL introspection of `cc-bff-stg.one-sky.ai`:
 *
 *   StoreMutation.BulkUpdateStoreEmail(input: BulkUpdateStoreEmailInput!) -> ApiResponse
 *   BulkUpdateStoreEmailInput { file: Upload! }
 *   ApiResponse { status: String  msg: String  data: JSON  desc: String }
 *
 * Note `file: Upload!` here versus the plain field on ImportStoreInput - both arrive as
 * a multipart part either way, because `containsFile` selects the multipart transport
 * from the VARIABLES, not from the schema's spelling.
 *
 * ── Not the same operation as ImportStore ─────────────────────────────────────
 * This one only writes the Loop Email addresses of stores that already exist. It never
 * creates a store: a row whose District ID has no store is reported as `notFound`
 * (121 of them in the sample response), which is why the panel shows that figure
 * separately instead of folding it into "skipped".
 */

/**
 * REST path of the Loop Email import, relative to API_CONFIG.BASE_URL.
 *
 * `/store/bulk_update_email` per storeCURL.sh - not `/store/bulk_import`, which is the
 * roster import (`storeImportContract.ts`). The two differ by one segment and do
 * completely different things.
 */
export const LOOP_EMAIL_IMPORT_ENDPOINT = "/store/bulk_update_email";

/** The multipart field the BFF reads the uploaded file from (`{ file: Upload! }`). */
export const LOOP_EMAIL_IMPORT_FILE_FIELD = "file";

/** GraphQL root type that holds the mutation. */
export const LOOP_EMAIL_IMPORT_GQL_ROOT = "Store";

/** GraphQL mutation name - `mutation BulkUpdateStoreEmail`, confirmed by introspection. */
export const LOOP_EMAIL_IMPORT_GQL_OPERATION = "BulkUpdateStoreEmail";

/** The mutation's input type, exactly as the schema spells it (with "!"). */
export const LOOP_EMAIL_IMPORT_GQL_INPUT_TYPE = "BulkUpdateStoreEmailInput!";

/** Enough of the contract is known to attempt an upload at all. */
export const isLoopEmailImportConfigured = (): boolean =>
  Boolean(LOOP_EMAIL_IMPORT_ENDPOINT && LOOP_EMAIL_IMPORT_FILE_FIELD);

/** Enough of the contract is known for the GraphQL transport to build a document. */
export const isLoopEmailImportGraphQLMapped = (): boolean =>
  Boolean(
    LOOP_EMAIL_IMPORT_ENDPOINT
    && LOOP_EMAIL_IMPORT_GQL_OPERATION
    && LOOP_EMAIL_IMPORT_GQL_INPUT_TYPE
  );
