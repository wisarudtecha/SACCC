// src/core/store/api/graphql/messageTemplateQueries.ts
//
// REST -> GraphQL mapping for the MessageTemplate root (Email Templates).
// Source of truth: src/core/mocks/messageTemplateCURL.sh; input types and
// nullability verified against the live schema on 2026-12-08:
//   MessageTemplateListInput (nullable), GetIdInput, MessageTemplateInput!,
//   MessageTemplateUpdateInput!, GetIdInput!.
//
// The BFF's REST reference paths are prefixed `/api/v1`; RTK endpoints below use
// the path the base query is already scoped to (`API_CONFIG.BASE_URL`), so keys
// here start at `/message_templates`.

const GET_MESSAGE_TEMPLATE_LISTS_QUERY = {
  operationName: "GetMessageTemplateLists",
  root: "MessageTemplate",
  inputType: "MessageTemplateListInput",
  fields: `status msg currentPage pageSize totalFiltered totalRecords totalPage data desc`
};

const GET_MESSAGE_TEMPLATE_BY_ID_QUERY = {
  operationName: "GetMessageTemplateById",
  root: "MessageTemplate",
  inputType: "GetIdInput",
  fields: `status msg data desc`
};

const CREATE_MESSAGE_TEMPLATE_MUTATION = {
  operationName: "CreateMessageTemplate",
  root: "MessageTemplate",
  inputType: "MessageTemplateInput!",
  fields: `status msg data desc`,
  mutation: true
};

const UPDATE_MESSAGE_TEMPLATE_MUTATION = {
  operationName: "UpdateMessageTemplate",
  root: "MessageTemplate",
  inputType: "MessageTemplateUpdateInput!",
  fields: `status msg data desc`,
  mutation: true
};

const DELETE_MESSAGE_TEMPLATE_MUTATION = {
  operationName: "DeleteMessageTemplate",
  root: "MessageTemplate",
  inputType: "GetIdInput!",
  fields: `status msg data desc`,
  mutation: true
};

// Method-keyed entries (never a bare config), and the literal "/add" segment
// before its ":id" sibling: "/message_templates/:id" compiles to
// ^/message_templates/([^/]+)$, which also matches "/add". The method filter
// already separates them today; keeping the literal first keeps it correct if
// that ever changes. Same rules as GQL_AREA_TEMPLATE / GQL_STORE.
export const GQL_MESSAGE_TEMPLATE = {
  "/message_templates": {
    GET: GET_MESSAGE_TEMPLATE_LISTS_QUERY
  },
  "/message_templates/add": {
    POST: CREATE_MESSAGE_TEMPLATE_MUTATION
  },
  "/message_templates/:id": {
    GET: GET_MESSAGE_TEMPLATE_BY_ID_QUERY,
    PATCH: UPDATE_MESSAGE_TEMPLATE_MUTATION,
    DELETE: DELETE_MESSAGE_TEMPLATE_MUTATION
  }
};
