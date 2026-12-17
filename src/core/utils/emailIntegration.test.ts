// The Email integration codec: decode (read), encode (write), validate.
//
// THE WRITE CONTRACT IS MEASURED, NOT ASSUMED (staging, 2026-12-17). `EmailIntegrationInput`
// declares `provider`, `host`, `port`, `username`, `password` and `fromEmail` as REQUIRED
// (`String!` / `Int!`). A write that omits `password` is refused outright:
//
//   Variable "$input" got invalid value {...}; Field "password" of required type "String!" was
//   not provided.
//
// So "leave the password blank to keep the stored one" is impossible: the server never returns the
// password (it comes back as an empty string) and demands one on every save. The screen therefore
// requires it each time, and the encoder always sends the key.
//
// The read fixture `src/core/mocks/emailIntegration.payload.json` is the real response captured
// after that write, so the field names below are observed rather than guessed.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EMAIL_PORT_MAX,
  EMAIL_PORT_MIN,
  buildDefaultEmailIntegrationSettings,
  decodeEmailIntegration,
  encodeEmailIntegrationInput,
  validateEmailIntegration,
} from "./emailIntegration";

const captured = JSON.parse(
  readFileSync("src/core/mocks/emailIntegration.payload.json", "utf8")
) as Record<string, unknown>;

describe("buildDefaultEmailIntegrationSettings", () => {
  it("starts disabled, on the submission port", () => {
    const defaults = buildDefaultEmailIntegrationSettings();
    expect(defaults).toMatchObject({
      provider: "smtp",
      host: "",
      port: 587,
      username: "",
      fromEmail: "",
      fromName: "",
      secure: false,
      // Sending must not look switched on before anybody configured a server.
      active: false,
    });
  });
});

describe("decodeEmailIntegration", () => {
  it("decodes the captured payload without inventing or losing a field", () => {
    const decoded = decodeEmailIntegration(captured);
    expect(decoded).not.toBeNull();
    expect(decoded?.provider).toBe(captured.provider);
    expect(decoded?.host).toBe(captured.host);
    expect(decoded?.port).toBe(Number(captured.port));
    expect(decoded?.username).toBe(captured.username);
    expect(decoded?.fromEmail).toBe(captured.fromEmail);
    expect(decoded?.fromName).toBe(captured.fromName);
    expect(decoded?.secure).toBe(captured.secure);
    expect(decoded?.active).toBe(captured.active);
  });

  it("carries no password state, because the server never returns one", () => {
    const decoded = decodeEmailIntegration(captured);
    expect(decoded && "hasPassword" in decoded).toBe(false);
    expect(decoded && "password" in decoded).toBe(false);
  });

  it("returns null for a payload that is not a plain object", () => {
    expect(decodeEmailIntegration(null)).toBeNull();
    expect(decodeEmailIntegration([])).toBeNull();
    expect(decodeEmailIntegration("smtp")).toBeNull();
    expect(decodeEmailIntegration(undefined)).toBeNull();
  });

  it("coerces a numeric-string port", () => {
    expect(decodeEmailIntegration({ port: "587" })?.port).toBe(587);
  });

  it("trims string fields", () => {
    expect(decodeEmailIntegration({ host: "  smtp.gmail.com  " })?.host).toBe("smtp.gmail.com");
  });

  it("falls back to defaults for absent fields instead of throwing", () => {
    const decoded = decodeEmailIntegration({});
    expect(decoded).toMatchObject({ provider: "smtp", port: 587, active: false });
  });

  it("accepts string booleans from a transport that stringifies them", () => {
    expect(decodeEmailIntegration({ secure: "true", active: "false" })).toMatchObject({
      secure: true,
      active: false,
    });
  });
});

describe("encodeEmailIntegrationInput", () => {
  it("always sends password, because the input type requires it", () => {
    const input = encodeEmailIntegrationInput(buildDefaultEmailIntegrationSettings(), "   ");
    expect("password" in input).toBe(true);
    expect(input.password).toBe("");
  });

  it("sends the trimmed typed password", () => {
    const draft = buildDefaultEmailIntegrationSettings();
    expect(encodeEmailIntegrationInput(draft, " new-secret ").password).toBe("new-secret");
  });

  it("trims every string field it sends", () => {
    const draft = {
      ...buildDefaultEmailIntegrationSettings(),
      host: "  smtp.example.com ",
      username: " ops@example.com ",
      fromEmail: " ops@example.com ",
      fromName: " Ops ",
    };
    expect(encodeEmailIntegrationInput(draft, "")).toMatchObject({
      host: "smtp.example.com",
      username: "ops@example.com",
      fromEmail: "ops@example.com",
      fromName: "Ops",
    });
  });
});

describe("validateEmailIntegration", () => {
  const valid = {
    ...buildDefaultEmailIntegrationSettings(),
    host: "smtp.gmail.com",
    username: "ops@example.com",
    fromEmail: "ops@example.com",
  };

  it("accepts a complete configuration", () => {
    expect(validateEmailIntegration(valid, "secret")).toEqual({});
  });

  it("requires a password, because a save without one is refused by the server", () => {
    expect(validateEmailIntegration(valid, "   ").password).toBe(
      "settings.email.validation.password_required"
    );
  });

  it("requires a host", () => {
    expect(validateEmailIntegration({ ...valid, host: "   " }, "secret").host).toBe(
      "settings.email.validation.host_required"
    );
  });

  it("requires a username, because the mapper drops an empty string from a required input", () => {
    // `buildGraphQLQuery` strips `""` (only `preserveInputFields` exempts a key), and
    // `EmailIntegrationInput.username` is `String!`. An empty username would therefore leave the
    // document WITHOUT that field and fail the whole save at the schema layer, not the resolver.
    expect(validateEmailIntegration({ ...valid, username: "   " }, "secret").username).toBe(
      "settings.email.validation.username_required"
    );
  });

  it("rejects a non-integer or out-of-range port", () => {
    expect(validateEmailIntegration({ ...valid, port: Number.NaN }, "secret").port).toBe(
      "settings.email.validation.port_range"
    );
    expect(validateEmailIntegration({ ...valid, port: EMAIL_PORT_MIN - 1 }, "secret").port).toBe(
      "settings.email.validation.port_range"
    );
    expect(validateEmailIntegration({ ...valid, port: EMAIL_PORT_MAX + 1 }, "secret").port).toBe(
      "settings.email.validation.port_range"
    );
    expect(validateEmailIntegration({ ...valid, port: 587.5 }, "secret").port).toBe(
      "settings.email.validation.port_range"
    );
  });

  it("requires a valid from address, tolerating surrounding whitespace", () => {
    expect(validateEmailIntegration({ ...valid, fromEmail: "" }, "secret").fromEmail).toBe(
      "settings.email.validation.from_email_required"
    );
    expect(validateEmailIntegration({ ...valid, fromEmail: "not-an-email" }, "secret").fromEmail).toBe(
      "settings.email.validation.from_email_invalid"
    );
    expect(
      validateEmailIntegration({ ...valid, fromEmail: "  ops@example.com  " }, "secret").fromEmail
    ).toBeUndefined();
  });

  it("rejects an over-long from name", () => {
    expect(
      validateEmailIntegration({ ...valid, fromName: "x".repeat(101) }, "secret").fromName
    ).toBe("settings.email.validation.from_name_too_long");
  });

  it("reports every invalid field at once, so one Save surfaces them all", () => {
    const errors = validateEmailIntegration(
      { ...buildDefaultEmailIntegrationSettings(), host: "", port: 0, fromEmail: "nope" },
      ""
    );
    expect(Object.keys(errors).sort()).toEqual([
      "fromEmail",
      "host",
      "password",
      "port",
      "username",
    ]);
  });
});
