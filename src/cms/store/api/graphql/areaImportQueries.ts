// /src/cms/store/api/graphql/areaImportQueries.ts
/**
 * GraphQL mapping for the Area file import (ImportArea).
 *
 * The import is a multipart upload, so this entry is the one that matters in this
 * repository's environments: every `.env` here sets `VITE_USE_GRAPHQL="true"`, and
 * that transport has no REST fallback. `buildGraphQLQuery` turns the endpoint's
 * FormData body into `variables.input` (`{ file: File }`), `containsFile` then
 * routes it through `graphqlBaseQuery` (multipart) rather than `fetchBaseQuery`,
 * which would JSON.stringify and lose the file.
 *
 * The whole entry is registered conditionally, and the values come from
 * @/cms/utils/areaImportContract - see the doc block there for why they are not
 * spelled out here.
 *
 * Note the `upload` block is deliberately absent: it is not read by
 * `buildGraphQLQuery` (multipart is selected by `containsFile` looking at the
 * variables), and attachmentQueries.ts only carries it as documentation. Adding a
 * field name here that disagrees with AREA_IMPORT_FILE_FIELD would look
 * authoritative while doing nothing.
 */
import type { GqlMapConfig } from "@/core/types/gql";
import {
  AREA_IMPORT_ENDPOINT,
  AREA_IMPORT_GQL_INPUT_TYPE,
  AREA_IMPORT_GQL_OPERATION,
  AREA_IMPORT_GQL_ROOT,
  isAreaImportGraphQLMapped
} from "@/cms/utils/areaImportContract";

const IMPORT_AREA_MUTATION: GqlMapConfig = {
  operationName: AREA_IMPORT_GQL_OPERATION,
  root: AREA_IMPORT_GQL_ROOT,
  inputType: AREA_IMPORT_GQL_INPUT_TYPE,
  // The same four fields every area mutation returns (see areaQueries.ts); the
  // counts the dialog shows, when the backend sends them, live inside `data`.
  fields: `status msg data desc`,
  mutation: true
};

/**
 * Registered only once the contract names are filled in.
 *
 * An empty key would otherwise sit in GQL_MAP as the regex `^$`, which is a map
 * entry for a request no endpoint makes - a silent trap for the next reader. When
 * the names are missing the map stays empty and the caller sees the same
 * "No GraphQL mapping found" error any unmapped url produces.
 */
export const GQL_AREA_IMPORT: Record<string, GqlMapConfig | Record<string, GqlMapConfig>> =
  isAreaImportGraphQLMapped()
    ? { [AREA_IMPORT_ENDPOINT]: { POST: IMPORT_AREA_MUTATION } }
    : {};
