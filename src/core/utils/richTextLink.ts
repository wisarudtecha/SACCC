// src/core/utils/richTextLink.ts
//
// URL policy for hyperlinks created in the Rich Text Editor.
//
// The editor is the one place in the app that turns user input into an `href`, so
// it is also the place that has to answer "may this become a link at all?". The
// answer is a scheme allow-list: `javascript:`, `data:`, `vbscript:` and every
// other scheme are refused, and a value with no scheme at all is only accepted
// when it is recognisably a host name (upgraded to https), never guessed at.
//
// Note the division of responsibility: this keeps the AUTHORED link sane, it is
// not the app's XSS boundary. Stored HTML is never injected into this app's DOM
// (no `dangerouslySetInnerHTML`), and the backend sanitises before sending, which
// is where the real enforcement lives (see §9 of the implementation prompt).
//
// Control characters are stripped BEFORE the scheme is read, because `java\nscript:`
// is a working bypass in browsers that ignore embedded newlines in an href.

/** Schemes a link in an email body may use. */
export const SAFE_LINK_PROTOCOLS = ["http", "https", "mailto", "tel"] as const;

const SCHEME_PATTERN = /^([a-zA-Z][a-zA-Z0-9+.-]*):/;
const HOST_NAME_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?:[/?#]\S*)?$/i;

/**
 * Drop C0/C1 control characters.
 *
 * Written as a loop rather than a character-class regex on purpose: ESLint's
 * `no-control-regex` refuses the regex form, and disabling a real safety rule to
 * write a safety check is the wrong trade. The characters are dropped because
 * browsers ignore embedded newlines and tabs inside an href, which makes
 * `java\nscript:alert(1)` a working bypass of a naive scheme check.
 */
const stripControlCharacters = (value: string): string => {
  let result = "";
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint <= 0x1f || codePoint === 0x7f) {
      continue;
    }
    result += character;
  }
  return result;
};

/**
 * Turn what the user typed into an href, or `null` when it must not become one.
 *
 * - `https://…`, `http://…`, `mailto:…`, `tel:…` are kept as typed.
 * - `example.com/path` (no scheme, but a real host) becomes `https://example.com/path`.
 * - `//example.com` becomes `https://example.com`.
 * - Anything else without a scheme, and every other scheme, is refused.
 */
export const normalizeSafeLinkUrl = (input: string): string | null => {
  if (typeof input !== "string") {
    return null;
  }

  const cleaned = stripControlCharacters(input).trim();
  if (!cleaned) {
    return null;
  }

  const scheme = SCHEME_PATTERN.exec(cleaned);
  if (scheme) {
    const protocol = scheme[1].toLowerCase();
    return (SAFE_LINK_PROTOCOLS as readonly string[]).includes(protocol) ? cleaned : null;
  }

  // A protocol-relative URL is the author telling us the scheme is "whatever the
  // reader uses"; email is read over https, so make that explicit.
  if (cleaned.startsWith("//") && cleaned.length > 2) {
    return `https:${cleaned}`;
  }

  if (HOST_NAME_PATTERN.test(cleaned)) {
    return `https://${cleaned}`;
  }

  return null;
};

/** Whether a stored href is safe to keep as a link. Used when re-reading content. */
export const isSafeLinkUrl = (input: string | null | undefined): boolean =>
  typeof input === "string" && normalizeSafeLinkUrl(input) !== null;
