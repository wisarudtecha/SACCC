// @vitest-environment jsdom
//
// The reading pane. Two bodies decide what a person actually sees, and both are exercised here
// with the shapes the API really returns: a plain-text body with CRLF and ">" quoting (from the
// captured payload) and an HTML body with a wide table and inline styling.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import MessageBodyRenderer from "./MessageBodyRenderer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  isLoading: false,
  t: (key: string) => key
};

let container: HTMLDivElement;
let root: Root;

const render = async (body: string): Promise<void> => {
  await act(async () => {
    root.render(
      <LanguageContext.Provider value={languageValue}>
        <MessageBodyRenderer body={body} ariaLabel="Message body" />
      </LanguageContext.Provider> as ReactNode
    );
  });
  await act(async () => {
    await Promise.resolve();
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

/** The shape captured in src/core/mocks/messageHistoryCURL.sh. */
const PLAIN_TEXT_BODY =
  "Reply  scenario test and full body message\r\n\r\n" +
  "ในวันที่ พฤหัส 17 ธ.ค. 2026 เวลา 11:47 น. SuperApp - Lotus <\r\n" +
  "callvoice.aws.aeon.nonprd@gmail.com> เขียนว่า:\r\n\r\n" +
  "> Case Number : D261217-00002\r\n> Case Type : Accident\r\n>\r\n";

describe("MessageBodyRenderer — plain text", () => {
  it("preserves the body's line breaks and quoting", async () => {
    await render(PLAIN_TEXT_BODY);
    const region = container.querySelector("[role='region']");
    expect(region).not.toBeNull();
    // `whitespace-pre-wrap` is what keeps CRLF, blank lines and ">" indentation visible.
    expect(region?.innerHTML).toContain("whitespace-pre-wrap");
    expect(region?.textContent).toContain("> Case Number : D261217-00002");
  });

  it("shows the text, not a parsed document, when the body only mentions tags", async () => {
    await render("Use <b> to bold");
    const region = container.querySelector("[role='region']");
    expect(region?.querySelector("b")).toBeNull();
    expect(region?.textContent).toBe("Use <b> to bold");
  });

  it("does not widen the layout for a long unbroken run", async () => {
    await render("x".repeat(500));
    const region = container.querySelector("[role='region']");
    expect(region?.innerHTML).toContain("break-words");
  });
});

describe("MessageBodyRenderer — html", () => {
  it("renders an HTML body as elements", async () => {
    await render("<p>Hello</p><ul><li>one</li></ul>");
    const region = container.querySelector("[role='region']");
    expect(region?.querySelector("p")?.textContent).toBe("Hello");
    expect(region?.querySelector("li")?.textContent).toBe("one");
  });

  it("keeps a wide table inside a scrollable container", async () => {
    await render('<table width="600"><tr><td>wide</td></tr></table>');
    const region = container.querySelector("[role='region']");
    expect(region?.querySelector("[class*='overflow-x-auto']")).not.toBeNull();
    expect(region?.querySelector("td")?.textContent).toBe("wide");
  });

  it("tells the reader once when images were refused", async () => {
    await render('<p>logo</p><img src="https://tracker.example/p.gif">');
    const text = container.textContent ?? "";
    // The notice is the catalog key here because `t` echoes its input in this harness; the
    // real wording is verified against public/i18n by messageHistoryI18n.test.ts.
    const mentions = text.split("message_history.body.images_blocked").length - 1;
    expect(mentions).toBe(1);
    expect(container.querySelector("img")).toBeNull();
  });

  it("says nothing about images when there were none", async () => {
    await render("<p>no images here</p>");
    expect(container.textContent ?? "").not.toContain("message_history.body.images_blocked");
  });
});

describe("MessageBodyRenderer — empty body", () => {
  it("renders the region without crashing on an empty body", async () => {
    await render("");
    const region = container.querySelector("[role='region']");
    expect(region).not.toBeNull();
    expect((region?.textContent ?? "").trim()).toBe("");
  });
});
