// The Store detail modal's read-only blocks: the columns stay exactly as the list renders them (so
// the TABLE never grows), and everything the columns do not carry appears in the modal as its own
// tab. The split is the point of the whole `detailExtra` / `detailExtraTabs` pair, so it is
// asserted on the rendered order rather than on the pieces in isolation.
//
// The ruling covered here: Additional Info reads Store Codes & Format -> Location -> Contact ->
// Operation, and Loop Email is a tab of its own rather than one more section to scroll past.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Column } from "@/cms/types/product";
import type { Store } from "@/cms/types/store";
import DetailModal from "@/cms/components/crm/DetailModal";
import StoreDetailExtension from "./StoreDetailExtension";
import StoreLoopEmailExtension from "./StoreLoopEmailExtension";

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
  locationCode: "TH15000001",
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

/** One entry per section heading, in render order. */
const sectionTitles = (): string[] => Array.from(container.querySelectorAll("h3"))
  .map(heading => (heading.textContent ?? "").trim());

describe("StoreDetailExtension", () => {
  it("renders the attribute sections in the ruled order", async () => {
    await render(<StoreDetailExtension store={STORE} />);

    expect(sectionTitles()).toEqual([
      "crud.store.form.section.storeCodes",
      "crud.store.form.section.location",
      "crud.store.form.section.contact",
      "crud.store.form.section.operation"
    ]);

    // Loop Email has its own tab now, so it must not be one of these sections.
    expect(sectionTitles()).not.toContain("crud.store.form.section.loopEmail");
  });

  it("renders the store's codes, format and operation values", async () => {
    await render(<StoreDetailExtension store={STORE} />);

    const text = container.textContent ?? "";

    expect(text).toContain("crud.store.form.storeCode.label");
    expect(text).toContain("5001");
    // The RMS cell is copied whole: the roster keeps RMS and GMIS in one column, and splitting it
    // would drop half of what the record says.
    expect(text).toContain("5001 / GMIS-778899");
    // The customer's own location code, which CreateStore keeps apart from the store number.
    expect(text).toContain("crud.store.form.locationCode.label");
    expect(text).toContain("TH15000001");
    expect(text).toContain("1994-10-28");
    expect(text).toContain("09:00 - 21:00");
  });

  it("labels the district row in levels, the same word the form uses", async () => {
    await render(<StoreDetailExtension store={STORE} />);

    expect(container.textContent).toContain("crud.store.form.location.level3");
    expect(container.textContent).toContain("REG-HS | BKK | SEACON");
  });

  it("puts the codes and the store format FIRST, above the location", async () => {
    await render(<StoreDetailExtension store={{ ...STORE, storeFormat: "Hypermarket" }} />);

    const sections = Array.from(container.querySelectorAll("section"));
    const first = sections[0].textContent ?? "";

    expect((sections[0].querySelector("h3")?.textContent ?? "").trim())
      .toBe("crud.store.form.section.storeCodes");

    // …and it is the section that carries the format, which the list no longer shows at all.
    expect(first).toContain("Hypermarket");
    expect(first).toContain("crud.store.form.rmsCode.label");
    expect(first).toContain("5001 / GMIS-778899");
  });

  it("says '-' for a field the record does not carry", async () => {
    await render(<StoreDetailExtension store={{ ...STORE, remark: undefined, tel2: undefined }} />);

    const rows = Array.from(container.querySelectorAll("dd")).map(node => (node.textContent ?? "").trim());

    // Two absent fields among the ones the fixture does carry, and no empty cell that would read
    // as "not loaded" instead of "not recorded".
    expect(rows.filter(row => row === "-").length).toBeGreaterThanOrEqual(2);
  });

  it("shows the 24-hour flag instead of two times when the store is open 24 hours", async () => {
    await render(<StoreDetailExtension store={{ ...STORE, is24Hours: true, openTime: undefined, closeTime: undefined }} />);

    expect(container.textContent).toContain("crud.store.form.is24Hours.label");
  });
});

describe("StoreLoopEmailExtension", () => {
  it("holds the TO mailbox and the four CC lists", async () => {
    await render(<StoreLoopEmailExtension store={STORE} />);

    const text = container.textContent ?? "";

    expect(sectionTitles()).toEqual(["crud.store.form.section.loopEmail"]);
    expect(text).toContain("crud.store.form.storeEmail.label");
    expect(text).toContain("store001@lotuss.com");

    for (const key of ["agmEmails", "gpmEmails", "sfcEmails", "operationHoEmails"]) {
      expect(text).toContain(`crud.store.form.${key}.label`);
    }
  });

  it("renders a CC list one address per line", async () => {
    await render(<StoreLoopEmailExtension store={STORE} />);

    const agm = Array.from(container.querySelectorAll("dd"))
      .find(node => (node.textContent ?? "").includes("agm11@lotuss.com"));

    expect(agm?.querySelectorAll("div")).toHaveLength(2);
    expect(agm?.textContent).toBe("agm11@lotuss.comagm12@lotuss.com");
  });

  it("says '-' for a CC list the record does not carry", async () => {
    await render(<StoreLoopEmailExtension store={{ ...STORE, gpmEmails: undefined }} />);

    const rows = Array.from(container.querySelectorAll("dd")).map(node => (node.textContent ?? "").trim());

    expect(rows).toContain("-");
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
    expect(text.indexOf("COLUMN-STORE-NAME")).toBeLessThan(text.indexOf("crud.store.form.section.storeCodes"));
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
    expect(container.textContent).not.toContain("crud.store.form.section.storeCodes");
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
    expect(container.textContent).toContain("crud.store.form.section.storeCodes");
    // The columns are the OTHER tab now, not an extra block above it.
    expect(container.textContent).not.toContain("COLUMN-STORE-NAME");
  });

  it("renders a THIRD tab for a screen that supplies extraTabs, and switches to it", async () => {
    // The Store screen's shape: columns, attribute sections, then Loop Email.
    await render(
      <DetailModal
        open
        data={STORE}
        columns={COLUMNS}
        title="Item Details"
        renderExtra={store => <StoreDetailExtension store={store} />}
        extraTabLabel="crud.store.form.tab.additional"
        columnsTabLabel="crud.store.form.tab.general"
        extraTabs={[
          {
            id: "loopEmail",
            label: "crud.store.form.tab.loopEmail",
            render: store => <StoreLoopEmailExtension store={store} />
          }
        ]}
        onClose={() => {}}
      />
    );

    const tabs = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));

    expect(tabs.map(tab => tab.textContent)).toEqual([
      "crud.store.form.tab.general",
      "crud.store.form.tab.additional",
      "crud.store.form.tab.loopEmail"
    ]);
    expect(tabs.map(tab => tab.id)).toEqual([
      "detail-modal-tab-columns",
      "detail-modal-tab-extra",
      "detail-modal-tab-loopEmail"
    ]);

    // Still opens on the grid.
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");

    await act(async () => {
      tabs[2].click();
    });

    expect(tabs[2].getAttribute("aria-selected")).toBe("true");
    expect(container.textContent).toContain("crud.store.form.section.loopEmail");
    expect(container.textContent).toContain("store001@lotuss.com");
    expect(container.textContent).not.toContain("crud.store.form.section.storeCodes");
    expect(container.textContent).not.toContain("COLUMN-STORE-NAME");

    // The panel is labelled by the tab that is open, so assistive tech follows the switch.
    expect(required(container.querySelector('[role="tabpanel"]'), "tab panel").getAttribute("aria-labelledby"))
      .toBe("detail-modal-tab-loopEmail");
  });

  it("can be tabbed with extraTabs alone, without a renderExtra block", async () => {
    await render(
      <DetailModal
        open
        data={STORE}
        columns={COLUMNS}
        title="Item Details"
        extraTabs={[{ id: "loopEmail", label: "LOOP-EMAIL", render: store => <StoreLoopEmailExtension store={store} /> }]}
        onClose={() => {}}
      />
    );

    const tabs = Array.from(container.querySelectorAll('[role="tab"]'));

    expect(tabs.map(tab => tab.textContent)).toEqual(["Item Details", "LOOP-EMAIL"]);
    expect(container.textContent).toContain("COLUMN-STORE-NAME");
  });

  it("renders exactly as before when no extension is supplied", async () => {
    await render(
      <DetailModal open data={STORE} columns={COLUMNS} title="Item Details" onClose={() => {}} />
    );

    const text = container.textContent ?? "";

    // No tab strip at all for the screens that were happy with a plain grid.
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(0);
    expect(container.querySelector('[role="tabpanel"]')).toBeNull();
    expect(text).toContain("COLUMN-STORE-NAME");
    expect(text).not.toContain("crud.store.form.section.loopEmail");
  });
});
