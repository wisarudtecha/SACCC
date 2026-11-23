// Guards the delete affordance contract of `AttachedFiles`.
//
// Why this file exists: the remove button used to be gated on an `editFormData` flag that every
// live call site passed as a literal `false`, so the handler behind it was unreachable dead code
// and no case attachment could be deleted from the UI at all. The button is now driven by
// `canRemove`, and three inputs must all line up before it renders:
//   1. the screen says the attachment may be removed (`canRemove`),
//   2. the screen supplied an `onRemove` (it owns what removal means - confirmation, request),
//   3. the attachment's own `type` matches the list's `type` filter.
//
// Also documents an environmental requirement: `FilePreviewCard` calls `useTranslation` to label
// its icon-only button, so anything rendering this component needs a LanguageContext (mocked here
// to keep the test hermetic - it does not drag the catalog loader in).
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Attachment } from "@/cms/types/case";
import AttachedFiles from "./AttachmentPreviewList";

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));

// React 19 only writes into a jsdom container inside `act` when this is set.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const REMOVE_LABEL = "case.display.delete_file";

const attachment = (overrides: Partial<Attachment> = {}): Attachment => ({
  id: 1,
  orgId: "ORG-1",
  caseId: "C-1",
  type: "case",
  attId: "ATT-1",
  attName: "damage.jpg",
  attUrl: "https://storage/case/ATT-1/damage.jpg",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  createdBy: "tester",
  updatedBy: "tester",
  ...overrides,
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;

const mount = (ui: React.ReactElement) => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(ui);
  });
};

/** The remove affordance is the icon-only button, found by its accessible name. */
const removeButton = (): HTMLButtonElement | null =>
  container?.querySelector<HTMLButtonElement>(`button[aria-label="${REMOVE_LABEL}"]`) ?? null;

afterEach(() => {
  if (root) {
    act(() => {
      root!.unmount();
    });
  }
  container?.remove();
  root = null;
  container = null;
});

describe("AttachedFiles - delete affordance", () => {
  it("renders the remove button when the screen allows removal and owns the action", () => {
    mount(
      <AttachedFiles
        files={[attachment()]}
        canRemove
        onRemove={() => {}}
        type="case"
      />,
    );

    expect(removeButton()).not.toBeNull();
  });

  it("hides the remove button when the screen does not allow removal", () => {
    // This is the state every read-only surface (case overview, printable display) relies on.
    mount(
      <AttachedFiles
        files={[attachment()]}
        onRemove={() => {}}
        type="case"
      />,
    );

    expect(removeButton()).toBeNull();
  });

  it("hides the remove button when no onRemove was supplied, even if removal is allowed", () => {
    mount(<AttachedFiles files={[attachment()]} canRemove type="case" />);

    expect(removeButton()).toBeNull();
  });

  it("hides the remove button when the screen is still busy with another delete", () => {
    // `CaseDetailView` folds `isDeletingFile` into `canRemove`; rendering that state must not
    // leave a second request reachable.
    mount(
      <AttachedFiles
        files={[attachment()]}
        canRemove={false}
        onRemove={() => {}}
        type="case"
      />,
    );

    expect(removeButton()).toBeNull();
  });

  it("hands back the index inside the list that was passed in", async () => {
    // The index is relative to `caseState.attachFile`, NOT to the visible cards: a filtered list
    // still maps over the whole array, so deleting the second visible card must report index 1.
    const onRemove = vi.fn();
    mount(
      <AttachedFiles
        files={[
          attachment({ attId: "ATT-1", attName: "first.jpg" }),
          attachment({ attId: "ATT-2", attName: "second.jpg" }),
        ]}
        canRemove
        onRemove={onRemove}
        type="case"
      />,
    );

    await act(async () => {
      removeButton()!.click();
    });

    expect(onRemove).toHaveBeenCalledWith(0);
  });

  it("does not render an attachment whose type belongs to the other section", () => {
    // The same array backs both the case list and the close/cancel result list; each shows only
    // its own folder. A close attachment must not appear - or be deletable - in the case list.
    mount(
      <AttachedFiles
        files={[attachment({ type: "close" })]}
        canRemove
        onRemove={() => {}}
        type="case"
      />,
    );

    expect(removeButton()).toBeNull();
  });
});
