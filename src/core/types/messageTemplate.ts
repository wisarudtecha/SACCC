// src/core/types/messageTemplate.ts
//
// Types for the reusable message templates managed in
// System Configuration -> Email Templates (Phase 0: basic CRUD).
//
// Contract source: `src/core/mocks/messageTemplateCURL.sh` (REST paths and
// operation names) plus the live GraphQL schema, introspected against
// `VITE_GRAPHQL_BASE_URL` on 2026-12-08:
//
//   MessageTemplateInput        name: String!, type: String!, body: String!, active: Boolean
//   MessageTemplateUpdateInput  id: ID!, name: String, type: String, body: String, active: Boolean
//   MessageTemplateListInput    type: String, start: Int, length: Int
//   GetIdInput                  id: String!  (+ unrelated optional fields)
//
// The envelope payload (`data`) is the generic `JSON` scalar, so the *response*
// record is not in the schema. An authenticated smoke test on 2026-12-08
// confirmed that a list row and the by-id record are identical and carry:
//
//   msgId, orgId, name, type, body, active, createdAt, updatedAt,
//   createdBy, updatedBy
//
// Note `msgId`, not `id`: the UI keys rows on a normalised `id` read from it
// (see src/core/utils/messageTemplate.ts). Create returns only `{ msgId }`.
//
// Deliberately out of scope for Phase 0 (see the implementation prompt):
// subject, placeholder definitions, escalation-level mapping, recipients.

export interface MessageTemplate {
  /** Normalised from the backend's `msgId`. */
  id: string;
  name: string;
  /** Backend template kind. This module only manages `email`. */
  type: string;
  /** Raw HTML source, including any placeholder syntax, exactly as stored. */
  body: string;
  active: boolean;
}

/**
 * Query arguments for `GetMessageTemplateLists` (server-side pagination).
 *
 * `type` is optional and OMITTED by this module: the list shows every kind, so a
 * template created for another feature is not hidden. Verified 2026-12-09 that the
 * BFF answers all rows when the filter is absent.
 */
export interface MessageTemplateListParams {
  type?: string;
  start: number;
  length: number;
}

/** `MessageTemplateInput` — `type` is chosen in the form (see `MESSAGE_TEMPLATE_TYPES`). */
export interface MessageTemplateCreateData {
  name: string;
  type: string;
  body: string;
  active: boolean;
}

/**
 * `MessageTemplateUpdateInput` minus `id`, which travels in the URL and is merged
 * into the GraphQL input by `buildGraphQLQuery`'s path params. `type` is included
 * because the field is editable.
 */
export interface MessageTemplateUpdateData {
  name: string;
  type: string;
  body: string;
  active: boolean;
}
