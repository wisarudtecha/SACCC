// src/cms/store/api/graphql/caseEscalationSendQueries.ts
//
// REST -> GraphQL mapping for the SENDING side of escalation: the preview the backend prepares and
// the single-email manual send. (The rule CRUD lives in `caseEscalationQueries.ts`, on the
// `CaseEscalationRule` root; these two are on `CaseEscalation`.)
//
// SOURCE OF TRUTH, VERIFIED — do not edit these names from memory
// ---------------------------------------------------------------
// Captured requests/responses: `src/cms/mocks/caseEscalationCURL.sh` (GetCaseEscalationPreview,
// SendCaseEscalationManual). Live schema introspected on 2026-12-18 against
// `https://cc-bff-stg.one-sky.ai/graphql`:
//
//   Query.CaseEscalation.GetCaseEscalationPreview(input: CaseEscalationPreviewInput!): ApiResponse
//   Mutation.CaseEscalation.SendCaseEscalationManual(input: CaseEscalationManualInput!): ApiResponse
//   CaseEscalationPreviewInput { caseId: String! }
//   CaseEscalationManualInput  { channel: String!, caseId: String!, email: EscalationEmailInput }
//   ApiResponse                { status: String, msg: String, data: JSON, desc: String }
//
// 1. THE PREVIEW PATH KEEPS ITS REST SHAPE `/case/caseId/{caseId}/escalation-preview`, and the
//    mapper turns that path parameter into `input.caseId`. That is why the parameter is named
//    `caseId` here: the name IS the input field, so a rename to `:id` would send `{ id }` to an
//    input type that only knows `caseId`.
//
// 2. REGISTRATION ORDER. `matchUrl` returns the FIRST key whose regex matches, and
//    `caseQueries.ts` already claims `"/case/caseId/:id"` (which compiles to
//    `^/case/caseId/([^/]+)$`) plus `"/case/:id"`. The preview url has one more segment, so neither
//    can match it — but this group is still spread ABOVE `...GQL_CASE` in `GQL_MAP`, because
//    `/case/escalation-manual` WOULD match `/case/:id`'s shape, and a future POST on that entry
//    would silently answer the send with the wrong operation. Guarded by
//    caseEscalationSendQueries.test.ts.
//
// 3. NO `omitInputFields` / `inputFieldAliases`. The payload is built by picking the exact input
//    fields (`buildSendCaseEscalationInput`), so guessing here would hide a mismatch rather than
//    fix one — the same rule caseEscalationQueries.ts states.
//
// NOTE ON SHAPE: every entry is a full object literal. `scripts/validate-gql-map.mjs` reads this
// file as TEXT and reports a spread-built entry as "no operationName/root", i.e. as broken rather
// than as unchecked. The duplication is the price of being validated at all.
//
// The BFF's REST reference paths are prefixed `/api/v1`; the RTK endpoints are scoped to
// `API_CONFIG.BASE_URL` already, so the keys below start at `/case`.
/**
 * `ApiResponse`, not `ListResult`: the preview answers `status msg data desc` only, and `data` is
 * the generic `JSON` scalar holding the array of prepared emails.
 */
const GET_CASE_ESCALATION_PREVIEW_QUERY = {
  operationName: "GetCaseEscalationPreview",
  root: "CaseEscalation",
  // Required argument (`CaseEscalationPreviewInput!`).
  inputType: "CaseEscalationPreviewInput!",
  fields: `status msg data desc`
};

/**
 * One email per call. The response is `ApiResponse` whose `data` shape is NOT part of the schema —
 * the backend creates the outbound history record itself, and whether an id comes back is
 * unconfirmed, so nothing here may assume one.
 */
const SEND_CASE_ESCALATION_MANUAL_MUTATION = {
  operationName: "SendCaseEscalationManual",
  root: "CaseEscalation",
  inputType: "CaseEscalationManualInput!",
  fields: `status msg data desc`,
  mutation: true
};

export const GQL_CASE_ESCALATION_SEND = {
  "/case/caseId/:caseId/escalation-preview": {
    GET: GET_CASE_ESCALATION_PREVIEW_QUERY
  },
  "/case/escalation-manual": {
    POST: SEND_CASE_ESCALATION_MANUAL_MUTATION
  }
};
