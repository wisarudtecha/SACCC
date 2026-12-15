// src/core/store/api/graphql/emailIntegrationQueries.ts
// Maps the REST-shaped email-integration endpoints to the BFF's OrganizationIntegration root.
//
// Verified against the live schema by anonymous introspection (cc-bff-stg, 2026-12-15) rather
// than inferred from the mock document:
//
//   Query.OrganizationIntegration.GetEmailIntegration: ApiResponse          (no input)
//   Mutation.OrganizationIntegration.SetEmailIntegration(input: EmailIntegrationInput!): ApiResponse
//   EmailIntegrationInput { provider host port username password fromEmail fromName secure active }
//   ApiResponse           { status msg data desc }
//
// `data` is the JSON scalar and `GetEmailIntegration` takes no input at all, so the REST path
// below is a constant — it carries no `:propKey`-style segment and therefore no path params.
//
// There is no REST fallback when `VITE_USE_GRAPHQL="true"`: an unmapped URL is a hard failure, not
// a quiet degrade. Re-validate after touching these names:
//   node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql

const GET_EMAIL_INTEGRATION_QUERY = {
  operationName: "GetEmailIntegration",
  root: "OrganizationIntegration",
  fields: `status msg data desc`
};

// `mutation: true` is required even though `buildGraphQLQuery` also infers the document keyword
// from the HTTP method (PUT). The config states the contract; the method is a coincidence of the
// REST shape.
const SET_EMAIL_INTEGRATION_MUTATION = {
  operationName: "SetEmailIntegration",
  root: "OrganizationIntegration",
  inputType: "EmailIntegrationInput!",
  fields: `status msg data desc`,
  mutation: true
};

// ─── Registration Map ─────────────────────────────────────────────────────────

export const GQL_EMAIL_INTEGRATION = {
  // Static path: `matchUrl` compiles a key with no `:param` into an exact-match regex.
  "/organization/integrations/email": {
    GET: GET_EMAIL_INTEGRATION_QUERY,
    PUT: SET_EMAIL_INTEGRATION_MUTATION,
  },
};
