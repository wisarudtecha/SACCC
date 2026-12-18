// src/cms/utils/caseMessageChannel.ts
//
// The channel of a message, for display.
//
// `channel` arrives as free text from the backend ("email" today). A chip that showed a key the
// catalog does not have would render a dotted path, and a chip that showed nothing at all would be
// worse — so an unknown value renders ITSELF, and an absent one renders nothing and the caller
// skips the chip. Adding a channel is therefore an explicit act: extend the map and add the key to
// the three catalogs, which `messageHistoryI18n.test.ts` then verifies.
export const KNOWN_CHANNEL_KEYS: Record<string, string> = {
  email: "message_history.channel.email"
};

/**
 * `translate` is the active `t`, so this module stays free of React and of the language context.
 * Returns `""` when there is nothing to show.
 */
export const readChannelLabel = (
  channel: string | null | undefined,
  translate: (key: string) => string
): string => {
  const raw = typeof channel === "string" ? channel.trim() : "";
  if (raw === "") {
    return "";
  }
  const key = KNOWN_CHANNEL_KEYS[raw.toLowerCase()];
  return key ? translate(key) : raw;
};
