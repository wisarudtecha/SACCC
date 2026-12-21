// Guards the GraphQL root the email-integration endpoints resolve to. The live BFF exposes
// GetEmailIntegration / SetEmailIntegration (and later TestEmailIntegration) under `ConfigProperty`
// only — an `OrganizationIntegration` root does not exist, and with `VITE_USE_GRAPHQL="true"`
// there is no REST fallback: a wrong root is a hard failure on every read and save.
//
// Re-verified against cc-bff-stg on 2026-12-21 by introspection (Query.ConfigProperty /
// Mutation.ConfigProperty; `__type(name: "OrganizationIntegrationQuery")` returns null).
import { describe, expect, it } from "vitest";
import { GQL_EMAIL_INTEGRATION } from "./emailIntegrationQueries";

const entry = GQL_EMAIL_INTEGRATION["/organization/integrations/email"];

describe("emailIntegrationQueries", () => {
  it("maps GetEmailIntegration under the ConfigProperty root", () => {
    expect(entry.GET).toMatchObject({
      operationName: "GetEmailIntegration",
      root: "ConfigProperty",
    });
  });

  it("maps SetEmailIntegration under the ConfigProperty root", () => {
    expect(entry.PUT).toMatchObject({
      operationName: "SetEmailIntegration",
      root: "ConfigProperty",
      inputType: "EmailIntegrationInput!",
      mutation: true,
    });
  });
});
