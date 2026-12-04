// src/cms/store/api/graphql/storeQueries.ts
import type { GqlMapConfig } from "@/core/types/gql";
import { STORE_ATTRIBUTE_KEYS } from "@/cms/utils/storeAttributeContract";
import {
  STORE_IMPORT_ENDPOINT,
  STORE_IMPORT_GQL_INPUT_TYPE,
  STORE_IMPORT_GQL_OPERATION,
  STORE_IMPORT_GQL_ROOT
} from "@/cms/utils/storeImportContract";
import {
  LOOP_EMAIL_IMPORT_ENDPOINT,
  LOOP_EMAIL_IMPORT_GQL_INPUT_TYPE,
  LOOP_EMAIL_IMPORT_GQL_OPERATION,
  LOOP_EMAIL_IMPORT_GQL_ROOT
} from "@/cms/utils/storeLoopEmailImportContract";

const GET_LIST_STORE_QUERY = {
  operationName: "GetListStore",
  root: "Store",
  inputType: "ListDataInput!",
  // No pagination counts here on purpose: like GetListBrand, the BFF's Store list type does not
  // expose currentPage/pageSize/totalFiltered/totalRecords/totalPage, and asking for them fails
  // the whole query. StoreView therefore fetches the whole filtered set and pages it in the browser.
  fields: `status msg data desc`,
};

const GET_STORE_BY_ID_QUERY = {
  operationName: "GetStoreById",
  root: "Store",
  inputType: "GetIdInput!",
  fields: `status msg data desc`,
};

// Store writes are the one place where "" and null are VALUES, not absences: the form's payload
// builder documents `""` as a deliberate clear (an emptied remark/address/storeEmail) and `null`
// as an absent coordinate (see @/cms/utils/storePayload). The mapper's default empty-value strip
// would drop both, so a cleared field would send nothing and the store would keep its old value -
// a save that reports success and changes nothing. Scoped to the UPDATE mutation: list and
// read mappings keep the strip, and so does every other entity.
//
// CREATE needs no exemption: `toStoreCreateInput` omits an empty value itself (a create has
// nothing to clear), and it sends the BFF's own field names rather than the form's - see
// `StoreCreateInput` in @/cms/types/store.
const CREATE_STORE_MUTATION = {
  operationName: "CreateStore",
  root: "Store",
  inputType: "StoreInput!",
  fields: `status msg data desc`,
  mutation: true,
};

const UPDATE_STORE_MUTATION = {
  operationName: "UpdateStore",
  root: "Store",
  inputType: "StoreInput!",
  fields: `status msg data desc`,
  mutation: true,
  // Same exemption as before, and the case it exists for: an edit is where a field is cleared.
  preserveInputFields: [...STORE_ATTRIBUTE_KEYS],
};

const DELETE_STORE_MUTATION = {
  operationName: "DeleteStore",
  root: "Store",
  inputType: "GetIdInput!",
  fields: `status msg data desc`,
  mutation: true,
};

/**
 * Bulk import of the store roster (`POST /store/bulk_import`).
 *
 * Mandatory, not optional: every `.env` here sets `VITE_USE_GRAPHQL="true"`, and
 * that transport has NO REST fallback. Without this entry the upload fails with
 * "No GraphQL mapping found" before a byte is sent.
 *
 * The multipart part needs no wiring here: `buildGraphQLQuery` turns the endpoint's
 * FormData body into `variables.input` (`{ file: File }`) and `containsFile` routes
 * it through `graphqlBaseQuery` (multipart) rather than `fetchBaseQuery`, which
 * would JSON.stringify and lose the file. (Same mechanism as attachmentQueries.ts,
 * so no `upload`/`fileField` block is read here either.)
 *
 * Confirmed 2026-12-04 by read-only introspection (see
 * @/cms/utils/storeImportContract): `Store.ImportStore(input: ImportStoreInput!)`
 * returns `ApiResponse { status msg data desc }`; the counters in `data` come from a
 * real response and are read by @/cms/utils/storeImportResponse.
 */
const IMPORT_STORE_MUTATION: GqlMapConfig = {
  operationName: STORE_IMPORT_GQL_OPERATION,
  root: STORE_IMPORT_GQL_ROOT,
  inputType: STORE_IMPORT_GQL_INPUT_TYPE,
  fields: `status msg data desc`,
  mutation: true,
};

/**
 * Bulk update of the Loop Email addresses (`POST /store/bulk_update_email`).
 *
 * Confirmed 2026-12-04 by read-only introspection (see
 * @/cms/utils/storeLoopEmailImportContract):
 * `Store.BulkUpdateStoreEmail(input: BulkUpdateStoreEmailInput!)` where the input is
 * `{ file: Upload! }`, returning the same `ApiResponse`. It only touches stores that
 * already exist - a district with no store is answered as `notFound`, never created.
 */
const BULK_UPDATE_STORE_EMAIL_MUTATION: GqlMapConfig = {
  operationName: LOOP_EMAIL_IMPORT_GQL_OPERATION,
  root: LOOP_EMAIL_IMPORT_GQL_ROOT,
  inputType: LOOP_EMAIL_IMPORT_GQL_INPUT_TYPE,
  fields: `status msg data desc`,
  mutation: true,
};

/**
 * The stores' two bulk uploads, built from the contract constants rather than spelled
 * out again.
 *
 * `matchUrl` looks a request up by this exact string, so a second hand-written copy of
 * either path here is precisely how the two drift apart. Typed per method (the shape
 * `GQL_MAP` accepts for a url that answers more than one verb).
 *
 * `/store/bulk_import` imports the store roster; `/store/bulk_update_email` only writes
 * the Loop Email addresses of stores that already exist. One segment apart, and
 * completely different operations.
 */
const STORE_BULK_UPLOADS: Record<string, Record<string, GqlMapConfig>> = {
  [STORE_IMPORT_ENDPOINT]: { POST: IMPORT_STORE_MUTATION },
  [LOOP_EMAIL_IMPORT_ENDPOINT]: { POST: BULK_UPDATE_STORE_EMAIL_MUTATION }
};

export const GQL_STORE = {
  // A bare config satisfies every method in matchUrl's definesMethod guard, so leaving this as
  // a plain GET_LIST_STORE_QUERY made POST /store resolve to the list query instead of
  // CreateStore - same fix shape as GQL_BRAND.
  // "/store": GET_LIST_STORE_QUERY,
  "/store": {
    GET: GET_LIST_STORE_QUERY,
    POST: CREATE_STORE_MUTATION
  },
  "/store/:id": {
    GET: GET_STORE_BY_ID_QUERY,
    // POST: CREATE_STORE_MUTATION, // create posts to the collection "/store", not "/store/:id"
    // storeApi.updateStore sends PUT; without it matchUrl found no candidate and every update
    // failed with "No GraphQL mapping found". PATCH kept for callers that use it.
    PUT: UPDATE_STORE_MUTATION,
    PATCH: UPDATE_STORE_MUTATION,
    DELETE: DELETE_STORE_MUTATION,
  },
  // The two bulk uploads ("/store/bulk_import", "/store/bulk_update_email") - spread
  // AFTER "/store/:id": that key's regex also matches both paths, and matchUrl walks the
  // map in declaration order, skipping any candidate that does not define the request's
  // method. Declared first, the uploads would still resolve (the :id key has no POST),
  // so the order is for clarity rather than correctness - but a future POST added to
  // "/store/:id" would silently shadow these entries if it came first.
  ...STORE_BULK_UPLOADS,
};
