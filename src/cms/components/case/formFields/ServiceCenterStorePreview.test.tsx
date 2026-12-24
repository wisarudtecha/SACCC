// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import type { Area } from "@/cms/store/api/area";
import ServiceCenterStorePreview from "./StorePreviewPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { useReadStoreQuery } = vi.hoisted(() => ({
  useReadStoreQuery: vi.fn()
}));

vi.mock("@/cms/store/api/storeApi", () => ({
  useReadStoreQuery
}));

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => {},
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  isLoading: false,
  t: (key: string, params?: Record<string, string | number>) => {
    if (!params) return key;
    return Object.entries(params).reduce(
      (text, [name, value]) => text.split(`{{${name}}}`).join(String(value)),
      key
    );
  }
};

const area = (overrides: Partial<Area> = {}): Area => ({
  id: "area-1",
  orgId: "org-1",
  countryId: "TH",
  provId: "10",
  distId: "1001",
  districtEn: "Phra Nakhon",
  districtTh: "พระนคร",
  districtActive: true,
  provinceEn: "Bangkok",
  provinceTh: "กรุงเทพมหานคร",
  provinceActive: true,
  countryEn: "Thailand",
  countryTh: "ประเทศไทย",
  countryActive: true,
  ...overrides
});

const envelope = (data: unknown[], status = "0") => ({
  status,
  msg: status === "0" ? "Success" : "Failure",
  desc: "",
  data
});

const matchingStore = (overrides: Record<string, unknown> = {}) => ({
  id: "store-a",
  storeId: "store-a",
  en: "Store Alpha",
  th: "ร้านแอลฟา",
  active: true,
  countryId: "TH",
  provId: "10",
  distId: "1001",
  storeTel: "02-111",
  tel2: "02-222",
  sfc: "SFC Person",
  sfcAssignment: "SFC - Bangkok 1 - 1",
  sfcTel: "081-111-1111",
  sfcMail: "sfc@lotuss.com",
  agmName: "AGM Person",
  agmNo: "Hyper AGM-01",
  agmZone: "Hyper Area General Manager 01",
  agmMail: "agm@lotuss.com",
  ...overrides
});

let container: HTMLDivElement;
let root: Root;

const renderPreview = (areaValue: Area | null | undefined): void => {
  act(() => {
    root.render(
      <LanguageContext.Provider value={languageValue}>
        <ServiceCenterStorePreview area={areaValue} className="col-span-2" />
      </LanguageContext.Provider>
    );
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  useReadStoreQuery.mockReturnValue({
    currentData: undefined,
    isError: false,
    error: null
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useReadStoreQuery.mockReset();
});

describe("ServiceCenterStorePreview", () => {
  it("does not query and renders nothing without a Service Center", () => {
    renderPreview(null);

    expect(useReadStoreQuery).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ skip: true })
    );
    expect(container.querySelector("section")).toBeNull();
    expect(container.textContent).toBe("");
  });

  it("queries the selected area with the active triad filter and renders store details", () => {
    useReadStoreQuery.mockReturnValue({
      currentData: envelope([matchingStore()]),
      isError: false,
      error: null
    });

    renderPreview(area());

    expect(useReadStoreQuery).toHaveBeenCalledWith(
      {
        start: 0,
        length: 50,
        countryId: "TH",
        provId: "10",
        distId: "1001",
        active: true
      },
      expect.objectContaining({ skip: false })
    );
    expect(container.querySelector("section")).not.toBeNull();
    const text = container.textContent ?? "";
    expect(text).toContain("Store Alpha");
    expect(text).toContain("02-111");
    expect(text).toContain("02-222");
    expect(text).toContain("SFC Person");
    expect(text).toContain("SFC - Bangkok 1 - 1");
    expect(text).toContain("081-111-1111");
    expect(text).toContain("sfc@lotuss.com");
    expect(text).toContain("AGM Person");
    expect(text).toContain("Hyper AGM-01");
    expect(text).toContain("Hyper Area General Manager 01");
    expect(text).toContain("agm@lotuss.com");
    expect(text).toContain("case.display.service_center_store_preview.title");
    expect(container.querySelectorAll("article")).toHaveLength(1);
  });

  it("renders every active store card from the current payload", () => {
    useReadStoreQuery.mockReturnValue({
      currentData: envelope([
        matchingStore({ id: "store-a", en: "Alpha" }),
        matchingStore({ id: "store-b", en: "Beta" })
      ]),
      isError: false,
      error: null
    });

    renderPreview(area());

    expect(container.querySelectorAll("article")).toHaveLength(2);
    expect(container.textContent).toContain("Alpha");
    expect(container.textContent).toContain("Beta");
  });

  it("reads currentData only, never stale data from a previous query arg", () => {
    useReadStoreQuery.mockReturnValue({
      data: envelope([matchingStore({ en: "Stale Store" })]),
      currentData: undefined,
      isError: false,
      error: null
    });

    renderPreview(area());

    expect(container.querySelector("section")).toBeNull();
    expect(container.textContent).toBe("");
  });

  it("renders nothing for empty, inactive-only, mismatched-area, or error payloads", () => {
    const cases = [
      { currentData: envelope([]), isError: false, error: null },
      { currentData: envelope([matchingStore({ active: false })]), isError: false, error: null },
      { currentData: envelope([matchingStore({ distId: "9999" })]), isError: false, error: null },
      { currentData: envelope([], "-1"), isError: false, error: null },
      { currentData: envelope([], "401"), isError: false, error: null },
      { currentData: envelope([matchingStore()]), isError: true, error: new Error("401") }
    ];
    for (const queryResult of cases) {
      useReadStoreQuery.mockReturnValue(queryResult);
      renderPreview(area());
      expect(container.querySelector("section"), JSON.stringify(queryResult)).toBeNull();
      expect(container.querySelector("[role='alert']")).toBeNull();
      expect(container.querySelector("button")).toBeNull();
      expect(container.textContent).toBe("");
    }
  });

  it("renders a dash for a missing field group", () => {
    useReadStoreQuery.mockReturnValue({
      currentData: envelope([matchingStore({ storeTel: "", tel2: "", sfc: "", sfcAssignment: "", sfcTel: "", sfcMail: "" })]),
      isError: false,
      error: null
    });

    renderPreview(area());

    expect(container.querySelector("section")).not.toBeNull();
    expect(container.textContent).toContain("Store Alpha");
    expect(container.querySelectorAll("dd").length).toBeGreaterThan(0);
  });

  it("collapses and expands the preview content with an accessible button", async () => {
    useReadStoreQuery.mockReturnValue({
      currentData: envelope([matchingStore()]),
      isError: false,
      error: null
    });
    renderPreview(area());

    const findButton = (label: string): HTMLButtonElement => {
      const button = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
        candidate => candidate.getAttribute("aria-label") === label
      );
      if (!button) throw new Error(`button not found: ${label}`);
      return button;
    };

    const section = container.querySelector("section");
    if (!section) throw new Error("expected preview section");
    const headingId = section.getAttribute("aria-labelledby");
    if (!headingId) throw new Error("preview section has no aria-labelledby");

    const collapseButton = findButton("case.display.service_center_store_preview.collapse");
    expect(collapseButton.getAttribute("aria-expanded")).toBe("true");
    expect(collapseButton.textContent?.trim()).toBe("");
    expect(collapseButton.querySelector("svg")).not.toBeNull();
    const contentId = collapseButton.getAttribute("aria-controls");
    if (!contentId) throw new Error("collapse button has no aria-controls");
    expect(container.querySelector(`[id="${contentId}"]`)).not.toBeNull();
    expect(container.textContent).toContain("Store Alpha");

    await act(async () => {
      collapseButton.click();
    });

    const expandButton = findButton("case.display.service_center_store_preview.expand");
    expect(expandButton.getAttribute("aria-expanded")).toBe("false");
    expect(expandButton.querySelector("svg")).not.toBeNull();
    expect(container.querySelector(`[id="${contentId}"]`)).toBeNull();
    expect(container.innerHTML).not.toContain("Store Alpha");
    expect(container.querySelector("section")).not.toBeNull();

    await act(async () => {
      expandButton.click();
    });

    expect(findButton("case.display.service_center_store_preview.collapse").getAttribute("aria-expanded")).toBe("true");
    expect(container.textContent).toContain("Store Alpha");
  });

  it("re-expands when the selected Service Center changes", async () => {
    useReadStoreQuery.mockReturnValue({
      currentData: envelope([matchingStore()]),
      isError: false,
      error: null
    });
    renderPreview(area());

    const collapseButton = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
      candidate => candidate.getAttribute("aria-label") === "case.display.service_center_store_preview.collapse"
    );
    if (!collapseButton) throw new Error("collapse button not found");
    await act(async () => {
      collapseButton.click();
    });
    expect(container.innerHTML).not.toContain("Store Alpha");

    useReadStoreQuery.mockReturnValue({
      currentData: envelope([matchingStore({ distId: "1002" })]),
      isError: false,
      error: null
    });
    renderPreview(area({ id: "area-2", distId: "1002" }));

    expect(container.textContent).toContain("Store Alpha");
    expect(
      [...container.querySelectorAll<HTMLButtonElement>("button")].some(
        candidate => candidate.getAttribute("aria-label") === "case.display.service_center_store_preview.collapse"
      )
    ).toBe(true);
  });
});
