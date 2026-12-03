// /src/cms/utils/areaImportContract.ts
/**
 * The ImportArea wire contract, declared once.
 *
 * It lives here, as a leaf module with no imports, because two layers need the
 * same values and neither may import the other:
 *   - the REST endpoint (`store/api/area.ts`)
 *   - the GraphQL mapping (`store/api/graphql/areaImportQueries.ts`), whose map
 *     key must be the REST url **character for character** - that string is what
 *     `matchUrl` in `core/utils/gqlMapper.ts` looks a request up by.
 * Importing one from the other would close a cycle
 * (area.ts -> baseApi -> hybridBaseQuery -> gqlMapper -> areaImportQueries -> area.ts),
 * so the shared values sit below both.
 *
 * ── Status of the values below ────────────────────────────────────────────────
 * All five are filled in from the confirmed contract (see the next block), so the
 * dialogs' "not configured" guards are now dormant - kept because they are what
 * turns a future emptied value into a visible refusal instead of a POST to the bare
 * base url.
 *
 * ── Where these values come from ──────────────────────────────────────────────
 * Confirmed on 2026-12-03. The four wire names were first guessed from the brief
 * and from conventions in this repository, then the ImportArea entry was added to
 * src/cms/mocks/areaCURL.sh with the real values, and this file was corrected
 * against it. All of them now match that mock:
 *
 *   POST /api/v1/area/bulk_import      (AREA_IMPORT_ENDPOINT, minus the /api/v1 base)
 *   form field "file"                  (AREA_IMPORT_FILE_FIELD)
 *   Area.ImportArea                    (AREA_IMPORT_GQL_ROOT + _GQL_OPERATION)
 *   ImportAreaInput!                   (AREA_IMPORT_GQL_INPUT_TYPE)
 *
 * The guess that was wrong - and the reason a single place to change it matters -
 * was the path: `/area/import` reads plausibly next to `/area/countries` but is
 * not the endpoint. Every value below names its source; if one is ever in doubt,
 * areaCURL.sh is the authority, not this file's neighbours.
 */

/**
 * REST path of the import, relative to API_CONFIG.BASE_URL.
 *
 * Taken from the ImportArea entry added to src/cms/mocks/areaCURL.sh
 * ("REST API Endpoint: POST /api/v1/area/bulk_import"). API_CONFIG.BASE_URL already
 * ends at /api/v1, so the path here is what follows it.
 *
 * Note it is NOT `/area/import`: a plausible-looking path that was guessed before
 * the mock carried the contract, and would have posted to a 404 while looking
 * perfectly reasonable in review.
 */
export const AREA_IMPORT_ENDPOINT = "/area/bulk_import";

/**
 * The multipart field the BFF reads the uploaded file from.
 *
 * "file" is what every other upload in this codebase sends: `formData.append('file', …)`
 * in core/store/api/file.ts and in ticketApi's uploadAttachment, and
 * `fileField: "file"` in graphql/attachmentQueries.ts.
 */
export const AREA_IMPORT_FILE_FIELD = "file";

/**
 * GraphQL root type that holds the import mutation.
 *
 * areaCURL.sh's ImportArea document opens `Area { ImportArea(...) }`. (The tree
 * operations sit on `AreaTemplate` instead, so this root is worth re-checking
 * whenever the contract moves.)
 */
export const AREA_IMPORT_GQL_ROOT = "Area";

/** GraphQL mutation name - `mutation ImportArea`, per areaCURL.sh. */
export const AREA_IMPORT_GQL_OPERATION = "ImportArea";

/**
 * The mutation's input type, exactly as the schema spells it (with "!").
 *
 * `ImportAreaInput!` from areaCURL.sh's ImportArea document. It was an assumption
 * before that mock existed - named after the sibling inputs in
 * src/cms/mocks/areaGO.txt - and is now confirmed against it.
 */
export const AREA_IMPORT_GQL_INPUT_TYPE = "ImportAreaInput!";

/** Enough of the contract is known to attempt an upload at all. */
export const isAreaImportConfigured = (): boolean =>
  Boolean(AREA_IMPORT_ENDPOINT && AREA_IMPORT_FILE_FIELD);

/**
 * Enough of the contract is known for the GraphQL transport to build a document.
 *
 * A deployment with `VITE_USE_GRAPHQL="true"` (every `.env` here) has no REST
 * fallback - an unmapped url is a hard error - so this is the check that decides
 * whether registering the mapping is worthwhile rather than producing a malformed
 * document.
 */
export const isAreaImportGraphQLMapped = (): boolean =>
  Boolean(AREA_IMPORT_ENDPOINT && AREA_IMPORT_GQL_OPERATION && AREA_IMPORT_GQL_INPUT_TYPE);
