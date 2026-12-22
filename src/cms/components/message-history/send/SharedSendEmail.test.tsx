// @vitest-environment jsdom
//
// The shared send surface, driven the way a person drives it. Part 1 covers the two promises that
// are easiest to break silently:
//
//   1. THREE PREVIEWS ARE THREE EMAILS, labelled by position, fetched with ONE request, and never
//      called a "level" - the backend cannot tell us the level of an item.
//   2. A DRAFT BELONGS TO ITS ITEM. Editing item 2, visiting item 3, and coming back must show the
//      edit still there and item 3 untouched.
//
// Part 2 (confirmation, one send per click, failure retention) lives in SendEmailFlow.test.tsx.
//
// The RTK hooks are mocked rather than given a store: what is under test is the panel wiring, and
// the api modules have their own tests. `t` echoes its key - the wording is checked against the real
// catalogs by machine in sendEmailI18n.test.ts.
import { act } from "react";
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
    email: {
      to: ["two@x.com"],
      cc: ["cc@x.com"],
      bcc: [],
      subject: "Subject two",
      body: "<p>Body two</p>"
    }
  },
  {
    clientId: "preview-3",
    index: 3,
    email: { to: ["three@x.com"], cc: [], bcc: [], subject: "Subject three", body: "<p>Body three</p>" }
  }
];

const previewCalls: string[] = [];
/**
 * STABLE identities. The panel re-seeds its drafts when the response object changes, so a mock that
 * built a fresh literal per render would look like an endless stream of new previews (a render loop).
 */
const okEnvelope = { status: "0", msg: "OK", data: items };
const rejectedEnvelope = { status: "401", msg: "Unauthorized", data: null, desc: "" };
const emptyEnvelope = { status: "0", msg: "OK", data: [] as unknown[] };
let previewResponse: unknown = okEnvelope;
let previewLoading = false;
let previewError = false;

vi.mock("@/cms/store/api/caseEscalationSendApi", () => ({
  useGetCaseEscalationPreviewQuery: (caseId: string, options?: { skip?: boolean }) => {
    if (!options?.skip) {
      previewCalls.push(caseId);
    }
    return {
      currentData: previewResponse,
      isLoading: previewLoading,
      isError: previewError,
      error: undefined,
      refetch: () => undefined
    };
  },
  useSendCaseEscalationManualMutation: () => [vi.fn(), { isLoading: false }]
}));

const templateRows = [
  { msgId: "tpl-1", name: "Template one", type: "email", body: "<p>From template one</p>", active: true },
  { msgId: "tpl-2", name: "Template two", type: "email", body: "<p>From template two</p>", active: true }
];

const templateListEnvelope = { status: "0", msg: "OK", data: templateRows, totalRecords: 2 };
const templateDetailEnvelopes = Object.fromEntries(
  templateRows.map((row) => [row.msgId, { status: "0", msg: "OK", data: row }])
);
const placeholderEnvelope = { status: "0", msg: "OK", data: {} };

vi.mock("@/core/store/api/messageTemplateApi", () => ({
  useGetMessageTemplatesQuery: () => ({
    currentData: templateListEnvelope,
    isLoading: false,
    isError: false,
    error: undefined
  }),
  useGetMessageTemplateByIdQuery: (id: string) => ({
    currentData: (templateDetailEnvelopes as Record<string, unknown>)[id],
    isLoading: false,
    isError: false
  })
}));

vi.mock("@/core/store/api/emailPlaceholderApi", () => ({
  useGetEmailPlaceholdersQuery: () => ({
    data: placeholderEnvelope,
    isLoading: false,
    isError: false,
    refetch: () => undefined
  })
}));

// The heavy children: their own behaviour is covered by their own suites.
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
  default: ({ value, onChange, ariaLabel }: { value: string; onChange: (next: string) => void; ariaLabel: string }) => (
    <input data-testid="subject-input" aria-label={ariaLabel} value={value} onChange={(event) => onChange(event.target.value)} />
  )
}));

// The template picker is the SHARED searchable one (a CustomizableSelect listbox). Its own behaviour
// belongs to its own suite, so it is stood in for here by a native select with the same contract.
vi.mock("@/cms/components/admin/system-configuration/case-escalation/EscalationTemplateSelect", () => ({
  default: ({
    value,
    onChange,
    templates
  }: {
    value: string | null;
    onChange: (next: string | null) => void;
    templates: { id: string; name: string }[];
  }) => (
    <select
      data-testid="template-select"
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
    >
      <option value="">none</option>
      {templates.map((template) => (
        <option key={template.id} value={template.id}>
          {template.name}
        </option>
      ))}
    </select>
  )
}));
vi.mock("@/core/components/email-placeholder/PlaceholderSelector", () => ({
  default: () => <button type="button" data-testid="placeholder-trigger">placeholder</button>
}));

// The panels read the case record for badge VALUES (the case id, priority, dates ...). That read needs
// a Redux store, so it is stood in for here; the mapping itself is covered by its own module.
vi.mock("./useSendEmailPlaceholderValues", () => ({
  useSendEmailPlaceholderValues: () => ({ id: "D261215-00008" })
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

const findByText = (needle: string): HTMLElement | null =>
  Array.from(container.querySelectorAll<HTMLElement>("button, [role='button'], li, label, p, span")).find((element) =>
    (element.textContent ?? "").includes(needle)
  ) ?? null;

const clickButtonContaining = async (needle: string): Promise<void> => {
  const button = Array.from(container.querySelectorAll("button")).find((element) =>
    (element.textContent ?? "").includes(needle)
  );
  if (!button) {
    throw new Error(`no button containing "${needle}"`);
  }
  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

const selectPreviewItem = async (index: number): Promise<void> => {
  const rows = container.querySelectorAll<HTMLElement>("[data-preview-index]");
  const row = Array.from(rows).find((element) => element.getAttribute("data-preview-index") === String(index));
  if (!row) {
    throw new Error(`no preview row ${index}`);
  }
  await act(async () => {
    row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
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

const typeRecipient = async (id: string, value: string): Promise<void> => {
  const input = container.querySelector<HTMLInputElement>(`#${id}`);
  if (!input) {
    throw new Error(`no recipient input #${id}`);
  }
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
    );
  });
};

const chooseTemplate = async (value: string): Promise<void> => {
  await act(async () => {
    const select = container.querySelector<HTMLSelectElement>('[data-testid="template-select"]');
    if (!select) {
      throw new Error("no template select");
    }
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
    setter?.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  previewCalls.length = 0;
  previewResponse = okEnvelope;
  previewLoading = false;
  previewError = false;
  onSent = vi.fn();
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("preview list", () => {
  it("shows all three emails, labelled by position and never as a level", async () => {
    await render();

    expect(text()).toContain("message_history.send.preview.item_label:1");
    expect(text()).toContain("message_history.send.preview.item_label:2");
    expect(text()).toContain("message_history.send.preview.item_label:3");
    expect(text().toLowerCase()).not.toContain("level");
  });

  it("asks for the whole collection once", async () => {
    await render();
    // One cache key for the whole collection: a per-email request would carry a second key, while the
    // repeated entry a re-render produces is not a second request.
    expect(new Set(previewCalls)).toEqual(new Set(["D261215-00008"]));
    expect(previewCalls.some((entry) => entry.startsWith("preview-"))).toBe(false);
  });

  it("shows each email's subject and recipient count", async () => {
    await render();
    expect(text()).toContain("Subject two");
    expect(text()).toContain("message_history.send.preview.recipients:1");
  });

  it("marks a rejected read as an error rather than an empty collection", async () => {
    previewResponse = rejectedEnvelope;
    await render();
    expect(findByText("Unauthorized")).not.toBeNull();
    expect(text()).not.toContain("message_history.send.preview.empty");
  });

  it("shows the empty state when the backend prepared nothing", async () => {
    previewResponse = emptyEnvelope;
    await render();
    expect(text()).toContain("message_history.send.preview.empty");
  });
});

describe("preview drafts", () => {
  it("opens the first item and shows its subject and body", async () => {
    await render();
    expect(bodyEditor().value).toBe("<p>Body one</p>");
  });

  it("keeps an edit when the reader visits another item and comes back", async () => {
    await render();
    await selectPreviewItem(2);
    expect(bodyEditor().value).toBe("<p>Body two</p>");

    await typeBody("<p>edited two</p>");
    await selectPreviewItem(3);
    expect(bodyEditor().value).toBe("<p>Body three</p>");

    await selectPreviewItem(2);
    expect(bodyEditor().value).toBe("<p>edited two</p>");
  });

  it("does not let an edit reach another item", async () => {
    await render();
    await selectPreviewItem(2);
    await typeBody("<p>edited two</p>");

    await selectPreviewItem(1);
    expect(bodyEditor().value).toBe("<p>Body one</p>");
    await selectPreviewItem(3);
    expect(bodyEditor().value).toBe("<p>Body three</p>");
  });

  it("offers a discard that restores only the open item", async () => {
    await render();
    await selectPreviewItem(2);
    await typeBody("<p>edited two</p>");
    await clickButtonContaining("message_history.send.preview.discard");

    expect(bodyEditor().value).toBe("<p>Body two</p>");
  });

  it("switches to manual compose with editable recipients from the same cached preview", async () => {
    await render();
    await clickButtonContaining("message_history.send.mode.compose");

    expect(new Set(previewCalls)).toEqual(new Set(["D261215-00008"]));
    // The compose form is there (its template picker stands in for the shared searchable one), and
    // manual compose lets the sender enter recipients themselves.
    expect(container.querySelector('[data-testid="template-select"]')).not.toBeNull();
    expect(container.querySelector("#send-email-to")).not.toBeNull();
    expect(container.querySelector("#send-email-cc")).not.toBeNull();
    expect(container.querySelector("#send-email-bcc")).not.toBeNull();
  });
});

describe("manual compose", () => {
  it("fills the body from a template and leaves the typed subject alone", async () => {
    await render();
    await clickButtonContaining("message_history.send.mode.compose");

    const subject = container.querySelector<HTMLInputElement>('[data-testid="subject-input"]');
    if (!subject) {
      throw new Error("no subject field");
    }
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(subject, "Typed subject");
      subject.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await act(async () => {
      const select = container.querySelector<HTMLSelectElement>('[data-testid="template-select"]');
      if (!select) {
        throw new Error("no template select");
      }
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
      setter?.call(select, "tpl-1");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(container.querySelector<HTMLInputElement>('[data-testid="subject-input"]')?.value).toBe("Typed subject");
    expect(container.querySelector<HTMLTextAreaElement>('[data-testid="rich-text"]')?.value).toBe(
      "<p>From template one</p>"
    );
  });

  it("accepts a recipient batch in manual compose", async () => {
    await render();
    await clickButtonContaining("message_history.send.mode.compose");

    await typeRecipient("send-email-to", " first@example.com ; second@example.com ");

    expect(container.textContent).toContain("first@example.com");
    expect(container.textContent).toContain("second@example.com");
    expect(container.querySelector<HTMLInputElement>("#send-email-to")?.value).toBe("");
  });

  it("locks recipients to the escalation configuration when a Message Template is selected", async () => {
    await render();
    await clickButtonContaining("message_history.send.mode.compose");

    await typeRecipient("send-email-to", "manual@example.com");
    expect(container.textContent).toContain("manual@example.com");

    await chooseTemplate("tpl-1");

    // Selecting a Message Template follows Case Escalation Management only.
    expect(container.textContent).toContain("one@x.com");
    expect(container.textContent).toContain("message_history.send.field.recipients_managed_hint");
    expect(container.textContent).not.toContain("manual@example.com");
    expect(container.querySelector("#send-email-to")).toBeNull();

    // Clearing the template returns to manual compose with the typed recipient still there.
    await chooseTemplate("");
    expect(container.querySelector("#send-email-to")).not.toBeNull();
    expect(container.textContent).toContain("manual@example.com");
  });
});
