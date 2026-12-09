// src/core/components/rich-text/richTextTokens.ts
//
// Finding `{{key}}` tokens in the editor's text, as plain ranges.
//
// This is the whole reason the token keeps its wire format: the DOCUMENT holds the
// literal text the backend expects (`{{country}}`), and the editor only draws a
// badge over that range. Nothing is converted, so `getHTML()` and the Copy button
// both still produce `<p>Dear {{country}}</p>`.
//
// Kept free of Tiptap/ProseMirror so it can be tested in the node environment; the
// decoration plugin is the only caller and just maps these ranges to decorations.

/** One token found in a text run. Offsets are absolute document positions. */
export interface TextToken {
  /** Variable key inside the braces, e.g. `country`. */
  key: string;
  /** Document position of the opening `{`. */
  from: number;
  /** Document position just past the closing `}`. */
  to: number;
}

/**
 * Matches `{{key}}`. The character class is deliberately conservative — letters,
 * digits, `_`, `.` and `-` — because the backend's keys are camelCase identifiers
 * and a looser pattern would turn `{{ a b }}` or a half-typed `{{` into a badge.
 */
const TOKEN_PATTERN = /\{\{([A-Za-z0-9_.-]+)\}\}/g;

/**
 * Find every token in `text`, which starts at document position `offset`.
 *
 * A token split across two text nodes (because a mark boundary fell inside it)
 * cannot be found here; that is a real but rare editing state and the text simply
 * stays as text until it is retyped.
 */
export const findTextTokens = (text: string, offset: number): TextToken[] => {
  if (!text || text.indexOf("{{") === -1) {
    return [];
  }

  const tokens: TextToken[] = [];
  // A fresh regex per call: the shared one is stateful (`lastIndex`) and reusing it
  // across calls would skip tokens.
  const pattern = new RegExp(TOKEN_PATTERN.source, "g");
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    tokens.push({
      key: match[1],
      from: offset + match.index,
      to: offset + match.index + match[0].length
    });
  }
  return tokens;
};
