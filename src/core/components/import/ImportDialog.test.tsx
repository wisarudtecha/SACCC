// The shared import dialog, rendered for real: the hook and the component together.
//
// This is the test the refactor was waiting for - every other import test pins a
// pure function, but the behaviour that matters is a sequence (pick a file, watch it
// be refused or accepted, press upload, see the module's panel) and a set of
// promises. A mocked hook would pass even if the wiring were wrong.
//
// `useTranslation` is mocked to return the key, which is also how the i18n guard
// tests find missing copy: a wrong key shows up here as a literal dotted path.
//
// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ImportDialog from "./ImportDialog";
import type { ImportDialogDefinition } from "./types";

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key, language: "en" })
}));

// React 19 only writes into a jsdom container inside `act` when this is set.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface TestResult {
  rows: number;
  dryRun: boolean;
}

const makeDefinition = (
  overrides: Partial<ImportDialogDefinition<TestResult>> = {}
): ImportDialogDefinition<TestResult> => ({
  title: "Import rows",
  description: "Pick a spreadsheet",
  templateUrl: null,
  upload: vi.fn(async () => ({ status: "0", msg: "ok", data: { rows: 3 } })),
  mapResult: (response) =>
    ({
      rows: (response as { data?: { rows?: number } })?.data?.rows ?? 0,
      dryRun: false
    }),
  renderResult: ({ result, message }) => (
    <div data-testid="result">{`${result?.rows}|${message}`}</div>
  ),
  ...overrides
});

let container: HTMLDivElement;
let root: Root;

const mount = async (definition: ImportDialogDefinition<TestResult>) => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);

  await act(async () => {
    root.render(
      <ImportDialog<TestResult>
        isOpen
        onClose={() => undefined}
        definition={definition}
      />
    );
  });
};

/** Simulates the OS picker handing one file to the real input. */
const pickFile = async (name: string, type: string, contents = "a,b") => {
  const input = container.querySelector<HTMLInputElement>("#file-import-input");
  if (!input) {
    throw new Error("the dialog's file input is not mounted");
  }

  Object.defineProperty(input, "files", {
    value: [new File([contents], name, { type })],
    configurable: true
  });

  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
};

const findButton = (label: string): HTMLButtonElement | null =>
  Array.from(container.querySelectorAll("button")).find(
    button => button.textContent?.trim() === label
  ) ?? null;

const text = () => container.textContent ?? "";

beforeEach(() => {
  // Each case starts from a clean body: the Modal mutates `body.style` and renders
  // its overlay outside the container.
  document.body.innerHTML = "";
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  container?.remove();
});

describe("ImportDialog", () => {
  it("shows the module's title, its description and the file rules", async () => {
    await mount(makeDefinition());

    expect(text()).toContain("Import rows");
    expect(text()).toContain("Pick a spreadsheet");
    expect(text()).toContain("common.file_import.formats");
    expect(text()).toContain("common.file_import.size_limit");
    // No template configured, so the action is announced as unavailable rather
    // than rendered as a link that goes nowhere.
    expect(text()).toContain("common.file_import.template.unavailable");
  });

  it("refuses a file the rules do not allow and keeps upload disabled", async () => {
    const definition = makeDefinition();
    await mount(definition);

    await pickFile("notes.txt", "");

    expect(text()).toContain("common.file_import.error.extension");
    expect(text()).toContain("common.file_import.status.invalid");
    expect(findButton("common.file_import.action.upload")?.disabled).toBe(true);
    expect(definition.upload).not.toHaveBeenCalled();
  });

  it("accepts a spreadsheet, uploads it and renders the module's result panel", async () => {
    const onSuccess = vi.fn();
    const definition = makeDefinition();

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <ImportDialog<TestResult>
          isOpen
          onClose={() => undefined}
          definition={definition}
          onSuccess={onSuccess}
        />
      );
    });

    await pickFile("areas.csv", "text/csv");
    expect(text()).toContain("common.file_import.status.ready");

    await act(async () => {
      findButton("common.file_import.action.upload")?.click();
    });

    expect(definition.upload).toHaveBeenCalledTimes(1);
    const uploaded = (definition.upload as ReturnType<typeof vi.fn>).mock.calls[0][0] as File;
    expect(uploaded.name).toBe("areas.csv");

    // The panel receives what mapResult produced, plus the message the flow settled on.
    expect(container.querySelector("[data-testid='result']")?.textContent).toBe("3|ok");
    expect(onSuccess).toHaveBeenCalledWith("ok");
  });

  it("reports the server's own line when the upload is rejected, and offers a retry", async () => {
    const definition = makeDefinition({
      upload: vi.fn(async () => {
        throw { status: "GRAPHQL_ERROR", errors: [{ message: 'Unknown type "RowsInput".' }] };
      })
    });
    await mount(definition);

    await pickFile("areas.csv", "text/csv");
    await act(async () => {
      findButton("common.file_import.action.upload")?.click();
    });

    expect(text()).toContain("common.file_import.error.title");
    expect(text()).toContain('Unknown type "RowsInput".');
    // The upload button becomes a retry rather than staying "Upload".
    expect(findButton("common.file_import.action.retry")).not.toBeNull();
    // No result panel on a failure.
    expect(container.querySelector("[data-testid='result']")).toBeNull();
  });

  it("disables upload and explains itself while the module is not configured", async () => {
    const definition = makeDefinition({ isConfigured: false });
    await mount(definition);

    await pickFile("areas.csv", "text/csv");

    expect(text()).toContain("common.file_import.error.not_configured");
    expect(findButton("common.file_import.action.upload")?.disabled).toBe(true);
    expect(definition.upload).not.toHaveBeenCalled();
  });

  it("starts clean when the dialog is reopened", async () => {
    const definition = makeDefinition();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    const render = async (isOpen: boolean) => {
      await act(async () => {
        root.render(
          <ImportDialog<TestResult>
            isOpen={isOpen}
            onClose={() => undefined}
            definition={definition}
          />
        );
      });
    };

    await render(true);
    await pickFile("areas.csv", "text/csv");
    expect(text()).toContain("common.file_import.status.ready");

    await render(false);
    await render(true);

    expect(text()).not.toContain("common.file_import.status.ready");
    expect(text()).toContain("common.file_import.file.browse");
  });
});
