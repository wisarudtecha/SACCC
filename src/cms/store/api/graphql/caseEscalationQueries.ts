// src/cms/store/api/graphql/caseEscalationQueries.ts
//
// REST -> GraphQL mapping for the CaseEscalationRule root (Case Escalation
// Management, CMS).
//
// SOURCE OF TRUTH, VERIFIED — do not edit these names from memory
// ---------------------------------------------------------------
// `src/cms/mocks/caseEscalationCURL.sh` carries the four operations with captured
// payloads. The live schema was then introspected on 2026-12-14 against
// `https://cc-bff-stg.one-sky.ai/graphql`, which answered the three questions the
// document leaves open:
//
//   CaseEscalationRuleQuery.GetListCaseEscalationRule(input: CaseEscalationRuleListInput): ListResult
//   CaseEscalationRuleQuery.GetCaseEscalationRuleById(input: GetIdInput): ApiResponse
//   CaseEscalationRuleMutation.SaveCaseEscalationRule(input: SaveCaseEscalationRuleInput!): ApiResponse
//   CaseEscalationRuleMutation.DeleteCaseEscalationRule(input: GetIdInput!): ApiResponse
//
// 1. THE LIST RETURN TYPE IS `ListResult`, NOT `ApiResponse`. `ListResult` declares
//    `status msg currentPage pageSize totalFiltered totalRecords totalPage data desc`
//    (plus four workflow counters this feature does not read), so the pagination
//    fields ARE part of the selection set here. This is the distinction the
//    anti-regression lesson "a client-side mapping is a claim about the server's
//    schema" is about: four list mappings elsewhere request those fields from types
//    that do not have them. Both return types were checked individually rather than
//    by copying a sibling mapping. `data` is the generic `JSON` scalar in both, so
//    the rule RECORD shape is not in the schema - it was measured on staging on
//    2026-12-14, and it decided two things this file must not regress:
//      - the LIST returns ONE ROW PER CONFIGURATION (its level-0 row), so
//        `totalRecords` counts configurations, not levels;
//      - `msgId` is nullable HERE but required by the resolver, which answers
//        `"msgId must be a valid uuid for every level"` when one is missing.
//    Both are normalised/validated in `src/cms/case-escalation/`.
//
// 2. `GetCaseEscalationRuleById` identifies the group by `GetIdInput.id`, and that
//    id is the **groupId** (a UUID). It is NOT a rule's own id: rule ids are small
//    integers in the captured payloads and a group id is a UUID.
//
// 3. Field requiredness — `CaseEscalationRuleLevelInput` requires
//    `level: Int! type: String! subject: String! to: [String!]!` and leaves
//    `cc bcc sla msgId active` optional. The payload builder sends exactly those
//    nine keys; the input type is strict at every level, so an extra key fails the
//    whole mutation.
//
// The BFF's REST reference paths are prefixed `/api/v1`; the RTK endpoints are
// scoped to `API_CONFIG.BASE_URL` already, so the keys below start at
// `/case_escalation_rules`. With `VITE_USE_GRAPHQL="true"` there is no REST
// fallback, so a key this file is missing is a hard user-facing failure - which is
// why every entry here is covered by `scripts/validate-gql-map.mjs`.
//
// NEVER add `omitInputFields` / `inputFieldAliases` here by guesswork: the payload
// is built by picking the exact input fields, so a mismatch in that machinery would
// hide a real bug rather than fix one.

const GET_LIST_CASE_ESCALATION_QUERY = {
  operationName: "GetListCaseEscalationRule",
  root: "CaseEscalationRule",
  inputType: "CaseEscalationRuleListInput",
  // `ListResult`: the pagination fields exist on this return type.
  fields: `status msg currentPage pageSize totalFiltered totalRecords totalPage data desc`
};

const GET_CASE_ESCALATION_BY_ID_QUERY = {
  operationName: "GetCaseEscalationRuleById",
  root: "CaseEscalationRule",
  // `GetIdInput { id }`; `id` is the GROUP UUID.
  inputType: "GetIdInput",
  fields: `status msg data desc`
};

const SAVE_CASE_ESCALATION_MUTATION = {
  operationName: "SaveCaseEscalationRule",
  root: "CaseEscalationRule",
  inputType: "SaveCaseEscalationRuleInput!",
  fields: `status msg data desc`,
  mutation: true
};

const DELETE_CASE_ESCALATION_MUTATION = {
  operationName: "DeleteCaseEscalationRule",
  root: "CaseEscalationRule",
  // `GetIdInput! { id }`; `id` is the GROUP UUID. This deletes the WHOLE
  // Configuration Group - there is no per-rule delete operation on this root.
  inputType: "GetIdInput!",
  fields: `status msg data desc`,
  mutation: true
};

// Method-keyed entries, and the literal "/save" segment declared BEFORE its ":id"
// sibling: "/case_escalation_rules/:id" compiles to
// ^/case_escalation_rules/([^/]+)$, which also matches "/save". The method filter
// already separates them today; keeping the literal first keeps it correct if that
// ever changes. Same rule as GQL_MESSAGE_TEMPLATE / GQL_AREA_TEMPLATE.
export const GQL_CASE_ESCALATION = {
  "/case_escalation_rules": {
    GET: GET_LIST_CASE_ESCALATION_QUERY
  },
  "/case_escalation_rules/save": {
    POST: SAVE_CASE_ESCALATION_MUTATION
  },
  "/case_escalation_rules/:id": {
    GET: GET_CASE_ESCALATION_BY_ID_QUERY,
    DELETE: DELETE_CASE_ESCALATION_MUTATION
  }
};
