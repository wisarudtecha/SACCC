// Guards the GraphQL root the email-integration endpoints resolve to. The live BFF exposes
// GetEmailIntegration / SetEmailIntegration (and later TestEmailIntegration) under `ConfigProperty`
// only — an `OrganizationIntegration` root does not exist, and with `VITE_USE_GRAPHQL="true"`
// there is no REST fallback: a wrong root is a hard failure on every read and save.
//
// Re-verified against cc-bff-stg on 2026-12-21 by introspection (Query.ConfigProperty /
// Mutation.ConfigProperty; `__type(name: "OrganizationIntegrationQuery")` returns null).
import { describe, expect, it } from "vitest";
import { buildGraphQLQuery } from "@/core/utils/gqlMapper";
import { GQL_EMAIL_INTEGRATION } from "./emailIntegrationQueries";

const entry = GQL_EMAIL_INTEGRATION["/organization/integrations/email"];
const testEntry = GQL_EMAIL_INTEGRATION["/organization/integrations/email/test"];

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

  it("maps TestEmailIntegration (POST /email/test) under the ConfigProperty root", () => {
    expect(testEntry.POST).toMatchObject({
      operationName: "TestEmailIntegration",
      root: "ConfigProperty",
      inputType: "EmailIntegrationInput!",
      mutation: true,
    });
  });

  it("keeps explicit empty/null IMAP values on Set and Test so a clear reaches the server", () => {
    const body = {
      provider: "smtp",
      host: "smtp.example.com",
      port: 587,
      username: "user",
      password: "secret",
      fromEmail: "ops@example.com",
      fromName: "",
      secure: false,
      active: true,
      imapHost: "",
      imapPort: null,
    };

    for (const [url, method] of [
      ["/organization/integrations/email", "PUT"],
      ["/organization/integrations/email/test", "POST"],
    ] as const) {
      const result = buildGraphQLQuery({ url, method, body });
      expect(result).not.toBeNull();
      const input = result!.variables.input as Record<string, unknown>;
      // The mapper strips "" and null by default; `preserveInputFields` is what keeps a clear.
      expect(input).toHaveProperty("imapHost", "");
      expect(input).toHaveProperty("imapPort", null);
    }
  });
});
