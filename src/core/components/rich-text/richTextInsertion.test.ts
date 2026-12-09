// src/core/components/rich-text/richTextInsertion.test.ts
//
// Pins the Placeholder-token insertion rule against a REAL Tiptap editor:
//
//   1. the token lands at the caret, with the text on both sides intact;
//   2. a text selection is REPLACED rather than appended after;
//   3. the caret ends immediately after the token, so the next token follows it;
//   4. a token that looks like markup is inserted as TEXT, never parsed as HTML;
//   5. a caret remembered from before the editor was blurred is used, instead of
//      falling back to the document start.
//
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/react";
import { createRichTextExtensions } from "./richTextEditorExtensions";
import { insertPlainTextAtSelection } from "./richTextInsertion";
import { findTextTokens } from "./richTextTokens";

let editor: Editor | null = null;

const createEditor = (content: string): Editor => {
  const element = document.createElement("div");
  document.body.appendChild(element);
  editor = new Editor({ element, extensions: createRichTextExtensions(), content });
  return editor;
};

/** Put the caret at character `offset` of the first paragraph. */
const placeCaret = (instance: Editor, from: number, to: number = from): void => {
  instance.commands.setTextSelection({ from, to });
};

afterEach(() => {
  editor?.destroy();
  editor = null;
  document.body.innerHTML = "";
});

describe("insertPlainTextAtSelection", () => {
  it("inserts at the caret, keeping the text on both sides", () => {
    const instance = createEditor("<p>Dear ,</p>");
    // "Dear " is 5 characters; position 1 is just inside the paragraph.
    placeCaret(instance, 6);

    insertPlainTextAtSelection(instance, "{{customerName}}");

    // The separator space is part of the rule: it is what keeps the caret out of
    // the badge (see the helper's doc comment).
    expect(instance.getHTML()).toBe("<p>Dear {{customerName}} ,</p>");
  });

  it("leaves the caret past the token, so the badge can be drawn at once", () => {
    const instance = createEditor("<p>Dear ,</p>");
    placeCaret(instance, 6);

    insertPlainTextAtSelection(instance, "{{customerName}}");

    const token = findTextTokens("Dear {{customerName}} ,", 1)[0];
    expect(instance.state.selection.from).toBeGreaterThan(token.to);
    // One space between the token and the caret.
    expect(instance.state.selection.from).toBe(token.to + 1);
  });

  it("replaces the current text selection instead of appending", () => {
    const instance = createEditor("<p>Case placeholder requires attention</p>");
    // Select the word "placeholder" (character offsets 6..17 inside the paragraph).
    placeCaret(instance, 6, 17);

    insertPlainTextAtSelection(instance, "{{caseId}}");

    // A space already followed the selection, so none is added.
    expect(instance.getHTML()).toBe("<p>Case {{caseId}} requires attention</p>");
  });

  it("leaves the caret after the separator so a second field follows it", () => {
    const instance = createEditor("<p>Hi</p>");
    // End of the paragraph's text: position 1 is inside, "Hi" is 2 characters.
    placeCaret(instance, 3);

    insertPlainTextAtSelection(instance, "{{a}}");
    // No caret is set by hand between the calls: the insertion itself moves it.
    insertPlainTextAtSelection(instance, "{{b}}");

    expect(instance.getHTML()).toBe("<p>Hi{{a}} {{b}} </p>");
  });

  it("inserts a markup-looking token as literal text", () => {
    const instance = createEditor("<p>x</p>");
    placeCaret(instance, 2);

    insertPlainTextAtSelection(instance, "<b>{{notBold}}</b>");

    const html = instance.getHTML();
    expect(html).toContain("&lt;b&gt;");
    expect(html).not.toContain("<strong>");
    expect(html).not.toContain("<b>");
  });

  it("uses the remembered caret when the editor is not focused", () => {
    const instance = createEditor("<p>Dear ,</p>");
    placeCaret(instance, 6);
    const remembered = { from: 6, to: 6 };
    // The Placeholder Selector has focus, not the editor — which is exactly the
    // state the component hands over.
    instance.view.dom.blur();

    insertPlainTextAtSelection(instance, "{{assigneeName}}", remembered);

    expect(instance.getHTML()).toBe("<p>Dear {{assigneeName}} ,</p>");
  });

  it("is a no-op for an empty token", () => {
    const instance = createEditor("<p>unchanged</p>");
    placeCaret(instance, 3);

    insertPlainTextAtSelection(instance, "");

    expect(instance.getHTML()).toBe("<p>unchanged</p>");
  });
});
