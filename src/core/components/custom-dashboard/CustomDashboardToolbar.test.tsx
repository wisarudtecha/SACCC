// The toolbar's "unavailable" mode is the escape hatch for a layout whose detail GET failed:
// it must keep the layout switcher (so the user can leave) and drop every action that needs
// the widgets or the full record.
//
// @vitest-environment jsdom
import type React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CustomDashboardToolbar } from "./CustomDashboardToolbar";
import type { DashboardLayoutSummary } from "@/core/types/dashboardLayout";

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));
vi.mock("@/core/components/custom-dashboard/sources/useWidgetSource", () => ({
  useDashboardSources: () => ({ connectionState: "connected", isConnected: true, store: {} }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const layout: DashboardLayoutSummary = {
  id: "layout-1",
  name: "Ops Overview",
  isShared: false,
  isDefault: false,
  orgId: "org-1",
  createdBy: "user-1",
  lastModified: "2026-10-05T00:00:00.000Z",
};

const noop = () => undefined;

let root: Root | null = null;
let container: HTMLDivElement | null = null;

/** Opens the layout switcher — its items are not in the DOM while the dropdown is closed. */
const openSwitcher = (element: HTMLDivElement) => {
  const toggle = element.querySelector<HTMLButtonElement>('button[title="dashboard.custom.layouts"]');
  expect(toggle).not.toBeNull();
  act(() => {
    toggle!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

const renderToolbar = (
  overrides: Partial<React.ComponentProps<typeof CustomDashboardToolbar>> = {}
): HTMLDivElement => {
  const props: React.ComponentProps<typeof CustomDashboardToolbar> = {
    layouts: [layout],
    currentLayout: layout,
    isEditing: true,
    isDirty: true,
    isSaving: false,
    hasRemoteUpdate: false,
    canManage: true,
    onSelectLayout: noop,
    onCreateLayout: noop,
    onRenameLayout: noop,
    onDuplicateLayout: noop,
    onDeleteLayout: noop,
    onSetDefaultLayout: noop,
    onToggleShared: noop,
    onToggleEditing: noop,
    onAddWidget: noop,
    onSave: noop,
    onDiscard: noop,
    ...overrides,
  };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(<CustomDashboardToolbar {...props} />);
  });
  return container;
};

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  root = null;
  container = null;
});

describe("CustomDashboardToolbar — unavailable mode", () => {
  it("keeps the layout switcher and hides every mutating action", () => {
    const element = renderToolbar({ isUnavailable: true });

    // The escape hatch from a layout whose detail failed to load.
    expect(element.querySelector('button[title="dashboard.custom.layouts"]')).not.toBeNull();
    expect(element.querySelector('button[title="dashboard.custom.layout_actions"]')).toBeNull();
    expect(element.textContent).not.toContain("dashboard.custom.add_widget");
    expect(element.textContent).not.toContain("dashboard.custom.save");
    expect(element.textContent).not.toContain("dashboard.custom.done");
  });

  it("still shows the normal editing actions when available", () => {
    const element = renderToolbar();

    expect(element.textContent).toContain("dashboard.custom.add_widget");
    expect(element.textContent).toContain("dashboard.custom.save");
    expect(element.textContent).toContain("dashboard.custom.done");
    expect(element.querySelector('button[title="dashboard.custom.layout_actions"]')).not.toBeNull();
  });

  it("does not offer New layout while unavailable", () => {
    // Its name modal is not mounted in the unavailable branch, so offering the item would be
    // a click that does nothing.
    const element = renderToolbar({ isUnavailable: true });
    openSwitcher(element);

    expect(element.textContent).not.toContain("dashboard.custom.new_layout");
  });

  it("offers New layout when available", () => {
    const element = renderToolbar();
    openSwitcher(element);

    expect(element.textContent).toContain("dashboard.custom.new_layout");
  });
});
