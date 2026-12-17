// src/core/store/api/graphql/configPropertyQueries.ts
// Maps the REST-shaped config-property endpoints to the BFF's ConfigProperty root.
//
// Verified against the live schema by anonymous introspection (cc-bff-stg,
// 2026-11-18) rather than inferred from the mock docs:
//
//   Query.ConfigProperty.GetConfigPropertyByKey(input: ConfigPropertyKeyInput)
//   Mutation.ConfigProperty.SetConfigPropertyByKey(input: ConfigPropertySetInput!)
//   ConfigPropertyKeyInput  { propKey: String! }
//   ConfigPropertySetInput  { propKey: String!, propVal: JSON! }
//   ApiResponse             { status msg data desc }
//
// `propVal` is the JSON scalar, so the whole settings document travels as one value
// and `fields` never has to enumerate anything inside it.
//
// Re-validate after touching these names:
//   node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql

const GET_CONFIG_PROPERTY_BY_KEY_QUERY = {
  operationName: "GetConfigPropertyByKey",
  root: "ConfigProperty",
  inputType: "ConfigPropertyKeyInput",
  fields: `status msg data desc`
};

// Upsert by key: creates the row when the key does not exist yet, which is why the
// settings page needs no Create step.
const SET_CONFIG_PROPERTY_BY_KEY_MUTATION = {
  operationName: "SetConfigPropertyByKey",
  root: "ConfigProperty",
  inputType: "ConfigPropertySetInput!",
  fields: `status msg data desc`,
  mutation: true
};

// A real CREATE, declared for the one key that needs it (`org.escalation.email.external`, which is
// created once and updated afterwards through the Set above). Input type verified by introspection
// against cc-bff-stg on 2026-12-17:
//
//   Mutation.ConfigProperty.CreateConfigProperty(input: ConfigPropertyInput) -> ApiResponse
//   ConfigPropertyInput { propKey: String!, propVal: JSON! }
//
// The argument is nullable in the schema while this variable is declared non-null, which GraphQL
// accepts; it matches the sibling entry above rather than inventing a second style.
const CREATE_CONFIG_PROPERTY_MUTATION = {
  operationName: "CreateConfigProperty",
  root: "ConfigProperty",
  inputType: "ConfigPropertyInput!",
  fields: `status msg data desc`,
  mutation: true
};

// ─── Registration Map ─────────────────────────────────────────────────────────

export const GQL_CONFIG_PROPERTY = {
  // The create path is a literal segment: `/config_properties/key/:propKey` cannot match it, and
  // declaring it first keeps that independent of the matcher's iteration order.
  "/config_properties/add": {
    POST: CREATE_CONFIG_PROPERTY_MUTATION,
  },
  // The caller builds the url with encodeURIComponent(propKey). A propKey like
  // "org.config.properties" keeps its dots (they are URL-unreserved), and ":" is
  // compiled to ([^/]+), so the single segment matches.
  "/config_properties/key/:propKey": {
    GET: GET_CONFIG_PROPERTY_BY_KEY_QUERY,
    POST: SET_CONFIG_PROPERTY_BY_KEY_MUTATION,
  },
};
