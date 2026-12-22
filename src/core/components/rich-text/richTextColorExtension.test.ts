// src/core/components/rich-text/richTextColorExtension.test.ts
//
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/react";
import { createRichTextExtensions } from "./richTextEditorExtensions";
import { readRichTextSpanStyle } from "@/core/utils/richTextColors";

let editor: Editor | null = null;

const createEditor = (content: string): Editor => {
  const element = document.createElement("div");
  document.body.appendChild(element);
  editor = new Editor({
    element,
    extensions: createRichTextExtensions(),
    content
  });
  return editor;
};

const styleOfSpan = (instance: Editor) => {
  const container = document.createElement("div");
  container.innerHTML = instance.getHTML();
  return readRichTextSpanStyle(container.querySelector("span")?.getAttribute("style"));
};

afterEach(() => {
  editor?.destroy();
  editor = null;
});

describe("RichTextColor extension commands", () => {
  it("applies colour and background to the selection, keeping both attributes", () => {
    const instance = createEditor("<p>hello</p>");
    instance.commands.selectAll();

    expect(instance.chain().setRichTextTextColor("#b91c1c").run()).toBe(true);
    expect(instance.chain().setRichTextBackgroundColor("#fef08a").run()).toBe(true);

    expect(styleOfSpan(instance)).toEqual({
      color: "#b91c1c",
      backgroundColor: "#fef08a",
      hasUnsupportedDeclaration: false
    });
  });

  it("refuses a colour outside the palette and leaves the document untouched", () => {
    const instance = createEditor("<p>hello</p>");
    instance.commands.selectAll();

    expect(instance.chain().setRichTextTextColor("#ff0000").run()).toBe(false);
    expect(instance.chain().setRichTextBackgroundColor("#ff0000").run()).toBe(false);
    expect(instance.getHTML()).toBe("<p>hello</p>");
  });

  it("removes one colour while keeping the other, then prunes the empty span", () => {
    const instance = createEditor("<p>hello</p>");
    instance.commands.selectAll();
    instance.chain().setRichTextTextColor("#b91c1c").run();
    instance.chain().setRichTextBackgroundColor("#fef08a").run();

    instance.chain().unsetRichTextTextColor().run();
    expect(styleOfSpan(instance)).toEqual({
      color: null,
      backgroundColor: "#fef08a",
      hasUnsupportedDeclaration: false
    });

    instance.chain().unsetRichTextBackgroundColor().run();
    expect(instance.getHTML()).toBe("<p>hello</p>");
  });
});
