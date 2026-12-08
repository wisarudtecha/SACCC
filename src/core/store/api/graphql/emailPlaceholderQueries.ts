// src/core/store/api/graphql/emailPlaceholderQueries.ts
//
// REST -> GraphQL mapping for the Global Variable placeholders read.
//
// Source of truth: `src/core/mocks/globalVariableCURL.sh` (REST path and
// operation name) and the live BFF schema, introspected anonymously against
// `VITE_GRAPHQL_BASE_URL` on 2026-12-08:
//
//   Query.GlobalVariable                -> GlobalVariableQuery
//   GlobalVariableQuery.GetPlaceholders -> ApiResponse   (NO arguments)
//   ApiResponse { status msg data desc }
//
// `GetPlaceholders` takes no `input`, so this mapping deliberately declares no
// `inputType`: `buildGraphQLQuery` then emits
// `query { GlobalVariable { GetPlaceholders { … } } }` with `variables: {}`.
// Declaring one would send an `$input` argument the operation does not accept.
//
// The BFF's REST reference path is `/api/v1/global_variable/placeholders`; the
// RTK endpoint is scoped to `API_CONFIG.BASE_URL` (`/api/v1`), so the key here
// starts at `/global_variable`. Only `GetPlaceholders` is mapped — the Global
// Variable CRUD operations are out of scope for this phase and must not be added
// until Global Variable Management is implemented.

const GET_PLACEHOLDERS_QUERY = {
  operationName: "GetPlaceholders",
  root: "GlobalVariable",
  fields: `status msg data desc`
};

export const GQL_EMAIL_PLACEHOLDER = {
  "/global_variable/placeholders": {
    GET: GET_PLACEHOLDERS_QUERY
  }
};
