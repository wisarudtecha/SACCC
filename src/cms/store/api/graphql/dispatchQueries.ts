// src/cms/store/api/graphql/dispatchQueries.ts
// Maps REST-style keys to GraphQL operation configs for the Dispatch domain
// Source: SuperApp.postman_collection.json – "11. Dispatch"

// ─── Queries ─────────────────────────────────────────────────────────────────

const SOP_CASE_QUERY = {
  operationName: "SOPCase",
  root: "Dispatch",
  inputType: "GetIdInput!",
  fields: `status msg data desc`
};

const SOP_UNIT_QUERY = {
  operationName: "SOPUnit",
  root: "Dispatch",
  inputType: "GetSOPUnitInput!",
  fields: `status msg data desc`
};

const GET_UNIT_DISPATCH_QUERY = {
  operationName: "GetUnitDispatch",
  root: "Dispatch",
  inputType: "GetIdInput!",
  fields: `status msg data desc`
};

// ─── Mutations ────────────────────────────────────────────────────────────────

const CANCEL_CASE_MUTATION = {
  operationName: "CancelCase",
  root: "Dispatch",
  inputType: "CancelCaseInput!",
  fields: `status msg data desc`,
  mutation: true
};

const CANCEL_UNIT_MUTATION = {
  operationName: "CancelUnit",
  root: "Dispatch",
  inputType: "CancelUnitInput!",
  fields: `status msg data desc`,
  mutation: true
};

const EVENT_MUTATION = {
  operationName: "Event",
  root: "Dispatch",
  inputType: "EventDataInput!",
  fields: `status msg data desc`,
  mutation: true
};

// ─── SLA Pause / Resume ───────────────────────────────────────────────────────
// Verified against the staging schema by introspection on 2026-12-23:
//   CaseSlaEvent { PauseCaseSlaEvent(input: CaseSlaEventInput!): ApiResponse
//                   ResumeCaseSlaEvent(input: CaseSlaEventInput!): ApiResponse }
//   CaseSlaEventInput { caseId: String!, unitId: String }
// NOTE: kept as full literals on purpose — `scripts/validate-gql-map.mjs` reads
// this file as TEXT, so a spread-built entry is reported as malformed and would
// escape validation.
const PAUSE_CASE_SLA_MUTATION = {
  operationName: "PauseCaseSlaEvent",
  root: "CaseSlaEvent",
  inputType: "CaseSlaEventInput!",
  fields: `status msg data desc`,
  mutation: true
};

const RESUME_CASE_SLA_MUTATION = {
  operationName: "ResumeCaseSlaEvent",
  root: "CaseSlaEvent",
  inputType: "CaseSlaEventInput!",
  fields: `status msg data desc`,
  mutation: true
};

// ─── Registration Map ─────────────────────────────────────────────────────────

export const GQL_DISPATCH = {
  "/dispatch/sop/case": SOP_CASE_QUERY,
  "/dispatch/sop/unit": SOP_UNIT_QUERY,
  "/dispatch/units": GET_UNIT_DISPATCH_QUERY,
  "/dispatch/cancel/case": CANCEL_CASE_MUTATION,
  "/dispatch/cancel/unit": CANCEL_UNIT_MUTATION,
  "/dispatch/event": EVENT_MUTATION,
  "/dispatch/:id/SOP": SOP_CASE_QUERY,
  "/dispatch/:id/units": GET_UNIT_DISPATCH_QUERY,
  "/dispatch/:caseId/SOP/unit/:unitId": SOP_UNIT_QUERY,
  "/case/sla/pause-event": PAUSE_CASE_SLA_MUTATION,
  "/case/sla/resume-event": RESUME_CASE_SLA_MUTATION,
};
