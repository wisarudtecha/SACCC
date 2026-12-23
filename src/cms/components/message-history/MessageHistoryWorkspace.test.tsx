// @vitest-environment jsdom
//
// The workspace's wiring, driven the way a person drives it: the folder tabs decide which
// operation answers, a row opens the right detail, and the footer pages the server.
//
// The hook is mocked, so this file is about the component tree, not about fetching (that is
// useMessageHistory.test.tsx). `t` echoes its key here on purpose - the wording is verified
// against the real catalogs by machine in messageHistoryI18n.test.ts.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import type { CaseMessageHistoryItem } from "@/cms/types/caseMessage";
import type { UseMessageHistoryResult } from "./useMessageHistory";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const setFolderSpy = vi.fn();
const setPageSpy = vi.fn();
const setPageSizeSpy = vi.fn();
const selectSpy = vi.fn();
const retrySpy = vi.fn();
const restoreSpy = vi.fn();

let hookResult: UseMessageHistoryResult;

const makeResult = (
  overrides: Partial<UseMessageHistoryResult> = {}
): UseMessageHistoryResult => ({
  folder: "inbox",
  setFolder: setFolderSpy,
  page: 1,
  pageSize: 10,
  setPage: setPageSpy,
  setPageSize: setPageSizeSpy,
  items: [],
  totalFiltered: 0,
  totalPage: 1,
  listState: "ready",
  listError: "",
  selectedId: null,
  select: selectSpy,
  detail: null,
  detailState: "idle",
  detailError: "",
  retry: retrySpy,
  restore: restoreSpy,
  ...overrides
});

let lastHookArgs: Record<string, unknown> = {};

vi.mock("./useMessageHistory", () => ({
  DEFAULT_PAGE_SIZE: 10,
  useMessageHistory: (args: Record<string, unknown>) => {
    lastHookArgs = args;
    return hookResult;
  }
}));

import MessageHistoryWorkspace from "./MessageHistoryWorkspace";

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  isLoading: false,
  t: (key: string) => key
};

const message = (overrides: Partial<CaseMessageHistoryItem> = {}): CaseMessageHistoryItem => ({
  id: "5a94eaf9-b796-46c8-b66b-d1fbfa26a54c",
  caseId: "D261217-00002",
  channel: "email",
  direction: "inbound",
  source: "customer_reply",
  status: 1,
  description: "",
  parentMessageId: null,
  createdAt: "2026-12-17T05:04:05Z",
  data: {
    from: "apiwat.jane@gmail.com",
    to: ["callvoice.aws.aeon.nonprd@gmail.com"],
    cc: [],
    bcc: null,
    subject: "Re: Accident + D261217-00002",
    body: "Reply  scenario test and full body message"
  },
  ...overrides
});

let container: HTMLDivElement;
let root: Root;
let caseId = "";
let layout: "page" | "modal" = "page";
/** What the page would hand the workspace when the URL restored a position. */
let initialState: { folder: "inbox" | "sent"; page: number; pageSize: number; messageId: string | null } | undefined;
/** What the workspace reports back, i.e. what the page writes into the URL. */
let onStateChange: ((state: unknown) => void) | undefined;

const Probe: React.FC = () => (
  <MemoryRouter>
    <LanguageContext.Provider value={languageValue}>
    <MessageHistoryWorkspace
      caseId={caseId}
      layout={layout}
      initialState={initialState}
        onStateChange={onStateChange}
      />
    </LanguageContext.Provider>
  </MemoryRouter>
);

const flush = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
  });
};

const render = async (
  caseIdValue = "",
  layoutValue: "page" | "modal" = "page",
  options: { initial?: typeof initialState; onStateChange?: (state: unknown) => void } = {}
): Promise<void> => {
  caseId = caseIdValue;
  layout = layoutValue;
  initialState = options.initial;
  onStateChange = options.onStateChange;
  await act(async () => {
    root.render(<Probe /> as ReactNode);
  });
  await flush();
};

const text = (): string => container.textContent ?? "";

const all = <T extends Element>(selector: string): T[] =>
  Array.from(container.querySelectorAll<T>(selector));

const one = <T extends Element>(selector: string): T | null =>
  container.querySelector<T>(selector);

const click = async (element: Element): Promise<void> => {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await flush();
};

const clickButtonWithText = async (label: string): Promise<void> => {
  const button = all<HTMLButtonElement>("button").find(
    candidate => (candidate.textContent ?? "").trim() === label
  );
  if (!button) {
    throw new Error(`no button labelled "${label}"`);
  }
  await click(button);
};

beforeEach(() => {
  setFolderSpy.mockClear();
  setPageSpy.mockClear();
  setPageSizeSpy.mockClear();
  selectSpy.mockClear();
  retrySpy.mockClear();
  restoreSpy.mockClear();
  hookResult = makeResult();
  caseId = "";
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

describe("folder tabs", () => {
  it("opens on the Inbox and marks it as the selected tab", async () => {
    hookResult = makeResult({ items: [message()] });
    await render();
    const tabs = all("[role='tab']");
    expect(tabs).toHaveLength(2);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(tabs[1].getAttribute("aria-selected")).toBe("false");
    expect(tabs[0].textContent).toContain("message_history.folder.inbox");
    expect(tabs[1].textContent).toContain("message_history.folder.sent");
  });

  it("asks for the Sent folder when the second tab is clicked", async () => {
    await render();
    await click(all("[role='tab']")[1]);
    expect(setFolderSpy).toHaveBeenCalledWith("sent");
  });

  it("renders the Sent tab as selected when the hook says so", async () => {
    hookResult = makeResult({ folder: "sent", items: [message({ status: 1 })] });
    await render();
    const tabs = all("[role='tab']");
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
  });

  it("points aria-controls at the panel that is actually rendered", async () => {
    // Exactly one tabpanel exists, so only its own tab may carry a reference to it.
    hookResult = makeResult({ items: [message()] });
    await render();
    const tabs = all("[role='tab']");
    expect(tabs[0].getAttribute("aria-controls")).toBe("message-history-panel-inbox");
    expect(tabs[1].hasAttribute("aria-controls")).toBe(false);
  });

  it("keeps only the selected tab in the Tab order", async () => {
    hookResult = makeResult({ items: [message()] });
    await render();
    const tabs = all<HTMLButtonElement>("[role='tab']");
    expect(tabs[0].tabIndex).toBe(0);
    expect(tabs[1].tabIndex).toBe(-1);
  });

  it("moves to the next folder with ArrowRight, moving focus with it", async () => {
    hookResult = makeResult({ items: [message()] });
    await render();
    const tabs = all<HTMLButtonElement>("[role='tab']");
    await act(async () => {
      tabs[0].focus();
      tabs[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(setFolderSpy).toHaveBeenCalledWith("sent");
    expect(document.activeElement).toBe(tabs[1]);
  });

  it("wraps back to the first folder with ArrowLeft", async () => {
    hookResult = makeResult({ folder: "sent", items: [message({ status: 1 })] });
    await render();
    const tabs = all<HTMLButtonElement>("[role='tab']");
    await act(async () => {
      tabs[1].focus();
      tabs[1].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    });
    expect(setFolderSpy).toHaveBeenCalledWith("inbox");
    expect(document.activeElement).toBe(tabs[0]);
  });
});

describe("inbox list", () => {
  it("renders sender, subject, case id and date for each row", async () => {
    hookResult = makeResult({ items: [message()] });
    await render();
    const body = text();
    expect(body).toContain("apiwat.jane@gmail.com");
    expect(body).toContain("Re: Accident + D261217-00002");
    expect(body).toContain("D261217-00002");
    // A formatted date is not the raw ISO string.
    expect(body).not.toContain("2026-12-17T05:04:05Z");
  });

  it("renders NO status badge in the Inbox", async () => {
    hookResult = makeResult({ items: [message({ status: 1 })] });
    await render();
    const body = text();
    expect(body).not.toContain("message_history.status.");
  });
});

describe("sent list", () => {
  it("renders Waiting to send for 0, Sent successfully for 1 and Failed to send for 2", async () => {
    hookResult = makeResult({
      folder: "sent",
      items: [
        message({ id: "m-pending", status: 0 }),
        message({ id: "m-sent", status: 1 }),
        message({ id: "m-failed", status: 2 })
      ]
    });
    await render();
    const body = text();
    expect(body).toContain("message_history.status.pending");
    expect(body).toContain("message_history.status.sent");
    expect(body).toContain("message_history.status.failed");
  });

  it("renders Unknown for an unrecognised status", async () => {
    hookResult = makeResult({ folder: "sent", items: [message({ status: 7 })] });
    await render();
    expect(text()).toContain("message_history.status.unknown");
  });

  it("includes the outbound status in the row's accessible name", async () => {
    // The row's aria-label REPLACES its text for assistive tech, so a status that is only a
    // visual badge is a status a screen-reader user never receives.
    hookResult = makeResult({ folder: "sent", items: [message({ status: 1 })] });
    await render();
    const row = one<HTMLButtonElement>("[role='list'] li button");
    expect(row?.getAttribute("aria-label")).toContain("message_history.status.sent");
  });

  it("does not mention any status in an Inbox row's accessible name", async () => {
    hookResult = makeResult({ items: [message({ status: 1 })] });
    await render();
    const row = one<HTMLButtonElement>("[role='list'] li button");
    expect(row?.getAttribute("aria-label")).not.toContain("message_history.status.");
  });

  it("renders the first recipient and a count for the rest", async () => {
    hookResult = makeResult({
      folder: "sent",
      items: [message({ data: { ...message().data, to: ["a@x.y", "b@x.y", "c@x.y"] } })]
    });
    await render();
    const body = text();
    expect(body).toContain("a@x.y");
    expect(body).toContain("+2");
  });

  it("renders a dash when the recipient list is null", async () => {
    hookResult = makeResult({
      folder: "sent",
      items: [message({ data: { ...message().data, to: null } })]
    });
    await render();
    expect(one("[role='list'] li")?.textContent).toContain("-");
  });

  it("renders a Sent row whose payload says direction: inbound", async () => {
    // The captured outbound list answers "direction": "inbound" on every row; the folder is
    // decided by the request, so this row must still appear under Sent.
    hookResult = makeResult({
      folder: "sent",
      items: [message({ direction: "inbound", status: 1 })]
    });
    await render();
    expect(all("[role='list'] li")).toHaveLength(1);
    expect(text()).toContain("message_history.status.sent");
  });
});

describe("states", () => {
  it("shows a loading state with no rows", async () => {
    hookResult = makeResult({ listState: "loading" });
    await render();
    expect(text()).toContain("message_history.list.loading");
    expect(all("[role='list'] li")).toHaveLength(0);
  });

  it("shows the global empty state for an empty organisation inbox", async () => {
    hookResult = makeResult({ listState: "empty" });
    await render("");
    expect(text()).toContain("message_history.list.empty.global_inbox");
  });

  it("shows the case-scoped empty state when a case id is set", async () => {
    hookResult = makeResult({ listState: "empty" });
    await render("D261217-00002");
    expect(text()).toContain("message_history.list.empty.inbox");
    expect(text()).not.toContain("message_history.list.empty.global_inbox");
  });

  it("shows the folder-specific empty copy for Sent", async () => {
    hookResult = makeResult({ folder: "sent", listState: "empty" });
    await render("");
    expect(text()).toContain("message_history.list.empty.global_sent");
  });

  it("shows an error state with a retry action for a failed read", async () => {
    hookResult = makeResult({ listState: "error", listError: "Unauthorized" });
    await render();
    expect(text()).toContain("Unauthorized");
    await clickButtonWithText("message_history.list.retry");
    expect(retrySpy).toHaveBeenCalledTimes(1);
  });
});

describe("selection", () => {
  it("opens a message by its id on click", async () => {
    hookResult = makeResult({ items: [message()] });
    await render();
    const row = one<HTMLButtonElement>("[role='list'] li button");
    if (!row) {
      throw new Error("no row rendered");
    }
    await click(row);
    expect(selectSpy).toHaveBeenCalledWith("5a94eaf9-b796-46c8-b66b-d1fbfa26a54c");
  });

  it("marks the open row as current", async () => {
    hookResult = makeResult({
      items: [message({ id: "m-1" }), message({ id: "m-2" })],
      selectedId: "m-2"
    });
    await render();
    const rows = all<HTMLButtonElement>("[role='list'] li button");
    expect(rows[0].getAttribute("aria-current")).not.toBe("true");
    expect(rows[1].getAttribute("aria-current")).toBe("true");
  });

  it("asks the reader to pick a message before one is open", async () => {
    hookResult = makeResult({ items: [message()] });
    await render();
    expect(text()).toContain("message_history.detail.select_prompt");
  });
});

describe("detail", () => {
  it("shows sender, recipients, subject, case and date", async () => {
    hookResult = makeResult({
      items: [message()],
      selectedId: "5a94eaf9-b796-46c8-b66b-d1fbfa26a54c",
      detail: message({
        data: {
          from: "apiwat.jane@gmail.com",
          to: ["callvoice.aws.aeon.nonprd@gmail.com"],
          cc: ["cc@x.y"],
          bcc: null,
          subject: "Re: Accident",
          body: "hello"
        }
      }),
      detailState: "ready"
    });
    await render();
    const body = text();
    expect(body).toContain("message_history.detail.from");
    expect(body).toContain("apiwat.jane@gmail.com");
    expect(body).toContain("cc@x.y");
    expect(body).toContain("message_history.detail.subject");
    expect(body).toContain("Re: Accident");
    expect(body).toContain("D261217-00002");
  });

  it("renders the plain-text body verbatim, quoted lines included", async () => {
    const body = "Reply\r\n\r\n> Case Number : D261217-00002\r\n";
    hookResult = makeResult({
      items: [message()],
      selectedId: "5a94eaf9-b796-46c8-b66b-d1fbfa26a54c",
      detail: message({ data: { ...message().data, body } }),
      detailState: "ready"
    });
    await render();
    const region = one("[role='region']");
    expect(region?.textContent).toContain("> Case Number : D261217-00002");
  });

  it("names the body region without repeating the subject", async () => {
    // The heading above already reads "Subject: …", so a region label that repeated it would make
    // a screen reader announce the same line twice.
    hookResult = makeResult({
      items: [message()],
      selectedId: "5a94eaf9-b796-46c8-b66b-d1fbfa26a54c",
      detail: message({ data: { ...message().data, subject: "Re: Accident" } }),
      detailState: "ready"
    });
    await render();
    expect(one("[role='region']")?.getAttribute("aria-label")).toBe("message_history.detail.body");
  });

  it("shows the description in the reading pane only", async () => {
    const described = message({
      id: "m-described",
      description: "SMTP: mailbox unavailable"
    });
    hookResult = makeResult({
      folder: "sent",
      items: [described],
      selectedId: "m-described",
      detail: described,
      detailState: "ready"
    });
    await render();
    const listText = one("[data-testid='message-list-pane']")?.textContent ?? "";
    const detailText = one("[data-testid='message-detail-pane']")?.textContent ?? "";
    expect(detailText).toContain("message_history.detail.description");
    expect(detailText).toContain("SMTP: mailbox unavailable");
    // A list row stays a scannable summary: no description label and no description text.
    expect(listText).not.toContain("SMTP: mailbox unavailable");
    expect(listText).not.toContain("message_history.detail.description");
  });

  it("omits the description row when the message has none", async () => {
    hookResult = makeResult({
      items: [message()],
      selectedId: "5a94eaf9-b796-46c8-b66b-d1fbfa26a54c",
      detail: message(),
      detailState: "ready"
    });
    await render();
    const detailText = one("[data-testid='message-detail-pane']")?.textContent ?? "";
    expect(detailText).not.toContain("message_history.detail.description");
  });

  it("gives every detail label the same column width so the value columns stay aligned", async () => {
    hookResult = makeResult({
      folder: "sent",
      items: [message({ id: "m-described", description: "reason" })],
      selectedId: "m-described",
      detail: message({ id: "m-described", description: "reason" }),
      detailState: "ready"
    });
    await render();
    const pane = one("[data-testid='message-detail-pane']");
    if (!pane) {
      throw new Error("no detail pane rendered");
    }
    // From, To, CC, BCC and Description share one label column; Case and Date have no label.
    const labels = Array.from(
      pane.querySelectorAll<HTMLElement>(".flex.gap-2.text-sm > span:first-child")
    );
    expect(labels.length).toBeGreaterThanOrEqual(5);
    const widths = new Set(labels.map(label => label.className.match(/\bw-\d+\b/)?.[0] ?? ""));
    expect([...widths]).toEqual(["w-24"]);
  });

  it("shows From and To by default, keeps Date at top right, and collapses CC, BCC and Description", async () => {
    hookResult = makeResult({
      items: [message()],
      selectedId: "5a94eaf9-b796-46c8-b66b-d1fbfa26a54c",
      detail: message({
        description: "SMTP detail",
        data: {
          ...message().data,
          cc: ["cc@x.y"],
          bcc: ["bcc@x.y"]
        }
      }),
      detailState: "ready"
    });
    await render();

    // Visible by default: the two parties, the subject, the case link and Date.
    expect(text()).toContain("message_history.detail.from");
    expect(text()).toContain("message_history.detail.to");

    // Date is in the info block's summary row alongside From, rendered as text without a label.
    const date = one<HTMLElement>("[data-testid='message-detail-date']");
    expect(date).not.toBeNull();
    expect(date?.textContent?.trim()).not.toBe("");
    const summaryRow = one<HTMLElement>("[data-testid='message-detail-summary-row']");
    expect(summaryRow?.contains(date as Node)).toBe(true);
    expect(summaryRow?.textContent).toContain("message_history.detail.from");
    expect(summaryRow?.textContent).not.toContain("message_history.detail.date");

    // The extra rows are hidden behind the icon-only disclosure.
    const extra = one<HTMLElement>("[data-testid='message-detail-extra']");
    expect(extra).not.toBeNull();
    expect(extra?.hidden).toBe(true);
    expect(extra?.contains(date as Node)).toBe(false);
    const toggle = one<HTMLButtonElement>("[data-testid='message-detail-toggle']");
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    expect(toggle?.getAttribute("aria-label")).toBe("message_history.detail.expand");
    expect(toggle?.textContent).toBe("");
    expect(toggle?.querySelector("svg")).not.toBeNull();
    // The arrow sits on the To row, right after the last address.
    const toRow = toggle?.closest(".flex.gap-2.text-sm");
    expect(toRow?.textContent).toContain("message_history.detail.to");

    await click(toggle as Element);

    expect(extra?.hidden).toBe(false);
    expect(toggle?.getAttribute("aria-expanded")).toBe("true");
    expect(toggle?.getAttribute("aria-label")).toBe("message_history.detail.collapse");
    expect(toggle?.textContent).toBe("");
  });

  it("emphasises the Subject label, puts the email icon before it, and inlines status and case id", async () => {
    hookResult = makeResult({
      folder: "sent",
      items: [message({ status: 1 })],
      selectedId: "5a94eaf9-b796-46c8-b66b-d1fbfa26a54c",
      detail: message({ status: 1 }),
      detailState: "ready"
    });
    await render();

    const header = one<HTMLElement>("[data-testid='message-detail-pane'] header");
    expect(header).not.toBeNull();
    // The mail icon replaces the Email label.
    const icon = header?.querySelector("[data-testid='message-detail-channel-icon']");
    expect(icon?.getAttribute("aria-label")).toBe("message_history.channel.email");
    // Label is bold, the actual subject value is normal weight.
    const subjectLabel = Array.from(header?.querySelectorAll("span") ?? []).find(span =>
      (span.textContent ?? "").trim() === "message_history.detail.subject:"
    );
    expect(subjectLabel?.className).toContain("font-semibold");
    const subjectValue = Array.from(header?.querySelectorAll("span") ?? []).find(span =>
      (span.textContent ?? "").includes("Re: Accident + D261217-00002")
    );
    expect(subjectValue?.className).toContain("font-normal");
    // Status and case id are inline after the subject, inside the heading.
    const heading = header?.querySelector("h3");
    expect(heading?.textContent).toContain("message_history.status.sent");
    expect(heading?.textContent).toContain("D261217-00002");
    expect(heading?.querySelector("a")).not.toBeNull();
    // The info block has a visible light-grey background in light mode.
    expect(one("[data-testid='message-detail-info']")?.className).toContain("bg-gray-100");
  });

  it("shows the detail loading state", async () => {
    hookResult = makeResult({
      items: [message()],
      selectedId: "m-1",
      detailState: "loading"
    });
    await render();
    expect(text()).toContain("message_history.detail.loading");
  });

  it("shows a detail error with a retry action", async () => {
    hookResult = makeResult({
      items: [message()],
      selectedId: "m-1",
      detailState: "error",
      detailError: "Unauthorized"
    });
    await render();
    expect(text()).toContain("Unauthorized");
    await clickButtonWithText("message_history.list.retry");
    expect(retrySpy).toHaveBeenCalledTimes(1);
  });
});

describe("pagination", () => {
  it("pages on the server: a page click hands the page number to the hook", async () => {
    hookResult = makeResult({ items: [message()], totalFiltered: 31, totalPage: 4 });
    await render();
    await clickButtonWithText("2");
    expect(setPageSpy).toHaveBeenCalledWith(2);
  });

  it("renders the footer from the server's page count", async () => {
    hookResult = makeResult({ items: [message()], totalFiltered: 31, totalPage: 4 });
    await render();
    const labels = all<HTMLButtonElement>("button").map(button => (button.textContent ?? "").trim());
    // The shared Pagination renders one button per visible page, from `totalPages`.
    expect(labels).toEqual(expect.arrayContaining(["1", "2", "3", "4"]));
  });
});

describe("case scope", () => {
  it("renders the case-scoped header only when caseId is set", async () => {
    await render("");
    expect(text()).not.toContain("message_history.scope_case");

    await render("D261217-00002");
    expect(text()).toContain("message_history.scope_case");
  });
});

describe("independent panes", () => {
  // The browser showed the two halves behaving as one block: a long message stretched the list and
  // both scrolled together. jsdom has no layout, so what is pinned here is the STRUCTURE that makes
  // them independent — the alignment rule, the per-pane height cap and the scroll ownership.
  it("does not stretch either pane to the other's height on a page", async () => {
    hookResult = makeResult({ items: [message()] });
    await render("", "page");
    const grid = one("[data-testid='message-list-pane']")?.parentElement;
    expect(grid?.className).toContain("md:items-start");
    // The list owns a fixed height so its pagination footer stays at the bottom even with few rows;
    // the detail stays content-sized and capped.
    expect(one("[data-testid='message-list-pane']")?.className).toContain("h-[70vh]");
    expect(one("[data-testid='message-detail-pane']")?.className).toContain("max-h-[70vh]");
  });

  it("keeps the pagination pinned to the bottom of a full-height list pane with few rows", async () => {
    hookResult = makeResult({ items: [message()], totalFiltered: 31, totalPage: 4 });
    await render("", "page");
    const pane = one<HTMLElement>("[data-testid='message-list-pane']");
    expect(pane?.className).toContain("h-[70vh]");
    expect(pane?.lastElementChild?.tagName).toBe("NAV");
  });

  it("keeps the two panes' heights independent inside the dialog too", async () => {
    // The screenshot showed the list box as tall as the detail box with a large empty area under a
    // single row: `h-full` + `items-stretch` made one height out of two. Each pane now sizes to its
    // own content and caps itself, and the list keeps its own fixed height for the footer.
    hookResult = makeResult({ items: [message()] });
    await render("D261217-00002", "modal");
    const grid = one("[data-testid='message-list-pane']")?.parentElement;
    expect(grid?.className).toContain("md:items-start");
    expect(grid?.className).not.toContain("md:items-stretch");

    const listPane = one("[data-testid='message-list-pane']")?.className ?? "";
    const detailPane = one("[data-testid='message-detail-pane']")?.className ?? "";
    expect(listPane).toContain("h-[calc(85vh-13rem)]");
    expect(listPane).not.toContain("h-full");
    expect(detailPane).toContain("max-h-[calc(85vh-10rem)]");
    expect(detailPane).not.toContain("h-full");
  });

  it("stops each pane's scroll from chaining to the page behind the dialog", async () => {
    hookResult = makeResult({ items: [message()] });
    await render("D261217-00002", "modal");
    expect(one("[data-testid='message-detail-pane']")?.className).toContain("overscroll-contain");
    expect(
      one("[data-testid='message-list-pane'] [class*='overflow-y-auto']")?.className
    ).toContain("overscroll-contain");
  });

  it("gives the list and the detail their own scroll containers", async () => {
    hookResult = makeResult({ items: [message()] });
    await render();
    const listScroller = one("[data-testid='message-list-pane'] [class*='overflow-y-auto']");
    expect(listScroller).not.toBeNull();
    expect(one("[data-testid='message-detail-pane']")?.className).toContain("overflow-y-auto");
    // The two scrollers are different elements: scrolling one cannot move the other.
    expect(listScroller).not.toBe(one("[data-testid='message-detail-pane']"));
  });

  it("keeps the pagination out of the scrolling area, so it stays put while the rows move", async () => {
    hookResult = makeResult({ items: [message()], totalFiltered: 31, totalPage: 4 });
    await render();
    const listScroller = one("[data-testid='message-list-pane'] [class*='overflow-y-auto']");
    const pagination = one("[data-testid='message-list-pane'] nav");
    expect(pagination).not.toBeNull();
    expect(listScroller?.contains(pagination as Node)).toBe(false);
  });
});

describe("channel", () => {
  it("shows an email icon on every list row instead of the Email label", async () => {
    hookResult = makeResult({ items: [message({ channel: "email" })] });
    await render();
    const row = one<HTMLButtonElement>("[role='list'] li button");
    expect(row?.querySelector('[data-testid="message-list-channel-icon"]')).not.toBeNull();
    // The visible label is gone; assistive tech still hears the channel through the row name.
    expect(row?.textContent ?? "").not.toContain("message_history.channel.email");
    expect(row?.getAttribute("aria-label")).toContain("message_history.channel.email");
  });

  it("shows the raw channel when the catalog has no key for it", async () => {
    // A future channel must degrade to its own value, never to a blank chip.
    hookResult = makeResult({ items: [message({ channel: "sms" })] });
    await render();
    expect(text()).toContain("sms");
    expect(text()).not.toContain("message_history.channel.sms");
    expect(one("[data-testid='message-list-channel-icon']")).toBeNull();
  });

  it("shows the channel as an email icon in the detail", async () => {
    hookResult = makeResult({
      items: [message({ id: "m-1", channel: "email" })],
      selectedId: "m-1",
      detail: message({ id: "m-1", channel: "email" }),
      detailState: "ready"
    });
    await render();
    const icon = one<HTMLElement>("[data-testid='message-detail-channel-icon']");
    expect(icon?.getAttribute("aria-label")).toBe("message_history.channel.email");
    expect(one("[data-testid='message-detail-pane']")?.textContent).not.toContain(
      "message_history.channel.email"
    );
  });
});

describe("URL state plumbing", () => {
  it("forwards the restored position to the hook", async () => {
    await render("", "page", {
      initial: { folder: "sent", page: 2, pageSize: 20, messageId: "m-1" }
    });
    expect(lastHookArgs).toMatchObject({
      initialFolder: "sent",
      initialPage: 2,
      initialPageSize: 20,
      initialMessageId: "m-1"
    });
  });

  it("reports its state upward once on mount", async () => {
    const onStateChangeSpy = vi.fn();
    await render("", "page", { onStateChange: onStateChangeSpy });
    expect(onStateChangeSpy).toHaveBeenCalledWith({
      folder: "inbox",
      page: 1,
      pageSize: 10,
      messageId: null
    });
    // Mount must not report twice (a second report would push a second history entry).
    expect(onStateChangeSpy).toHaveBeenCalledTimes(1);
  });

  it("reports the open message when the selection changes", async () => {
    const onStateChangeSpy = vi.fn();
    hookResult = makeResult({ items: [message()] });
    await render("", "page", { onStateChange: onStateChangeSpy });

    hookResult = makeResult({ items: [message()], selectedId: "m-1" });
    await act(async () => {
      root.render(<Probe /> as ReactNode);
    });
    await flush();

    expect(onStateChangeSpy).toHaveBeenLastCalledWith({
      folder: "inbox",
      page: 1,
      pageSize: 10,
      messageId: "m-1"
    });
  });

  it("reports nothing when the page passes no handler", async () => {
    // The modal uses the workspace this way: no URL of its own.
    await render("D261217-00002", "modal");
    expect(lastHookArgs.initialFolder).toBeUndefined();
    expect(lastHookArgs.initialMessageId).toBeUndefined();
  });
});

describe("case id", () => {
  const readyDetail = () =>
    makeResult({
      items: [message({ id: "m-1" })],
      selectedId: "m-1",
      detail: message({ id: "m-1", caseId: "D261217-00002" }),
      detailState: "ready"
    });

  it("links the case id in the detail to the case screen, carrying the origin", async () => {
    hookResult = readyDetail();
    await render();
    const link = one<HTMLAnchorElement>("[data-testid='message-detail-pane'] a");
    expect(link).not.toBeNull();
    expect(link?.getAttribute("href")).toContain("/cms/case/D261217-00002");
    expect(link?.getAttribute("href")).toContain("from=message-history");
  });

  it("keeps the case id on the list row as text, never a nested link", async () => {
    // A link cannot live inside the row's button: the browser would have to choose which control
    // the click belongs to, and it chooses the button.
    hookResult = makeResult({ items: [message({ caseId: "D261217-00002" })] });
    await render();
    const row = one("[role='list'] li button");
    expect(row?.textContent).toContain("D261217-00002");
    expect(row?.querySelector("a")).toBeNull();
  });

  it("does not link a blank case id", async () => {
    hookResult = makeResult({
      items: [message({ id: "m-1" })],
      selectedId: "m-1",
      detail: message({ id: "m-1", caseId: "" }),
      detailState: "ready"
    });
    await render();
    expect(one("[data-testid='message-detail-pane'] a")).toBeNull();
  });
});

describe("modal header and height", () => {
  it("stacks the case scope under the title, clear of the dialog's close button", async () => {
    hookResult = makeResult({ items: [message()] });
    await render("D261217-00002", "modal");
    const header = one("[data-testid='message-history-header']");
    expect(header).not.toBeNull();
    // A single column: nothing sits to the RIGHT of the title, which is where the `x` is.
    expect(header?.className).toContain("flex-col");
    expect(header?.className).not.toContain("justify-between");
    const scope = one("[data-testid='message-history-scope']");
    expect(scope?.textContent).toContain("message_history.scope_case");
    expect(scope?.parentElement).toBe(header);
  });

  it("still says All cases for the global history", async () => {
    hookResult = makeResult({ items: [message()] });
    await render("", "page");
    const scope = one("[data-testid='message-history-scope']");
    expect(scope?.textContent).toContain("message_history.subtitle_global");
  });

  it("bounds its own height inside the dialog, and not on a page", async () => {
    hookResult = makeResult({ items: [message()] });
    await render("D261217-00002", "modal");
    // Without this the grid's flex-1 divides a content-sized section, and the dialog clips a long
    // list instead of scrolling it.
    expect(one("[data-testid='message-history-root']")?.className).toContain("h-full");

    await render("", "page");
    expect(one("[data-testid='message-history-root']")?.className).not.toContain("h-full");
  });
});

describe("external state change", () => {
  it("adopts a position that changed from outside, like the menu entry's bare path", async () => {
    // What the browser showed: clicking the menu entry emptied the url while the screen kept its
    // old folder and open message, because initials were read only at mount.
    // The mocked hook mirrors the restored position, exactly as the real one seeds itself from it.
    hookResult = makeResult({
      folder: "sent",
      page: 2,
      pageSize: 20,
      selectedId: "m-1",
      items: [message()]
    });
    await render("", "page", {
      initial: { folder: "sent", page: 2, pageSize: 20, messageId: "m-1" }
    });
    restoreSpy.mockClear();

    // The url is reduced to the bare path; the screen is still showing the old position.
    await render("", "page", {
      initial: { folder: "inbox", page: 1, pageSize: 10, messageId: null }
    });
    expect(restoreSpy).toHaveBeenCalledWith({
      folder: "inbox",
      page: 1,
      pageSize: 10,
      messageId: null
    });
  });

  it("does not adopt anything while the url agrees with the screen", async () => {
    hookResult = makeResult({ items: [message()] });
    await render("", "page", {
      initial: { folder: "inbox", page: 1, pageSize: 10, messageId: null }
    });
    restoreSpy.mockClear();

    // Same url reported again (the page writes it on mount) -> no adoption.
    await render("", "page", {
      initial: { folder: "inbox", page: 1, pageSize: 10, messageId: null }
    });
    expect(restoreSpy).not.toHaveBeenCalled();
  });
});
