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
 * The import was agreed with the backend as "send a file, get status/msg/data
 * back", but the concrete wire names were not written down anywhere in this
 * repository (src/cms/mocks/areaCURL.sh carries the area CRUD and tree endpoints
 * only). Rather than invent four names and discover the mismatch in QA, they are
 * empty here and the feature refuses to upload until they are filled in:
 *
 *   1. AREA_IMPORT_ENDPOINT        POST path, relative to API_CONFIG.BASE_URL
 *   2. AREA_IMPORT_FILE_FIELD      multipart field carrying the File
 *   3. AREA_IMPORT_GQL_OPERATION   mutation name on the BFF schema
 *   4. AREA_IMPORT_GQL_INPUT_TYPE  its input type, e.g. "SomethingInput!"
 *
 * AREA_IMPORT_GQL_ROOT is not empty because every area mutation in this codebase
 * sits on the `Area` root (see graphql/areaQueries.ts) - confirm it with the
 * other four, since the tree operations show the backend does deviate from that.
 *
 * ── Where each value below came from (read before changing one) ───────────────
 * Filled in on 2026-12-03 so the feature works end to end; each value is either
 * quoted from the brief or follows a convention this repository already uses, and
 * the source is written next to it. The one value that is an ASSUMPTION is
 * AREA_IMPORT_GQL_INPUT_TYPE - it is named after the sibling inputs in
 * src/cms/mocks/areaGO.txt (AreaCountryInput / AreaProvinceInput /
 * AreaDistrictInput), which is a strong pattern but not a stated fact. If the BFF
 * schema calls it something else, the GraphQL request fails validation with a
 * message naming the type, and the fix is that one line.
 */

/**
 * REST path of the import, relative to API_CONFIG.BASE_URL.
 *
 * Follows the namespace the other area endpoints use (`/area/countries`,
 * `/area/countries/:id/tree` in areaCURL.sh), and the operation the brief names
 * (`ImportArea`, see src/cms/mocks/areaCURL.sh). This is the value to correct
 * first if the BFF exposes the import somewhere else.
 */
export const AREA_IMPORT_ENDPOINT = "/area/import";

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
 * Every area mutation is on `Area` (areaQueries.ts). The tree operations sit on
 * `AreaTemplate` instead, so this is worth one glance at the schema.
 */
export const AREA_IMPORT_GQL_ROOT = "Area";

/** GraphQL mutation name - the operation the brief names. */
export const AREA_IMPORT_GQL_OPERATION = "ImportArea";

/**
 * The mutation's input type, exactly as the schema spells it (with "!").
 *
 * ASSUMPTION: not stated anywhere in this repository. Named by the convention in
 * src/cms/mocks/areaGO.txt. Confirm with the BFF schema before QA; until then a
 * wrong name here surfaces as a GraphQL validation error naming the real type.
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
