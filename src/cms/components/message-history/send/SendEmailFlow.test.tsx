// @vitest-environment jsdom
//
// Part 2 of the shared send surface: the SEND itself. What only this file proves:
//
//   - nothing is sent before a confirmation, and the confirmation shows the case, the subject and
//     the recipients - a send is an external action;
//   - one click is one request. A second attempt on an item already marked sent is refused in the
//     UI, not by the server;
//   - a rejected send keeps the reader's words on screen and shows the server's own sentence. The
//     backend answers HTTP 200 with `status: "401"`, which is the case a naive check calls success;
//   - there is no Send All control anywhere, and a failed send is never retried automatically;
//   - in plain-text compose mode, what leaves the browser is HTML with the tokens intact.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import type { EscalationPreviewItem } from "@/cms/types/caseEscalationSend";

const items: EscalationPreviewItem[] = [
  {
    clientId: "preview-1",
    index: 1,
    email: { to: ["one@x.com"], cc: [], bcc: [], subject: "Subject one", body: "<p>Body one</p>" }
  },
  {
    clientId: "preview-2",
    index: 2,
    email: { to: ["two@x.com"], cc: [], bcc: [], subject: "Subject two", body: "<p>Body two</p>" }
  }
];

/** Every payload the mutation was called with, in order. */
const sentPayloads: unknown[] = [];
/** What the next call resolves to, or rejects with. */
let nextResult: { ok: true; value: unknown } | { ok: false; error: unknown } = {
  ok: true,
  value: { status: "0", msg: "Success", data: null, desc: "" }
};

const sendSpy = vi.fn((input: unknown) => {
  sentPayloads.push(input);
  return {
    unwrap: () =>
      nextResult.ok
        ? Promise.resolve(nextResult.value)
        : Promise.reject(nextResult.error)
  };
});

/**
 * One stable envelope, reassigned (never rebuilt) between tests. Identity matters: the panel re-seeds
 * its drafts when the response OBJECT changes, so a mock that returned a fresh literal on every render
 * would look like an endless stream of new previews.
 */
let previewEnvelope: unknown = { status: "0", msg: "OK", data: items };
const emptyTemplateEnvelope = { status: "0", msg: "OK", data: [], totalRecords: 0 };
const placeholderEnvelope = { status: "0", msg: "OK", data: {} };

vi.mock("@/cms/store/api/caseEscalationSendApi", () => ({
  useGetCaseEscalationPreviewQuery: () => ({
    currentData: previewEnvelope,
    isLoading: false,
    isError: false,
    error: undefined,
    refetch: () => undefined
  }),
  useSendCaseEscalationManualMutation: () => [sendSpy, { isLoading: false }]
}));

vi.mock("@/core/store/api/messageTemplateApi", () => ({
  useGetMessageTemplatesQuery: () => ({
    currentData: emptyTemplateEnvelope,
    isLoading: false,
    isError: false,
    error: undefined
  }),
  useGetMessageTemplateByIdQuery: () => ({ currentData: undefined, isLoading: false, isError: false })
}));

vi.mock("@/core/store/api/emailPlaceholderApi", () => ({
  useGetEmailPlaceholdersQuery: () => ({
    data: placeholderEnvelope,
    isLoading: false,
    isError: false,
    refetch: () => undefined
  })
}));

vi.mock("@/core/components/rich-text/RichTextEditor", () => ({
  default: ({
    value,
    onChange,
    ariaLabel
  }: {
    value: string;
    onChange: (html: string) => void;
    ariaLabel: string;
  }) => (
    <textarea
      data-testid="rich-text"
      aria-label={ariaLabel}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}));

vi.mock("@/core/components/rich-text/PlaceholderChipInput", () => ({
  default: ({
    id,
    value,
    onChange,
    ariaLabel
  }: {
    id?: string;
    value: string;
    onChange: (next: string) => void;
    ariaLabel: string;
  }) => (
    <input
      id={id}
      data-testid="subject-input"
      aria-label={ariaLabel}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}));

vi.mock("@/core/components/email-placeholder/PlaceholderSelector", () => ({
  default: () => <button type="button" data-testid="placeholder-trigger">placeholder</button>
}));

import SharedSendEmail from "./SharedSendEmail";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  t: (key: string, params?: Record<string, string>) =>
    params ? `${key}:${Object.values(params).join("|")}` : key
};

let container: HTMLDivElement;
let root: Root;
let onSent: ReturnType<typeof vi.fn>;

const Probe: React.FC = () => {
  void onSent;
  return (
    <LanguageContext.Provider value={languageValue}>
      <SharedSendEmail caseId="D261215-00008" onSent={onSent as unknown as () => void} />
    </LanguageContext.Provider>
  );
};

const render = async (): Promise<void> => {
  await act(async () => {
    root.render(<Probe />);
  });
  await act(async () => {
    await Promise.resolve();
  });
};

const text = (): string => container.textContent ?? "";

const buttonsMatching = (needle: string): HTMLButtonElement[] =>
  Array.from(container.querySelectorAll("button")).filter((button) =>
    (button.textContent ?? "").includes(needle)
  );

const click = async (button: HTMLButtonElement | undefined): Promise<void> => {
  if (!button) {
    throw new Error("expected a button");
  }
  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await act(async () => {
    await Promise.resolve();
  });
};

const clickButtonContaining = async (needle: string): Promise<void> => {
  const button = buttonsMatching(needle)[0];
  if (!button) {
    throw new Error(`no button containing "${needle}"`);
  }
  await click(button);
};

const selectPreviewItem = async (index: number): Promise<void> => {
  const row = Array.from(container.querySelectorAll<HTMLElement>("[data-preview-index]")).find(
    (element) => element.getAttribute("data-preview-index") === String(index)
  );
  if (!row) {
    throw new Error(`no preview row ${index}`);
  }
  await click(row as unknown as HTMLButtonElement);
};

const bodyEditor = (): HTMLTextAreaElement => {
  const element = container.querySelector<HTMLTextAreaElement>('[data-testid="rich-text"]');
  if (!element) {
    throw new Error("the body editor is not rendered");
  }
  return element;
};

const typeBody = async (html: string): Promise<void> => {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setter?.call(bodyEditor(), html);
    bodyEditor().dispatchEvent(new Event("input", { bubbles: true }));
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  sentPayloads.length = 0;
  sendSpy.mockClear();
  nextResult = { ok: true, value: { status: "0", msg: "Success", data: null, desc: "" } };
  onSent = vi.fn();
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("send confirmation", () => {
  it("sends nothing until the reader confirms, and then sends exactly one email", async () => {
    await render();
    await selectPreviewItem(1);
    await clickButtonContaining("message_history.send.action.send");

    expect(sendSpy).not.toHaveBeenCalled();
    expect(text()).toContain("message_history.send.confirmation.title");
    expect(text()).toContain("D261215-00008");
    expect(text()).toContain("Subject one");
    expect(text()).toContain("one@x.com");

    await clickButtonContaining("message_history.send.confirmation.send");

    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sentPayloads[0]).toEqual({
      channel: "email",
      caseId: "D261215-00008",
      email: { to: ["one@x.com"], cc: [], bcc: [], subject: "Subject one", body: "<p>Body one</p>" }
    });
  });

  it("cancelling the confirmation sends nothing", async () => {
    await render();
    await selectPreviewItem(1);
    await clickButtonContaining("message_history.send.action.send");
    await clickButtonContaining("message_history.send.confirmation.cancel");

    expect(sendSpy).not.toHaveBeenCalled();
  });

  it("sends the EDITED draft, not the original preview email", async () => {
    await render();
    await selectPreviewItem(1);
    await typeBody("<p>my words</p>");
    await clickButtonContaining("message_history.send.action.send");
    await clickButtonContaining("message_history.send.confirmation.send");

    expect((sentPayloads[0] as { email: { body: string } }).email.body).toBe("<p>my words</p>");
  });

  it("never sends a sender, a content type, a template or the client id", async () => {
    await render();
    await selectPreviewItem(2);
    await clickButtonContaining("message_history.send.action.send");
    await clickButtonContaining("message_history.send.confirmation.send");

    const serialized = JSON.stringify(sentPayloads[0]);
    for (const forbidden of ["from", "contentType", "msgId", "templateId", "clientId", "preview-2"]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it("refuses a draft with no recipient and explains which field is missing", async () => {
    await render();
    await selectPreviewItem(1);
    // Remove the only recipient through its labelled control.
    const remove = Array.from(container.querySelectorAll("button")).find((button) =>
      (button.getAttribute("aria-label") ?? "").includes("one@x.com")
    );
    await click(remove);
    await clickButtonContaining("message_history.send.action.send");

    expect(sendSpy).not.toHaveBeenCalled();
    expect(text()).toContain("message_history.send.field.required");
  });
});

describe("send result", () => {
  it("marks the item sent and stops offering a send control for it", async () => {
    await render();
    await selectPreviewItem(1);
    await clickButtonContaining("message_history.send.action.send");
    await clickButtonContaining("message_history.send.confirmation.send");

    expect(onSent).toHaveBeenCalledTimes(1);
    expect(text()).toContain("message_history.send.state.sent");
    expect(buttonsMatching("message_history.send.action.send")).toHaveLength(0);
  });

  it("keeps the draft and reports the server's sentence when the send is rejected", async () => {
    nextResult = {
      ok: true,
      value: { status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" }
    };
    await render();
    await selectPreviewItem(1);
    await typeBody("<p>keep me</p>");
    await clickButtonContaining("message_history.send.action.send");
    await clickButtonContaining("message_history.send.confirmation.send");

    expect(onSent).not.toHaveBeenCalled();
    expect(text()).toContain("Unauthorized");
    expect(bodyEditor().value).toBe("<p>keep me</p>");
    expect(text()).toContain("message_history.send.state.failed");
  });

  it("keeps the draft when the request itself rejects", async () => {
    nextResult = { ok: false, error: { data: { status: "-1", msg: "SMTP rejected" } } };
    await render();
    await selectPreviewItem(1);
    await typeBody("<p>keep me too</p>");
    await clickButtonContaining("message_history.send.action.send");
    await clickButtonContaining("message_history.send.confirmation.send");

    expect(text()).toContain("SMTP rejected");
    expect(bodyEditor().value).toBe("<p>keep me too</p>");
  });

  it("offers no bulk send anywhere", async () => {
    await render();
    const all = buttonsMatching("").map((button) => button.textContent ?? "");
    expect(all.join(" ")).not.toMatch(/send[_ ]?all/i);
    expect(text()).not.toMatch(/send all/i);
  });
});

describe("plain text compose", () => {
  it("submits escaped html paragraphs with the placeholder token intact", async () => {
    await render();
    await clickButtonContaining("message_history.send.mode.compose");

    await clickButtonContaining("message_history.send.body.mode.text");

    const textarea = container.querySelector<HTMLTextAreaElement>("textarea#send-email-body");
    if (!textarea) {
      throw new Error("no plain text body field");
    }
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      setter?.call(textarea, "Hello {{case.id}}\n\nUse <b> & </b>");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });

    // Fill the rest of the form so validation passes. The address is committed the way a person
    // commits it: Enter (the field also commits on blur, so a mouse user is not stuck).
    const toField = container.querySelector<HTMLInputElement>("#send-email-to");
    if (!toField) {
      throw new Error("no field #send-email-to");
    }
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(toField, "customer@example.com");
      toField.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      toField.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });

    const subjectField = container.querySelector<HTMLInputElement>("#send-email-subject");
    if (!subjectField) {
      throw new Error("no field #send-email-subject");
    }
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(subjectField, "Subject {{case.id}}");
      subjectField.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await clickButtonContaining("message_history.send.action.send");
    await clickButtonContaining("message_history.send.confirmation.send");

    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect((sentPayloads[0] as { email: { body: string } }).email.body).toBe(
      "<p>Hello {{case.id}}</p><p><br></p><p>Use &lt;b&gt; &amp; &lt;/b&gt;</p>"
    );
  });
});
