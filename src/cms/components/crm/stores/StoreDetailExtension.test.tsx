// The Store detail modal's extension: the columns stay exactly as the list renders them (so the
// TABLE never grows), and everything the columns do not carry appears BELOW them. The distinction
// is the point of the whole `renderExtra` prop, so it is asserted on the rendered order rather than
// on the pieces in isolation.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Column } from "@/cms/types/product";
import type { Store } from "@/cms/types/store";
import DetailModal from "@/cms/components/crm/DetailModal";
import StoreDetailExtension from "./StoreDetailExtension";

vi.mock("@/core/hooks/useTranslation", () => ({
  // Returning the key makes every label assertable without a catalog.
  useTranslation: () => ({ t: (key: string) => key, language: "en" })
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STORE: Store = {
  id: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  createdBy: "tester",
  updatedBy: "tester",
  storeId: "ST-0001",
  orgId: "org-1",
  active: true,
  discount: 5,
  en: "HYPERMARKET_SEACON",
  th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์",
  storeCode: "5001",
  rmsCode: "5001 / GMIS-778899",
  countryId: "REG-HS",
  provId: "BKK",
  distId: "SEACON",
  goLiveDate: "1994-10-28",
  openTime: "09:00",
  closeTime: "21:00",
  storeEmail: "store001@lotuss.com",
  agmEmails: "agm11@lotuss.com; agm12@lotuss.com"
};

const COLUMNS: Column<Store>[] = [
  { key: "en", label: "COLUMN-STORE-NAME", sortable: false, width: "w-64", align: "left", colSpan: 2 }
];

let container: HTMLDivElement;
let root: Root;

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

const render = async (node: React.ReactNode): Promise<void> => {
  await act(async () => {
    root.render(node);
  });
};

/** The element, or a failure that names what was expected - the same helper the form test uses. */
function required<T extends Element>(element: T | null, what: string): T {
  if (!element) {
    throw new Error(`the modal rendered no ${what}`);
  }

  return element;
}

describe("StoreDetailExtension", () => {
  it("renders the store's attribute sections with their values", async () => {
    await render(<StoreDetailExtension store={STORE} />);

    const text = container.textContent ?? "";

    expect(text).toContain("crud.store.form.section.loopEmail");
    expect(text).toContain("crud.store.form.storeCode.label");
    expect(text).toContain("5001");
    // The RMS cell is copied whole: the roster keeps RMS and GMIS in one column, and splitting it
    // would drop half of what the record says.
    expect(text).toContain("5001 / GMIS-778899");
    expect(text).toContain("store001@lotuss.com");
    expect(text).toContain("1994-10-28");
    expect(text).toContain("09:00 - 21:00");
  });

  it("renders a CC list one address per line", async () => {
    await render(<StoreDetailExtension store={STORE} />);

    const agm = Array.from(container.querySelectorAll("dd"))
      .find(node => (node.textContent ?? "").includes("agm11@lotuss.com"));

    expect(agm?.querySelectorAll("div")).toHaveLength(2);
    expect(agm?.textContent).toBe("agm11@lotuss.comagm12@lotuss.com");
  });

  it("puts the codes and the store format LAST, not among the opening values", async () => {
    await render(<StoreDetailExtension store={{ ...STORE, storeFormat: "Hypermarket" }} />);

    const sections = Array.from(container.querySelectorAll("section"));

    expect((sections[sections.length - 1].querySelector("h3")?.textContent ?? "").trim())
      .toBe("crud.store.form.section.storeCodes");

    // …and it is the section that carries the format, which the list no longer shows at all.
    const last = sections[sections.length - 1].textContent ?? "";

    expect(last).toContain("Hypermarket");
    expect(last).toContain("crud.store.form.rmsCode.label");
    expect(last).toContain("5001 / GMIS-778899");
  });

  it("says '-' for a field the record does not carry", async () => {
    await render(<StoreDetailExtension store={{ ...STORE, remark: undefined, gpmEmails: undefined }} />);

    const rows = Array.from(container.querySelectorAll("dd")).map(node => (node.textContent ?? "").trim());

    // Two absent fields, two dashes - never an empty cell that reads as "not loaded".
    expect(rows.filter(row => row === "-").length).toBeGreaterThanOrEqual(2);
  });

  it("shows the 24-hour flag instead of two times when the store is open 24 hours", async () => {
    await render(<StoreDetailExtension store={{ ...STORE, is24Hours: true, openTime: undefined, closeTime: undefined }} />);

    expect(container.textContent).toContain("crud.store.form.is24Hours.label");
  });
});

describe("DetailModal with an extension", () => {
  it("keeps the column grid and renders the extension AFTER it", async () => {
    await render(
      <DetailModal
        open
        data={STORE}
        columns={COLUMNS}
        title="Item Details"
        renderExtra={store => <StoreDetailExtension store={store} />}
        onClose={() => {}}
      />
    );

    const text = container.textContent ?? "";

    // The pre-existing behaviour: the columns are still what the modal opens with.
    expect(text).toContain("COLUMN-STORE-NAME");
    expect(text).toContain("HYPERMARKET_SEACON");

    // …and the extension follows, rather than replacing anything.
    expect(text.indexOf("COLUMN-STORE-NAME")).toBeLessThan(text.indexOf("crud.store.form.section.loopEmail"));
  });

  it("turns the extension into a tab when a label is supplied, opening on the columns", async () => {
    await render(
      <DetailModal
        open
        data={STORE}
        columns={COLUMNS}
        title="Item Details"
        renderExtra={store => <StoreDetailExtension store={store} />}
        extraTabLabel="crud.store.form.tab.additional"
        columnsTabLabel="crud.store.form.tab.general"
        onClose={() => {}}
      />
    );

    const tabs = Array.from(container.querySelectorAll('[role="tab"]'));

    expect(tabs).toHaveLength(2);
    expect(tabs[0].textContent).toBe("crud.store.form.tab.general");
    expect(tabs[1].textContent).toBe("crud.store.form.tab.additional");

    // The modal still opens on what it always showed.
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(container.textContent).toContain("COLUMN-STORE-NAME");
    expect(container.textContent).not.toContain("crud.store.form.section.loopEmail");
  });

  it("shows only the extension once its tab is chosen", async () => {
    await render(
      <DetailModal
        open
        data={STORE}
        columns={COLUMNS}
        title="Item Details"
        renderExtra={store => <StoreDetailExtension store={store} />}
        extraTabLabel="crud.store.form.tab.additional"
        columnsTabLabel="crud.store.form.tab.general"
        onClose={() => {}}
      />
    );

    const extraTab = required(
      Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'))[1],
      "additional tab"
    );

    await act(async () => {
      extraTab.click();
    });

    expect(extraTab.getAttribute("aria-selected")).toBe("true");
    expect(container.textContent).toContain("crud.store.form.section.loopEmail");
    // The columns are the OTHER tab now, not an extra block above it.
    expect(container.textContent).not.toContain("COLUMN-STORE-NAME");
  });

  it("renders exactly as before when no extension is supplied", async () => {
    await render(
      <DetailModal open data={STORE} columns={COLUMNS} title="Item Details" onClose={() => {}} />
    );

    const text = container.textContent ?? "";

    // No tab strip at all for the screens that were happy with a plain grid.
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(0);
    expect(text).toContain("COLUMN-STORE-NAME");
    expect(text).not.toContain("crud.store.form.section.loopEmail");
  });
});
