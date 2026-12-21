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
// The read fixture `src/core/mocks/emailIntegration.payload.json` is the real data object captured
// from `ConfigProperty.GetEmailIntegration` on staging (2026-12-21), so the field names below are
// observed rather than guessed.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EMAIL_PORT_MAX,
  EMAIL_PORT_MIN,
  buildDefaultEmailIntegrationSettings,
  decodeEmailIntegration,
  decodeEmailIntegrationTestResult,
  encodeEmailIntegrationInput,
  validateEmailIntegration,
} from "./emailIntegration";

const captured = JSON.parse(
  readFileSync("src/core/mocks/emailIntegration.payload.json", "utf8")
) as Record<string, unknown>;

// Captured from the TestEmailIntegration response example (staging, 2026-12-21).
const capturedTest = JSON.parse(
  readFileSync("src/core/mocks/emailIntegrationTest.payload.json", "utf8")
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
      imapHost: "",
      imapPort: null,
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
    expect(decoded?.imapHost).toBe(captured.imapHost);
    expect(decoded?.imapPort).toBe(captured.imapPort);
  });

  it("decodes missing IMAP fields as not configured, never as a default port", () => {
    const decoded = decodeEmailIntegration({ host: "smtp.example.com" });
    expect(decoded?.imapHost).toBe("");
    expect(decoded?.imapPort).toBeNull();
  });

  it("coerces a numeric-string imapPort and ignores an unreadable one", () => {
    expect(decodeEmailIntegration({ imapPort: "993" })?.imapPort).toBe(993);
    expect(decodeEmailIntegration({ imapPort: " 993 " })?.imapPort).toBe(993);
    expect(decodeEmailIntegration({ imapPort: "nope" })?.imapPort).toBeNull();
  });

  it("trims a surrounding-whitespace imapHost", () => {
    expect(decodeEmailIntegration({ imapHost: "  imap.example.com  " })?.imapHost).toBe(
      "imap.example.com"
    );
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
      imapHost: "  imap.example.com  ",
      imapPort: 993,
    };
    expect(encodeEmailIntegrationInput(draft, "")).toMatchObject({
      host: "smtp.example.com",
      username: "ops@example.com",
      fromEmail: "ops@example.com",
      fromName: "Ops",
      imapHost: "imap.example.com",
      imapPort: 993,
    });
  });

  it("sends null imapPort when IMAP is not configured, so a clear can reach the server", () => {
    const draft = { ...buildDefaultEmailIntegrationSettings(), imapHost: "", imapPort: null };
    const input = encodeEmailIntegrationInput(draft, "secret");
    expect("imapHost" in input).toBe(true);
    expect("imapPort" in input).toBe(true);
    expect(input.imapHost).toBe("");
    expect(input.imapPort).toBeNull();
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

  it("accepts an empty IMAP pair and a complete one", () => {
    expect(validateEmailIntegration(valid, "secret").imapHost).toBeUndefined();
    expect(validateEmailIntegration(valid, "secret").imapPort).toBeUndefined();
    const withImap = { ...valid, imapHost: "imap.gmail.com", imapPort: 993 };
    expect(validateEmailIntegration(withImap, "secret")).toEqual({});
  });

  it("requires imapHost and imapPort as a pair", () => {
    expect(validateEmailIntegration({ ...valid, imapHost: "imap.gmail.com", imapPort: null }, "secret").imapPort).toBe(
      "settings.email.validation.imap_port_required"
    );
    expect(validateEmailIntegration({ ...valid, imapHost: "  ", imapPort: 993 }, "secret").imapHost).toBe(
      "settings.email.validation.imap_host_required"
    );
  });

  it("rejects a non-integer or out-of-range imapPort when set", () => {
    expect(validateEmailIntegration({ ...valid, imapHost: "imap.example.com", imapPort: 0 }, "secret").imapPort).toBe(
      "settings.email.validation.imap_port_range"
    );
    expect(
      validateEmailIntegration({ ...valid, imapHost: "imap.example.com", imapPort: EMAIL_PORT_MAX + 1 }, "secret").imapPort
    ).toBe("settings.email.validation.imap_port_range");
    expect(
      validateEmailIntegration({ ...valid, imapHost: "imap.example.com", imapPort: 993.5 }, "secret").imapPort
    ).toBe("settings.email.validation.imap_port_range");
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

describe("decodeEmailIntegrationTestResult", () => {
  // Captured from staging 2026-12-21: a refused local port still answers status "0", msg "Success".
  const capturedFailure = {
    smtp: { ok: false, error: "dial tcp 127.0.0.1:1: connect: connection refused", latencyMs: 0 },
  };
  const capturedFailureWithImap = {
    imap: {
      ok: false,
      error: "dial tcp 127.0.0.1:1: connect: connection refused",
      latencyMs: 0,
      messageCount: 0,
    },
    smtp: { ok: false, error: "dial tcp 127.0.0.1:1: connect: connection refused", latencyMs: 0 },
  };

  it("does not treat the envelope's Success as a passed connection test", () => {
    const result = decodeEmailIntegrationTestResult(capturedFailure, "Success");
    expect(result).not.toBeNull();
    expect(result?.ok).toBe(false);
    expect(result?.smtp?.error).toContain("connection refused");
    expect(result?.message).toBe("Success");
  });

  it("requires the IMAP probe to pass when it is reported, and when IMAP was configured", () => {
    const withImap = decodeEmailIntegrationTestResult(capturedFailureWithImap, "Success", true);
    expect(withImap?.ok).toBe(false);
    expect(withImap?.imap?.messageCount).toBe(0);

    const smtpOnly = decodeEmailIntegrationTestResult({ smtp: { ok: true, latencyMs: 12 } }, "Success");
    expect(smtpOnly?.ok).toBe(true);
    expect(smtpOnly?.imap).toBeNull();

    const missingImap = decodeEmailIntegrationTestResult({ smtp: { ok: true, latencyMs: 12 } }, "Success", true);
    expect(missingImap?.ok).toBe(false);
  });

  it("keeps a passing smtp + imap pair as ok and captures messageCount/latencyMs", () => {
    const result = decodeEmailIntegrationTestResult(capturedTest, "Success");
    expect(result).toMatchObject({ ok: true, message: "Success" });
    expect(result?.smtp).toEqual({ ok: true, latencyMs: 1702 });
    expect(result?.imap).toEqual({ ok: true, latencyMs: 1780, messageCount: 139 });
  });

  it("returns null for an unrecognisable payload instead of claiming success", () => {
    expect(decodeEmailIntegrationTestResult(null)).toBeNull();
    expect(decodeEmailIntegrationTestResult([])).toBeNull();
    expect(decodeEmailIntegrationTestResult("ok")).toBeNull();
    expect(decodeEmailIntegrationTestResult({})).toBeNull();
    expect(decodeEmailIntegrationTestResult({ smtp: { ok: "true" } })).toBeNull();
  });
});
