// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CaseDetails } from "@/cms/types/case";
import { CaseFormFields } from "./caseFormFields";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/core/config/featureFlags", () => ({
  CASE_IOT_ENABLED: false
}));

vi.mock("@/core/hooks/useAuthorizedDistrictIds", () => ({
  useAuthorizedDistrictIds: () => []
}));

vi.mock("./caseFormOptions", () => ({
  readCachedAreas: () => [],
  readCachedCaseTypeSubTypes: () => [],
  readCachedCustomers: () => []
}));

vi.mock("./formFields", () => ({
  CaseAreaSelect: ({ enableStorePreview }: { enableStorePreview?: boolean }) => (
    <div data-testid="area-select" data-enable-store-preview={enableStorePreview ? "true" : "false"} />
  ),
  CaseAttachmentsSection: () => null,
  CaseCustomerSection: () => <div data-testid="customer-section" />,
  CaseDetailsInput: () => null,
  CaseDynamicForm: () => null,
  CaseIotDateInput: () => null,
  CaseIotDeviceInput: () => null,
  CaseLocationSection: () => <div data-testid="location-section" />,
  CasePriorityBadge: () => null,
  CaseSourceSelect: () => null,
  CaseTypeSelect: () => null,
  CaseWorkOrderRefInput: () => null,
  ServiceCenterRetryButton: () => null,
  capabilitiesForMode: () => ({
    lockCaseType: false,
    lockArea: false,
    autoLockedArea: false,
    showAttachments: false,
    autoFetchTypeForm: false,
    defaultIotDate: null
  }),
  useCaseTypeForm: () => ({
    selectedCaseTypeForm: null,
    isFormLoading: false,
    caseTypeOptions: [],
    selectedPriority: 0,
    handleCaseTypeChange: () => {},
    handleFormFieldChange: () => {}
  }),
  useResolveServiceCenter: () => ({
    status: "idle",
    isDisabled: false,
    retry: () => {}
  }),
  useServiceCenterMatch: () => ({
    status: "idle",
    matchedArea: null,
    incidentRadius: null
  }),
  ServiceCenterStorePreview: ({
    area,
    className
  }: {
    area?: { distId?: string };
    className?: string;
  }) => (
    <div
      data-testid="store-preview"
      data-dist-id={area?.distId ?? ""}
      data-class-name={className ?? ""}
    />
  )
}));

const selectedArea = {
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
  countryActive: true
};

let container: HTMLDivElement;
let root: Root;

const renderFields = (props: {
  isCreate: boolean;
  area?: typeof selectedArea;
}): void => {
  act(() => {
    root.render(
      <CaseFormFields
        caseState={{ area: props.area, customerData: { mobileNo: "0812345678" } } as CaseDetails}
        onCaseChange={() => {}}
        isCreate={props.isCreate}
        areaList={[selectedArea]}
      />
    );
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("CaseFormFields Service Center store preview", () => {
  it("renders the preview as a full-width grid child after Customer and before Location", () => {
    renderFields({ isCreate: true, area: selectedArea });

    const areaSelect = container.querySelector('[data-testid="area-select"]');
    const customer = container.querySelector('[data-testid="customer-section"]');
    const preview = container.querySelector('[data-testid="store-preview"]');
    const location = container.querySelector('[data-testid="location-section"]');

    if (!areaSelect || !customer || !preview || !location) {
      throw new Error("expected area, customer, preview and location sections");
    }

    expect(preview.getAttribute("data-dist-id")).toBe("1001");
    expect(preview.getAttribute("data-class-name")).toContain("col-span-2");
    expect(areaSelect.getAttribute("data-enable-store-preview")).toBe("true");

    const grid = areaSelect.parentElement?.parentElement;
    if (!grid) throw new Error("area select has no grid parent");
    expect(customer.parentElement).toBe(grid);
    expect(preview.parentElement).toBe(grid);
    expect(location.parentElement).toBe(grid);

    expect(
      customer.compareDocumentPosition(preview) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      preview.compareDocumentPosition(location) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("passes the loaded area to the preview in both Edit and Create modes", () => {
    renderFields({ isCreate: false, area: selectedArea });
    expect(
      container.querySelector('[data-testid="store-preview"]')?.getAttribute("data-dist-id")
    ).toBe("1001");

    renderFields({ isCreate: true, area: selectedArea });
    expect(
      container.querySelector('[data-testid="store-preview"]')?.getAttribute("data-dist-id")
    ).toBe("1001");
  });

  it("passes no area when the Service Center is empty", () => {
    renderFields({ isCreate: true });

    expect(
      container.querySelector('[data-testid="store-preview"]')?.getAttribute("data-dist-id")
    ).toBe("");
  });
});
