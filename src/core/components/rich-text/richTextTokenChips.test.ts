// src/core/components/rich-text/richTextTokenChips.test.ts
//
// Pins the four properties the token badge has to hold at once, on a REAL editor:
//
//   1. the document — and therefore the HTML sent to the backend — is still the
//      plain `{{key}}` token, with no wrapper element;
//   2. the ADMIN sees the translated label, not the braces;
//   3. the × deletes exactly that token;
//   4. the badge is ordinary text, so it formats like the rest of the body.
//
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/react";
import { createRichTextExtensions } from "./richTextEditorExtensions";

const labels: Record<string, string> = {
  country: "ประเทศ",
  id: "เลขที่เคส"
};

let editor: Editor | null = null;

const createEditor = (content: string): Editor => {
  const element = document.createElement("div");
  document.body.appendChild(element);
  editor = new Editor({
    element,
    extensions: createRichTextExtensions({
      resolveTokenLabel: (key) => labels[key] ?? null,
      renderTokenRemoveLabel: (label) => `Remove ${label}`
    }),
    content
  });
  return editor;
};

const badge = (): HTMLElement | null => document.querySelector<HTMLElement>(".rc-token");

/** Press a real key on the editor, so ProseMirror's own keydown path runs. */
const pressKey = (instance: Editor, key: string): KeyboardEvent => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  instance.view.dom.dispatchEvent(event);
  return event;
};
const typeBackspace = (instance: Editor) => pressKey(instance, "Backspace");
const typeDelete = (instance: Editor) => pressKey(instance, "Delete");

afterEach(() => {
  editor?.destroy();
  editor = null;
  document.body.innerHTML = "";
});

describe("token badges", () => {
  it("shows the translated label while the document keeps the raw token", () => {
    const instance = createEditor("<p>Dear {{country}},</p>");

    // 1. What goes to the backend.
    expect(instance.getHTML()).toBe("<p>Dear {{country}},</p>");
    // 2. What the admin reads: the decoration carries the label, and the CSS shows
    //    it in place of the braces that are still in the text.
    expect(badge()?.getAttribute("data-label")).toBe("ประเทศ");
    expect(badge()?.getAttribute("data-token-key")).toBe("country");
    expect(badge()?.textContent).toBe("{{country}}");
  });

  it("deletes exactly that token when its × is pressed", () => {
    const instance = createEditor("<p>Dear {{country}} and {{id}},</p>");

    const controls = document.querySelectorAll<HTMLElement>(".rc-token__remove");
    expect(controls).toHaveLength(2);

    controls[0].dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));

    expect(instance.getHTML()).toBe("<p>Dear  and {{id}},</p>");
    // The other badge is untouched.
    expect(document.querySelectorAll(".rc-token")).toHaveLength(1);
  });

  it("formats like ordinary text, and stays a badge while it is selected", () => {
    const instance = createEditor("<p>Dear {{country}},</p>");
    // Positions: the paragraph's text starts at 1, "Dear " is 5 characters.
    instance.commands.setTextSelection({ from: 6, to: 17 });

    // Selecting the field is how the admin bolds it, so the badge must still be a
    // badge here — only tinted (`--selected`), never its raw `{{country}}`.
    expect(badge()?.classList.contains("rc-token--selected")).toBe(true);
    expect(badge()?.textContent).toBe("{{country}}");

    instance.chain().focus().toggleBold().run();

    expect(instance.getHTML()).toBe("<p>Dear <strong>{{country}}</strong>,</p>");
    expect(document.querySelector("strong .rc-token")?.getAttribute("data-label")).toBe("ประเทศ");
  });

  it("never shows the raw key, even with the caret on the token", () => {
    // A token is always a badge: no action (caret, selection, formatting) turns it
    // back into `{{country}}`.
    const instance = createEditor("<p>Dear {{country}},</p>");

    instance.commands.setTextSelection(17);
    expect(badge()).not.toBeNull();
    expect(badge()?.textContent).toBe("{{country}}");

    instance.commands.setTextSelection({ from: 6, to: 17 });
    expect(badge()).not.toBeNull();

    instance.commands.setTextSelection(1);
    expect(badge()).not.toBeNull();
  });

  it("deletes the whole token on Backspace, never one brace at a time", () => {
    const instance = createEditor("<p>Dear {{country}},</p>");
    // Caret at the token's end, which is where clicking its right edge puts it.
    instance.commands.setTextSelection(17);

    typeBackspace(instance);

    expect(instance.getHTML()).toBe("<p>Dear ,</p>");
    expect(document.querySelector(".rc-token")).toBeNull();
  });

  it("takes the token's separator space with it", () => {
    // This is the shape the picker produces: token, one space, caret after it.
    const instance = createEditor("<p>Dear {{country}} ,</p>");
    instance.commands.setTextSelection(17);

    typeBackspace(instance);

    expect(instance.getHTML()).toBe("<p>Dear ,</p>");
  });

  it("deletes the token forwards when Delete is pressed before it", () => {
    const instance = createEditor("<p>Dear {{country}},</p>");
    instance.commands.setTextSelection(6);

    typeDelete(instance);

    expect(instance.getHTML()).toBe("<p>Dear ,</p>");
  });

  it("does not intercept a delete that is not on a token", () => {
    const instance = createEditor("<p>Dear {{country}},</p>");
    // Between "e" and "a" in "Dear": ordinary text, so the key must reach the
    // browser's own editing (jsdom performs none, hence the unchanged document —
    // the assertion that matters is that we did not swallow it).
    instance.commands.setTextSelection(3);

    const event = typeBackspace(instance);

    expect(event.defaultPrevented).toBe(false);
    expect(instance.getHTML()).toBe("<p>Dear {{country}},</p>");
  });

  it("leaves an unknown key as plain text instead of an empty badge", () => {
    const instance = createEditor("<p>Dear {{unmapped}},</p>");

    expect(document.querySelector(".rc-token")).toBeNull();
    expect(instance.getHTML()).toBe("<p>Dear {{unmapped}},</p>");
  });

  it("leaves a half-typed token alone until it is complete", () => {
    createEditor("<p>Dear {{country</p>");

    expect(document.querySelector(".rc-token")).toBeNull();
  });
});
