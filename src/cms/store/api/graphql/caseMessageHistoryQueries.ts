// src/cms/store/api/graphql/caseMessageHistoryQueries.ts
//
// REST -> GraphQL mapping for the CaseMessageHistory root (Message History: Inbox / Sent).
//
// SOURCE OF TRUTH, VERIFIED — do not edit these names from memory
// ---------------------------------------------------------------
// `src/core/mocks/messageHistoryCURL.sh` carries the four operations with a captured
// payload for the outbound pair. The live schema was introspected on 2026-12-17 against
// `https://cc-bff-stg.one-sky.ai/graphql`, which answered what the document leaves open:
//
//   Query.CaseMessageHistory : CaseMessageHistoryQuery
//     GetCaseMessageInboundList(input: CaseMessageListInput)  : ListResult
//     GetCaseMessageOutboundList(input: CaseMessageListInput) : ListResult
//     GetCaseMessageInboundById(input: GetIdInput!)           : ApiResponse
//     GetCaseMessageOutboundById(input: GetIdInput!)          : ApiResponse
//
//   ListResult : status msg currentPage pageSize totalFiltered totalRecords totalPage data desc
//                (+ four workflow counters this feature does not read)
//   ApiResponse: status msg data desc
//   CaseMessageListInput { caseId: String  start: Int  length: Int }
//
// 1. THE LIST RETURN TYPE IS `ListResult`, so the pagination fields ARE part of the
//    selection set. Checked per operation against the schema, not copied from a sibling
//    mapping. `data` is the generic `JSON` scalar in both return types: the record shape is
//    NOT in the schema and is normalised in `src/cms/utils/caseMessageResponse.ts` from a
//    captured payload.
//
//    INBOUND AND OUTBOUND SHARE THAT RECORD SHAPE. The captured payload covers the outbound
//    pair only; the backend has confirmed the inbound operations answer with the same
//    structure, which is why the app has ONE model and one renderer. To measure it per
//    environment, run `node scripts/probe-message-history.mjs` with a bearer token: it calls
//    both directions and compares field names and types (never values).
//
// 2. `preserveInputFields: ["caseId"]` IS LOAD-BEARING. Global Message History is expressed
//    as `caseId: ""` (the field must be present, not omitted), and `buildGraphQLQuery`'s
//    empty-value strip drops `""` unless the endpoint declares it. Without this line the
//    global request reaches the BFF with no `caseId` at all — a different question from
//    "every case", answered wrongly and invisibly.
//
// 3. REGISTRATION ORDER IS LOAD-BEARING. `matchUrl` returns the FIRST GQL_MAP key whose
//    regex matches the url, and `GQL_CASE`'s `"/case/:id"` compiles to `^/case/([^/]+)$`,
//    which also matches `"/case/message-inbound"`. This module must therefore be spread
//    ABOVE `...GQL_CASE` in `GQL_MAP`. Guarded by caseMessageHistoryQueries.test.ts.
//
// The BFF's REST reference paths are prefixed `/api/v1`; the RTK endpoints are scoped to
// `API_CONFIG.BASE_URL` already, so the keys below start at `/case/message-...`.
// `omitInputFields` / `inputFieldAliases` are deliberately absent: the call sites send
// exactly the three input fields, so a guess here would hide a real mismatch rather than
// fix one.

// NOTE ON SHAPE: every entry below is a full object literal, with `root`, `operationName`,
// `inputType` and `fields` written out. `scripts/validate-gql-map.mjs` reads this file as
// TEXT and cannot resolve a spread — an entry built with `{ ...SIBLING, operationName }`
// is reported as "entry has no operationName/root" and is therefore never checked against
// the schema. The duplication is the price of being validated at all.

const GET_CASE_MESSAGE_INBOUND_LIST_QUERY = {
  operationName: "GetCaseMessageInboundList",
  root: "CaseMessageHistory",
  inputType: "CaseMessageListInput",
  fields: `status msg data currentPage pageSize totalFiltered totalPage`,
  // `caseId: ""` means "global" and must survive the mapper's empty-value strip.
  preserveInputFields: ["caseId"]
};

const GET_CASE_MESSAGE_OUTBOUND_LIST_QUERY = {
  operationName: "GetCaseMessageOutboundList",
  root: "CaseMessageHistory",
  inputType: "CaseMessageListInput",
  fields: `status msg data currentPage pageSize totalFiltered totalPage`,
  // Same reason as the inbound list: `caseId: ""` is a value, not an omission.
  preserveInputFields: ["caseId"]
};

const GET_CASE_MESSAGE_INBOUND_BY_ID_QUERY = {
  operationName: "GetCaseMessageInboundById",
  root: "CaseMessageHistory",
  // `GetIdInput!` — the argument is required; `id` arrives from the `:id` path param.
  inputType: "GetIdInput!",
  fields: `status msg data desc`
};

const GET_CASE_MESSAGE_OUTBOUND_BY_ID_QUERY = {
  operationName: "GetCaseMessageOutboundById",
  root: "CaseMessageHistory",
  inputType: "GetIdInput!",
  fields: `status msg data desc`
};

export const GQL_CASE_MESSAGE_HISTORY = {
  "/case/message-inbound": {
    GET: GET_CASE_MESSAGE_INBOUND_LIST_QUERY
  },
  "/case/message-outbound": {
    GET: GET_CASE_MESSAGE_OUTBOUND_LIST_QUERY
  },
  "/case/message-inbound/:id": {
    GET: GET_CASE_MESSAGE_INBOUND_BY_ID_QUERY
  },
  "/case/message-outbound/:id": {
    GET: GET_CASE_MESSAGE_OUTBOUND_BY_ID_QUERY
  }
};
