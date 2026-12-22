import { describe, expect, it } from "vitest";
import {
  RICH_TEXT_BACKGROUND_COLORS,
  RICH_TEXT_TEXT_COLORS,
  isRichTextSpanStyleRepresentable,
  normalizeRichTextColor,
  readRichTextSpanStyle
} from "./richTextColors";

describe("rich text colour palette", () => {
  it("has no duplicate values inside either palette", () => {
    expect(new Set(RICH_TEXT_TEXT_COLORS.map(option => option.value)).size).toBe(
      RICH_TEXT_TEXT_COLORS.length
    );
    expect(new Set(RICH_TEXT_BACKGROUND_COLORS.map(option => option.value)).size).toBe(
      RICH_TEXT_BACKGROUND_COLORS.length
    );
  });

  it("keeps palette values as six-digit lower-case hex", () => {
    for (const option of [...RICH_TEXT_TEXT_COLORS, ...RICH_TEXT_BACKGROUND_COLORS]) {
      expect(option.value, option.labelKey).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("accepts palette values regardless of case and surrounding whitespace", () => {
    expect(normalizeRichTextColor("text", "  #B91C1C ")).toBe("#b91c1c");
    expect(normalizeRichTextColor("background", "#FEF08A")).toBe("#fef08a");
  });

  it("accepts opaque rgb()/rgba() equivalents of palette values", () => {
    expect(normalizeRichTextColor("text", "rgb(185, 28, 28)")).toBe("#b91c1c");
    expect(normalizeRichTextColor("text", "rgb(185 28 28)")).toBe("#b91c1c");
    expect(normalizeRichTextColor("text", "rgba(185, 28, 28, 1)")).toBe("#b91c1c");
    // A short hex is expanded before the palette lookup; if the expansion is not a
    // palette value it is refused like any other non-palette colour.
    expect(normalizeRichTextColor("text", "#b9c")).toBeNull();
  });

  it("refuses values outside the role's palette", () => {
    expect(normalizeRichTextColor("text", "#ff0000")).toBeNull();
    expect(normalizeRichTextColor("background", "#1f2937")).toBeNull();
    expect(normalizeRichTextColor("text", "red")).toBeNull();
    expect(normalizeRichTextColor("text", "rgb(256, 0, 0)")).toBeNull();
    expect(normalizeRichTextColor("background", "url(javascript:alert(1))")).toBeNull();
    expect(normalizeRichTextColor("text", "rgba(185, 28, 28, 0.5)")).toBeNull();
    expect(normalizeRichTextColor("text", null)).toBeNull();
  });
});

describe("readRichTextSpanStyle", () => {
  it("reads both supported declarations from one style attribute", () => {
    expect(readRichTextSpanStyle("color: #b91c1c; background-color: #fef08a")).toEqual({
      color: "#b91c1c",
      backgroundColor: "#fef08a",
      hasUnsupportedDeclaration: false
    });
  });

  it("reports an empty or absent style as neither colour nor unsupported", () => {
    expect(readRichTextSpanStyle("")).toEqual({
      color: null,
      backgroundColor: null,
      hasUnsupportedDeclaration: false
    });
    expect(readRichTextSpanStyle(null)).toEqual({
      color: null,
      backgroundColor: null,
      hasUnsupportedDeclaration: false
    });
  });

  it("flags any non-colour property as unsupported", () => {
    expect(readRichTextSpanStyle("color: #b91c1c; font-size: 16px").hasUnsupportedDeclaration).toBe(
      true
    );
    expect(readRichTextSpanStyle("text-align: center").hasUnsupportedDeclaration).toBe(true);
    expect(readRichTextSpanStyle("background-image: url(https://evil.test/x.png)").hasUnsupportedDeclaration).toBe(
      true
    );
  });

  it("flags a malformed declaration and a non-palette colour value", () => {
    expect(readRichTextSpanStyle("color #b91c1c").hasUnsupportedDeclaration).toBe(true);
    expect(readRichTextSpanStyle("color: #ff0000").hasUnsupportedDeclaration).toBe(true);
    expect(readRichTextSpanStyle("color: red").hasUnsupportedDeclaration).toBe(true);
    expect(readRichTextSpanStyle("position: fixed").hasUnsupportedDeclaration).toBe(true);
  });

  it("knows when a style is exactly representable", () => {
    expect(isRichTextSpanStyleRepresentable("color: #1d4ed8")).toBe(true);
    expect(isRichTextSpanStyleRepresentable("background-color: #bfdbfe")).toBe(true);
    expect(isRichTextSpanStyleRepresentable("")).toBe(false);
    expect(isRichTextSpanStyleRepresentable("color: #1d4ed8; color: #b91c1c")).toBe(true);
    expect(isRichTextSpanStyleRepresentable("color: #1d4ed8; font-size: 16px")).toBe(false);
  });
});
