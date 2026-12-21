// src/core/store/api/graphql/emailIntegrationQueries.ts
// Maps the REST-shaped email-integration endpoints to the BFF's ConfigProperty root.
//
// Re-verified against the live schema by anonymous introspection AND an authenticated call
// (cc-bff-stg, 2026-12-21) rather than inferred from the mock document:
//
//   Query.ConfigProperty.GetEmailIntegration: ApiResponse          (no input)
//   Mutation.ConfigProperty.SetEmailIntegration(input: EmailIntegrationInput!): ApiResponse
//   Mutation.ConfigProperty.TestEmailIntegration(input: EmailIntegrationInput!): ApiResponse
//   EmailIntegrationInput { provider host port username password fromEmail fromName secure active
//                           imapHost imapPort }
//   ApiResponse           { status msg data desc }
//
// There is NO `OrganizationIntegration` root on staging: both Query and Mutation expose these
// fields under `ConfigProperty` only (the validator flagged the old root).
//
// `data` is the JSON scalar and `GetEmailIntegration` takes no input at all, so the REST path
// below is a constant — it carries no `:propKey`-style segment and therefore no path params.
//
// There is no REST fallback when `VITE_USE_GRAPHQL="true"`: an unmapped URL is a hard failure, not
// a quiet degrade. Re-validate after touching these names:
//   node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql

const GET_EMAIL_INTEGRATION_QUERY = {
  operationName: "GetEmailIntegration",
  root: "ConfigProperty",
  fields: `status msg data desc`
};

// `mutation: true` is required even though `buildGraphQLQuery` also infers the document keyword
// from the HTTP method (PUT). The config states the contract; the method is a coincidence of the
// REST shape.
const SET_EMAIL_INTEGRATION_MUTATION = {
  operationName: "SetEmailIntegration",
  root: "ConfigProperty",
  inputType: "EmailIntegrationInput!",
  fields: `status msg data desc`,
  mutation: true,
  // Clearing IMAP is a value (`imapHost: ""`, `imapPort: null`), and the mapper's default strip
  // deletes both. Without this exemption a cleared field would vanish from the request and the
  // old server value would remain.
  preserveInputFields: ["imapHost", "imapPort"]
};

const TEST_EMAIL_INTEGRATION_MUTATION = {
  operationName: "TestEmailIntegration",
  root: "ConfigProperty",
  inputType: "EmailIntegrationInput!",
  fields: `status msg data desc`,
  mutation: true,
  preserveInputFields: ["imapHost", "imapPort"]
};

// ─── Registration Map ─────────────────────────────────────────────────────────

export const GQL_EMAIL_INTEGRATION = {
  // Static path: `matchUrl` compiles a key with no `:param` into an exact-match regex.
  "/organization/integrations/email": {
    GET: GET_EMAIL_INTEGRATION_QUERY,
    PUT: SET_EMAIL_INTEGRATION_MUTATION,
  },
  // POST /organization/integrations/email/test (verified against staging, 2026-12-21) — runs the
  // connection check and does NOT persist the record, so callers must not invalidate a cache tag.
  "/organization/integrations/email/test": {
    POST: TEST_EMAIL_INTEGRATION_MUTATION,
  },
};
