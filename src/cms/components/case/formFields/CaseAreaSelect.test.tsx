// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import type { Area } from "@/cms/store/api/area";
import type { CaseDetails } from "@/cms/types/case";
import { CaseAreaSelect } from "./CaseAreaSelect";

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

const areas = [
  area(),
  area({
    id: "area-2",
    distId: "1002",
    districtEn: "Dusit",
    districtTh: "ดุสิต"
  })
];

const storeRow = {
  id: "store-a",
  storeId: "store-a",
  en: "Store Alpha",
  th: "ร้านอัลฟา",
  active: true,
  countryId: "TH",
  provId: "10",
  distId: "1001",
  storeTel: "02-111",
  tel2: "02-222",
  sfc: "SFC Person",
  sfcAssignment: "SFC - Bangkok 4 - 1",
  sfcTel: "081-111-1111",
  sfcMail: "sfc@lotuss.com",
  agmName: "AGM Person",
  agmNo: "Hyper AGM-01",
  agmZone: "Hyper Area General Manager 01",
  agmMail: "agm@lotuss.com"
};

const envelope = (data: unknown[]) => ({
  status: "0",
  msg: "Success",
  desc: "",
  data
});

let container: HTMLDivElement;
let root: Root;

const renderSelect = (enableStorePreview: boolean): void => {
  act(() => {
    root.render(
      <LanguageContext.Provider value={languageValue}>
        <CaseAreaSelect
          caseState={{ area: undefined } as CaseDetails}
          onCaseChange={() => {}}
          areaList={areas}
          enableStorePreview={enableStorePreview}
        />
      </LanguageContext.Provider>
    );
  });
};

const openList = async (): Promise<void> => {
  const trigger = container.querySelector<HTMLButtonElement>("button");
  if (!trigger) throw new Error("select trigger not found");
  await act(async () => {
    trigger.click();
  });
};

const optionByText = (text: string): HTMLLIElement => {
  const option = [...container.querySelectorAll<HTMLLIElement>("li")].find(candidate =>
    (candidate.textContent ?? "").includes(text)
  );
  if (!option) throw new Error(`option not found: ${text}`);
  return option;
};

const hoverOption = async (option: HTMLLIElement): Promise<void> => {
  await act(async () => {
    option.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  });
};

const leaveOption = async (option: HTMLLIElement): Promise<void> => {
  await act(async () => {
    option.dispatchEvent(
      new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body })
    );
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  useReadStoreQuery.mockImplementation((args: { distId?: string }) => ({
    currentData: args.distId === "1001" ? envelope([storeRow]) : envelope([]),
    isError: false,
    error: null
  }));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useReadStoreQuery.mockReset();
  vi.useRealTimers();
});

describe("CaseAreaSelect store hover preview", () => {
  it("shows the hovered Service Center store preview after the hover delay", async () => {
    renderSelect(true);
    await openList();

    await hoverOption(optionByText("Phra Nakhon"));
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(200);
    });

    const tooltip = document.body.querySelector('[role="tooltip"]');
    expect(tooltip).not.toBeNull();
    expect(tooltip?.textContent).toContain("Store Alpha");
    expect(tooltip?.textContent).toContain("02-111");
    expect(useReadStoreQuery).toHaveBeenCalledWith(
      expect.objectContaining({ countryId: "TH", provId: "10", distId: "1001", active: true }),
      expect.objectContaining({ skip: false })
    );
  });

  it("hides the hover preview when the pointer leaves the option", async () => {
    renderSelect(true);
    await openList();
    const option = optionByText("Phra Nakhon");
    await hoverOption(option);
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(document.body.querySelector('[role="tooltip"]')).not.toBeNull();

    await leaveOption(option);

    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  it("does not render hover preview when the feature flag is off", async () => {
    renderSelect(false);
    await openList();

    await hoverOption(optionByText("Phra Nakhon"));
    await act(async () => {
      vi.advanceTimersByTime(200);
    });

    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
    expect(useReadStoreQuery).not.toHaveBeenCalled();
  });

  it("renders nothing in the hover tooltip when the hovered area has no store", async () => {
    renderSelect(true);
    await openList();

    await hoverOption(optionByText("Dusit"));
    await act(async () => {
      vi.advanceTimersByTime(200);
    });

    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });
});
