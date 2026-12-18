// The channel is free text from the backend. Today every row says "email"; the next channel
// (sms, phone, chat) must degrade to its raw value rather than to a blank chip, so the map is
// deliberately a lookup and not a closed union.
import { describe, expect, it } from "vitest";
import { KNOWN_CHANNEL_KEYS, readChannelLabel } from "./caseMessageChannel";

const translate = (key: string): string => `t:${key}`;

describe("readChannelLabel", () => {
  it("maps the known email channel to its catalog key", () => {
    expect(readChannelLabel("email", translate)).toBe("t:message_history.channel.email");
  });

  it("matches a known channel regardless of case and surrounding space", () => {
    expect(readChannelLabel("  EMAIL ", translate)).toBe("t:message_history.channel.email");
  });

  it("returns the raw value for an unknown channel, trimmed", () => {
    expect(readChannelLabel(" sms ", translate)).toBe("sms");
  });

  it("returns an empty string for a missing or blank channel", () => {
    // The components skip the chip entirely when this is empty: an empty chip is a lie.
    expect(readChannelLabel("", translate)).toBe("");
    expect(readChannelLabel("   ", translate)).toBe("");
    expect(readChannelLabel(null, translate)).toBe("");
    expect(readChannelLabel(undefined, translate)).toBe("");
  });

  it("keeps exactly one known key, so a new channel is a deliberate addition", () => {
    expect(KNOWN_CHANNEL_KEYS).toEqual({ email: "message_history.channel.email" });
  });
});
