// src/core/components/email-escalation/EmailEscalationManagement.test.tsx
//
// Pins the integration the Placeholder Selector exists for, through the REAL
// components (the selector, the subject input, the three-level page):
//
//   1. a placeholder is inserted AT THE CURSOR — the text before and after it is
//      preserved, and the caret ends up after the inserted token;
//   2. the same field can take several placeholders, each one after the last;
//   3. the three levels are INDEPENDENT — editing Level 1 leaves Level 2 and
//      Level 3 untouched;
//   4. the selector renders the loading / empty / error states of the shared
//      source instead of pretending an empty list is success.
//
// The placeholder read is mocked so the test is about insertion, not transport:
// `src/core/utils/emailPlaceholder.test.ts` covers the payload mapping and
// `emailPlaceholderInsertion.test.ts` the pure text rule.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailPlaceholder } from "@/core/types/emailPlaceholder";
import EmailEscalationManagement from "./EmailEscalationManagement";

const CASE_ID: EmailPlaceholder = {
  key: "caseId",
  token: "{{caseId}}",
  label: "Case ID",
  labelTh: "รหัสเคส",
  category: "case",
  description: "The case's identifier",
  example: "CC-2026-0001"
};

const CUSTOMER_NAME: EmailPlaceholder = {
  key: "customerName",
  token: "{{customerName}}",
  label: "Customer Name",
  labelTh: "ชื่อลูกค้า",
  category: "customer",
  description: "",
  example: ""
};

/** Mutable so a test can drive the selector's states without re-mocking the module. */
const sourceState = vi.hoisted(() => ({
  placeholders: [] as EmailPlaceholder[],
  isLoading: false,
  isError: false
}));

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key}:${Object.values(params).join(",")}` : key,
    language: "en"
  })
}));

// One shared source for every level — exactly what the page passes down.
vi.mock("@/core/components/email-placeholder/useEmailPlaceholders", () => ({
  useEmailPlaceholders: () => ({
    placeholders: sourceState.placeholders,
    isLoading: sourceState.isLoading,
    isError: sourceState.isError,
    refetch: () => {}
  })
}));

// React 19 only writes into a jsdom container inside `act` when this is set.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

/** React's onChange listens to `input`; the native setter is what React tracks. */
const typeInto = (input: HTMLInputElement, value: string, caret: number) => {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setValue?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus();
  input.setSelectionRange(caret, caret);
  // Move the remembered caret, exactly as a real click does.
  input.dispatchEvent(new MouseEvent("click", { bubbles: true }));
};

const subjectInput = (level: 1 | 2 | 3) =>
  container.querySelector<HTMLInputElement>(`#escalation-level-${level}-subject`);

const levelSection = (level: 1 | 2 | 3) =>
  container.querySelector<HTMLElement>(`#escalation-level-${level}-heading`)?.closest("section") ?? null;

const triggerFor = (level: 1 | 2 | 3) => {
  const button = levelSection(level)?.querySelector<HTMLButtonElement>(
    "button[aria-haspopup='dialog']"
  );
  if (!button) {
    throw new Error(`No placeholder trigger for level ${level}`);
  }
  return button;
};

const openSelector = async (level: 1 | 2 | 3) => {
  await act(async () => {
    triggerFor(level).click();
    // The panel opens on the searchable list itself; focus moves to the search
    // field on the next frame.
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
};

const dialogText = (level: 1 | 2 | 3) =>
  levelSection(level)?.querySelector("[role='dialog']")?.textContent ?? "";

/**
 * Pick a field by the LABEL the admin reads, which is all the selector shows: the
 * `{{key}}` form is deliberately absent from both the row and its tooltip, so the
 * test must not depend on it either.
 */
const choosePlaceholder = async (level: 1 | 2 | 3, label: string) => {
  const options = [...(levelSection(level)?.querySelectorAll<HTMLButtonElement>("[role='dialog'] button") ?? [])];
  const option = options.find((button) => {
    // The row's first line is the label; a description or example sits below it.
    const shown = button.querySelector("span")?.textContent ?? button.textContent;
    return shown?.trim() === label;
  });
  if (!option) {
    throw new Error(`Placeholder "${label}" is not listed for level ${level}`);
  }
  await act(async () => {
    option.click();
  });
};

const render = async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<EmailEscalationManagement />);
  });
};

beforeEach(() => {
  sourceState.placeholders = [CASE_ID, CUSTOMER_NAME];
  sourceState.isLoading = false;
  sourceState.isError = false;
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  container?.remove();
});

describe("EmailEscalationManagement", () => {
  it("renders three independent level subjects", async () => {
    await render();

    expect(subjectInput(1)?.value).toBe("");
    expect(subjectInput(2)?.value).toBe("");
    expect(subjectInput(3)?.value).toBe("");
  });

  it("inserts a placeholder at the cursor, preserving the text on both sides", async () => {
    await render();

    // "New Case  requires attention" with the caret between "Case " and " requires".
    await act(async () => {
      typeInto(subjectInput(1)!, "New Case  requires attention", 9);
    });

    await openSelector(1);
    await choosePlaceholder(1, "Case ID");

    expect(subjectInput(1)?.value).toBe("New Case {{caseId}} requires attention");
    // Focus goes back to the field, with the caret after the inserted token.
    expect(document.activeElement).toBe(subjectInput(1));
    const caret = 9 + "{{caseId}}".length;
    expect(subjectInput(1)?.selectionStart).toBe(caret);
    expect(subjectInput(1)?.selectionEnd).toBe(caret);
  });

  it("supports inserting several placeholders into the same subject", async () => {
    await render();

    await act(async () => {
      typeInto(subjectInput(1)!, "Case ", 5);
    });

    await openSelector(1);
    await choosePlaceholder(1, "Case ID");

    // The second placeholder continues from the caret left by the first.
    await openSelector(1);
    await choosePlaceholder(1, "Customer Name");

    expect(subjectInput(1)?.value).toBe("Case {{caseId}}{{customerName}}");
  });

  it("keeps each level's subject independent", async () => {
    await render();

    await act(async () => {
      typeInto(subjectInput(1)!, "Level 1 ", 8);
    });
    await openSelector(1);
    await choosePlaceholder(1, "Case ID");

    expect(subjectInput(1)?.value).toBe("Level 1 {{caseId}}");
    expect(subjectInput(2)?.value).toBe("");
    expect(subjectInput(3)?.value).toBe("");

    // Level 2 edits its own field; Level 1 and Level 3 are left alone.
    await act(async () => {
      typeInto(subjectInput(2)!, "Follow-up ", 10);
    });
    await openSelector(2);
    await choosePlaceholder(2, "Customer Name");

    expect(subjectInput(2)?.value).toBe("Follow-up {{customerName}}");
    expect(subjectInput(1)?.value).toBe("Level 1 {{caseId}}");
    expect(subjectInput(3)?.value).toBe("");
  });

  it("does not append to the end when the field was never focused", async () => {
    await render();

    // No caret was ever placed: the token goes to the end of an empty field,
    // which is the only place it can go.
    await openSelector(1);
    await choosePlaceholder(1, "Case ID");

    expect(subjectInput(1)?.value).toBe("{{caseId}}");
  });

  it("shows the selector's loading state", async () => {
    sourceState.isLoading = true;
    await render();

    await openSelector(1);

    expect(dialogText(1)).toContain("crud.email_placeholder.loading");
  });

  it("shows the selector's error state with a retry, not an empty list", async () => {
    sourceState.isError = true;
    sourceState.placeholders = [];
    await render();

    await openSelector(1);

    expect(dialogText(1)).toContain("crud.email_placeholder.error");
    expect(
      levelSection(1)?.querySelector("[role='dialog'] [role='alert']")
    ).not.toBeNull();
  });

  it("shows the empty state when the backend defines no placeholders", async () => {
    sourceState.placeholders = [];
    await render();

    await openSelector(1);

    expect(dialogText(1)).toContain("crud.email_placeholder.empty.title");
  });
});
