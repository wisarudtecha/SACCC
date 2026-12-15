// The Email integration codec: decode (read), encode (write), validate.
//
// UNVERIFIED SHAPE — READ FIRST. `src/core/mocks/emailIntegration.payload.json` was written from
// the documented `EmailIntegrationInput` fields, NOT captured from a live authenticated
// `GetEmailIntegration` response (this session has no token; the anonymous probe only proves the
// 401 envelope). The decoder below is therefore tolerant by design: unknown keys are ignored,
// strings are trimmed, and `port` accepts a number or a numeric string. Before treating any field
// name as fact, capture a real response into that fixture — a hand-written fixture is exactly how
// a guessed payload passed dozens of green tests in this repo before.
//
// The two contracts this file pins, both of which fail silently when broken:
//
//   1. A BLANK PASSWORD IS NOT AN EMPTY PASSWORD. `password` is omitted from the write body
//      when the admin typed nothing, because the value is never readable — sending `""` would
//      overwrite the stored secret. (The GraphQL mapper strips `""` on its transport, REST does
//      not, so the omission has to be here.)
//   2. VALIDATION RETURNS i18n KEYS, not sentences, keyed by the dotted field path — the same
//      convention as `validateOrgMapSettings`.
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
  it("starts disabled, on the submission port, with no stored password", () => {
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
      hasPassword: false,
    });
  });
});

describe("decodeEmailIntegration", () => {
  it("decodes the fixture without inventing or losing a field", () => {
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
    expect(decoded?.hasPassword).toBe(captured.hasPassword);
  });

  it("returns null for a payload that is not a plain object", () => {
    expect(decodeEmailIntegration(null)).toBeNull();
    expect(decodeEmailIntegration([])).toBeNull();
    expect(decodeEmailIntegration("smtp")).toBeNull();
    expect(decodeEmailIntegration(undefined)).toBeNull();
  });

  it("coerces a numeric-string port and reports hasPassword from any stored password", () => {
    const decoded = decodeEmailIntegration({ port: "587", password: "secret" });
    expect(decoded?.port).toBe(587);
    expect(decoded?.hasPassword).toBe(true);
  });

  it("trims string fields", () => {
    expect(decodeEmailIntegration({ host: "  smtp.gmail.com  " })?.host).toBe("smtp.gmail.com");
  });

  it("falls back to defaults for absent fields instead of throwing", () => {
    const decoded = decodeEmailIntegration({});
    expect(decoded).toMatchObject({ provider: "smtp", port: 587, active: false, hasPassword: false });
  });

  it("accepts string booleans from a transport that stringifies them", () => {
    expect(decodeEmailIntegration({ secure: "true", active: "false" })).toMatchObject({
      secure: true,
      active: false,
    });
  });
});

describe("encodeEmailIntegrationInput", () => {
  it("omits password when nothing was typed", () => {
    const input = encodeEmailIntegrationInput(buildDefaultEmailIntegrationSettings(), "   ");
    expect("password" in input).toBe(false);
  });

  it("sends the trimmed typed password and never hasPassword", () => {
    const draft = { ...buildDefaultEmailIntegrationSettings(), hasPassword: true };
    const input = encodeEmailIntegrationInput(draft, " new-secret ");
    expect(input.password).toBe("new-secret");
    expect("hasPassword" in input).toBe(false);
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
    fromEmail: "ops@example.com",
  };

  it("accepts a complete configuration", () => {
    expect(validateEmailIntegration(valid)).toEqual({});
  });

  it("requires a host", () => {
    expect(validateEmailIntegration({ ...valid, host: "   " }).host).toBe(
      "settings.email.validation.host_required"
    );
  });

  it("rejects a non-integer or out-of-range port", () => {
    expect(validateEmailIntegration({ ...valid, port: Number.NaN }).port).toBe(
      "settings.email.validation.port_range"
    );
    expect(validateEmailIntegration({ ...valid, port: EMAIL_PORT_MIN - 1 }).port).toBe(
      "settings.email.validation.port_range"
    );
    expect(validateEmailIntegration({ ...valid, port: EMAIL_PORT_MAX + 1 }).port).toBe(
      "settings.email.validation.port_range"
    );
    expect(validateEmailIntegration({ ...valid, port: 587.5 }).port).toBe(
      "settings.email.validation.port_range"
    );
  });

  it("requires a valid from address, tolerating surrounding whitespace", () => {
    expect(validateEmailIntegration({ ...valid, fromEmail: "" }).fromEmail).toBe(
      "settings.email.validation.from_email_required"
    );
    expect(validateEmailIntegration({ ...valid, fromEmail: "not-an-email" }).fromEmail).toBe(
      "settings.email.validation.from_email_invalid"
    );
    expect(validateEmailIntegration({ ...valid, fromEmail: "  ops@example.com  " }).fromEmail).toBeUndefined();
  });

  it("rejects an over-long from name", () => {
    expect(validateEmailIntegration({ ...valid, fromName: "x".repeat(101) }).fromName).toBe(
      "settings.email.validation.from_name_too_long"
    );
  });

  it("reports every invalid field at once, so one Save surfaces them all", () => {
    const errors = validateEmailIntegration({
      ...buildDefaultEmailIntegrationSettings(),
      host: "",
      port: 0,
      fromEmail: "nope",
    });
    expect(Object.keys(errors).sort()).toEqual(["fromEmail", "host", "port"]);
  });
});
