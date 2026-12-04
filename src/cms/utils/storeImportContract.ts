// /src/cms/utils/storeImportContract.ts
/**
 * The ImportStore wire contract, declared once.
 *
 * It lives here, as a leaf module with no imports, because two layers need the
 * same values and neither may import the other:
 *   - the REST endpoint (`store/api/storeApi.ts`)
 *   - the GraphQL mapping (`store/api/graphql/storeQueries.ts`), whose map key must
 *     be the REST url **character for character** - that string is what `matchUrl`
 *     in `core/utils/gqlMapper.ts` looks a request up by.
 * Importing one from the other would close a cycle
 * (storeApi.ts -> baseApi -> hybridBaseQuery -> gqlMapper -> storeQueries.ts ->
 * storeApi.ts), so the shared values sit below both - the same arrangement
 * `areaImportContract.ts` uses for ImportArea.
 *
 * ── Where these values come from ──────────────────────────────────────────────
 * `src/cms/mocks/storeCURL.sh` (the ImportStore entry, "# ImportStoreInput"):
 *
 *   POST /api/v1/store/bulk_import          (STORE_IMPORT_ENDPOINT, minus the /api/v1 base)
 *   form field "file"                       (STORE_IMPORT_FILE_FIELD)
 *   Store.ImportStore                       (STORE_IMPORT_GQL_ROOT + _GQL_OPERATION)
 *   ImportStoreInput!                       (STORE_IMPORT_GQL_INPUT_TYPE)
 *
 * All four were CONFIRMED on 2026-12-04 by read-only GraphQL introspection, not
 * assumed from the mock:
 *
 *   StoreMutation {
 *     CreateStore | UpdateStore | DeleteStore | ImportStore | BulkUpdateStoreEmail
 *   }
 *   StoreMutation.ImportStore(input: ImportStoreInput!) -> ApiResponse
 *   ImportStoreInput { file }
 *   ApiResponse { status: String  msg: String  data: JSON  desc: String }
 *
 * ── The one thing the schema cannot answer ────────────────────────────────────
 * `ApiResponse.data` is the **JSON scalar** there - opaque by design, so no
 * introspection can name the counters inside it. That is why the Stores definition
 * renders the dialog's default success block instead of a result panel: guessing
 * "storesCreated"/"rowsSkipped" would put invented numbers on screen. See
 * `useStoreImportDefinition` and the open question recorded in
 * docs/superpowers/plans/2026-12-04-store-import-adoption.md.
 *
 * ── Environment caveat (measured, not assumed) ────────────────────────────────
 * The same probe run against `.env.dev` (cc-bff-stg.metthier.ai) found **no**
 * `ImportStore` and no `ImportStoreInput` at all - that BFF is behind staging. It
 * also lacks `ImportArea`, so Stores' import is in exactly the same position Area's
 * already is: it works where the backend has shipped the mutation, and answers
 * "Cannot query field" where it has not. Nothing here can paper over that.
 */

/**
 * REST path of the import, relative to API_CONFIG.BASE_URL.
 *
 * The path is `/store/bulk_import` - NOT `/store/import`, which reads plausibly
 * next to the CRUD routes but is not the endpoint (the Area contract had the same
 * near-miss with `/area/import`). storeCURL.sh is the authority.
 */
export const STORE_IMPORT_ENDPOINT = "/store/bulk_import";

/**
 * The multipart field the BFF reads the uploaded file from.
 *
 * `ImportStoreInput { file }` - the same field name every other upload in this
 * codebase sends.
 */
export const STORE_IMPORT_FILE_FIELD = "file";

/** GraphQL root type that holds the import mutation. */
export const STORE_IMPORT_GQL_ROOT = "Store";

/** GraphQL mutation name - `mutation ImportStore`, confirmed by introspection. */
export const STORE_IMPORT_GQL_OPERATION = "ImportStore";

/** The mutation's input type, exactly as the schema spells it (with "!"). */
export const STORE_IMPORT_GQL_INPUT_TYPE = "ImportStoreInput!";

/**
 * Enough of the contract is known to attempt an upload at all.
 *
 * Kept even though every value above is confirmed: it is what turns a future
 * emptied value into a visible refusal in the dialog instead of a POST to the bare
 * base url.
 */
export const isStoreImportConfigured = (): boolean =>
  Boolean(STORE_IMPORT_ENDPOINT && STORE_IMPORT_FILE_FIELD);

/**
 * Enough of the contract is known for the GraphQL transport to build a document.
 *
 * A deployment with `VITE_USE_GRAPHQL="true"` (every `.env` here) has no REST
 * fallback - an unmapped url is a hard error.
 */
export const isStoreImportGraphQLMapped = (): boolean =>
  Boolean(STORE_IMPORT_ENDPOINT && STORE_IMPORT_GQL_OPERATION && STORE_IMPORT_GQL_INPUT_TYPE);
