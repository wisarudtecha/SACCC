// The Area create dialog: the affordance that turns "this district is not in the list" into a
// record the store can be saved with.
//
// What is pinned here, in the order the mistakes would matter:
// - it renders with NO Provider at all (decision D4 - the same proof `StoreFormModal` carries, and
//   the reason the data layer lives in `StoreFormContainer`);
// - one dialog creates all three levels, because a district needs a province that may itself be
//   missing - the level toggle is how the admin walks down to the record they actually wanted;
// - the required set is the one Area Management enforces, and a refused save says which field;
// - changing the country clears the province (a province is scoped to its country, so a stale
//   selection would submit one belonging to a different country);
// - a re-seed (a new `requestId`) throws away the previous attempt's text, so reopening the
//   dialog after creating a parent never resurrects what was typed for the child.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreAreaDraft } from "@/cms/utils/storeAreaCreate";
import type { StoreAreaOption } from "@/cms/utils/storeAreaOptions";
import { StoreAreaCreateModal, type StoreAreaCreateModalProps } from "./StoreAreaCreateModal";

vi.mock("@/core/hooks/useTranslation", () => ({
  // Returning the key makes every label assertable without a catalog. The catalogs themselves are
  // checked in `stores/storeAreaI18n.test.ts`, which is the check a mocked `t` cannot make.
  useTranslation: () => ({ t: (key: string) => key, language: "en" })
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const COUNTRIES: StoreAreaOption[] = [
  { value: "REG-HS", label: "Hyper South", countryId: "REG-HS" },
  { value: "REG-N", label: "North", countryId: "REG-N" }
];

const PROVINCES: StoreAreaOption[] = [
  { value: "BKK", label: "Bangkok", countryId: "REG-HS" },
  { value: "CNX", label: "Chiang Mai", countryId: "REG-N" }
];

let container: HTMLDivElement;
let root: Root;
let submitted: StoreAreaDraft[];

const seed = (overrides: Partial<StoreAreaCreateModalProps["seed"]> = {}) => ({
  level: "district" as const,
  countryId: "REG-HS",
  provId: "BKK",
  requestId: 1,
  ...overrides
});

async function mount(overrides: Partial<StoreAreaCreateModalProps> = {}): Promise<void> {
  submitted = [];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);

  const props: StoreAreaCreateModalProps = {
    open: true,
    seed: seed(),
    countryOptions: COUNTRIES,
    provinceOptions: PROVINCES,
    onSubmit: draft => {
      submitted.push(draft);
    },
    onCancel: () => {},
    ...overrides
  };

  await act(async () => {
    root.render(<StoreAreaCreateModal {...props} />);
  });
}

async function rerender(overrides: Partial<StoreAreaCreateModalProps>): Promise<void> {
  const props: StoreAreaCreateModalProps = {
    open: true,
    seed: seed(),
    countryOptions: COUNTRIES,
    provinceOptions: PROVINCES,
    onSubmit: draft => {
      submitted.push(draft);
    },
    onCancel: () => {},
    ...overrides
  };

  await act(async () => {
    root.render(<StoreAreaCreateModal {...props} />);
  });
}

function required<T extends Element>(element: T | null, what: string): T {
  if (!element) {
    throw new Error(`the dialog rendered no ${what}`);
  }

  return element;
}

/** Sets a native control's value the way a user would, so React's onChange runs. */
const setValue = (element: HTMLInputElement | HTMLSelectElement, value: string): void => {
  const prototype = element instanceof HTMLSelectElement
    ? HTMLSelectElement.prototype
    : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;

  act(() => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
};

const textControl = (key: "code" | "en" | "th"): HTMLInputElement => required(
  container.querySelector<HTMLInputElement>(`#store-area-create-${key}`),
  `input #store-area-create-${key}`
);

const selects = (): HTMLSelectElement[] => [...container.querySelectorAll<HTMLSelectElement>("select")];

const levelButton = (level: "country" | "province" | "district"): HTMLButtonElement => required(
  [...container.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")].find(
    button => button.getAttribute("aria-pressed") !== null
      && button.textContent === `crud.store.form.area_create.level.${level}`
  ) ?? null,
  `${level} level toggle`
);

const alerts = (): HTMLElement[] => [...container.querySelectorAll<HTMLElement>('[role="alert"]')];

async function submitForm(): Promise<void> {
  const form = required(container.querySelector("form"), "form");

  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

beforeEach(() => {
  container = document.createElement("div");
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container.remove();
});

describe("StoreAreaCreateModal", () => {
  it("renders nothing while it is closed", async () => {
    await mount({ open: false });

    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it("opens on the level the seed names, with both parents on the district level", async () => {
    await mount();

    expect(textControl("code")).toBeTruthy();
    // Country + province: a district has to say where it belongs.
    expect(selects()).toHaveLength(2);
    expect(levelButton("district").getAttribute("aria-pressed")).toBe("true");
  });

  it("offers no parent on the country level", async () => {
    await mount({ seed: seed({ level: "country", countryId: "", provId: "" }) });

    expect(selects()).toHaveLength(0);
    expect(levelButton("country").getAttribute("aria-pressed")).toBe("true");
  });

  it("switches level without losing the parent selection", async () => {
    await mount();

    await act(async () => {
      levelButton("province").click();
    });

    expect(selects()).toHaveLength(1);
    expect(selects()[0].value).toBe("REG-HS");
  });

  it("refuses a save that is missing a required field, and names every one", async () => {
    await mount();

    await submitForm();

    expect(submitted).toHaveLength(0);
    // code, Thai name, English name - the parents came from the seed.
    expect(alerts()).toHaveLength(3);
  });

  it("hands the complete draft to the caller", async () => {
    await mount();

    setValue(textControl("code"), "SEACON");
    setValue(textControl("th"), "ซีคอน");
    setValue(textControl("en"), "Seacon");

    await submitForm();

    expect(submitted).toEqual([
      {
        level: "district",
        countryId: "REG-HS",
        provId: "BKK",
        code: "SEACON",
        en: "Seacon",
        th: "ซีคอน",
        active: true
      }
    ]);
  });

  it("clears the province when the country changes", async () => {
    await mount();

    const [countrySelect, provinceSelect] = selects();

    expect(provinceSelect.value).toBe("BKK");

    setValue(countrySelect, "REG-N");

    // A province belongs to one country: keeping the old one would submit a mismatched pair.
    expect(selects()[1].value).toBe("");
    // ...and the province picker still offers only the newly chosen country's provinces.
    expect([...selects()[1].options].map(option => option.value)).toContain("CNX");
    expect([...selects()[1].options].map(option => option.value)).not.toContain("BKK");
  });

  it("disables the province picker until a country is chosen", async () => {
    await mount({ seed: seed({ countryId: "", provId: "" }) });

    expect(selects()[1].disabled).toBe(true);
  });

  it("shows the server's refusal instead of inventing one", async () => {
    await mount({ errorMessage: "duplicate district code" });

    expect(required(alerts()[0], "server error alert").textContent).toBe("duplicate district code");
  });

  it("re-seeds when it is reopened, so the previous attempt's text cannot come back", async () => {
    await mount();

    setValue(textControl("code"), "TYPED-ONCE");
    expect(textControl("code").value).toBe("TYPED-ONCE");

    // Creating the province above reopens the dialog one level down: a new requestId, same level.
    await rerender({ seed: seed({ requestId: 2 }) });

    expect(textControl("code").value).toBe("");
  });

  it("keeps the draft when the caller's save throws", async () => {
    await mount({
      onSubmit: () => {
        throw new Error("rejected");
      }
    });

    setValue(textControl("code"), "SEACON");
    setValue(textControl("th"), "ซีคอน");
    setValue(textControl("en"), "Seacon");

    await submitForm();

    // Nothing typed is lost while the caller reports the failure.
    expect(textControl("code").value).toBe("SEACON");
  });

  // Measured against the BFF: all three code columns are `character varying(10)`, and a longer
  // value is rejected with a bare "Failure" whose only readable text is a raw Postgres error.
  it("stops the code at the width the database accepts", async () => {
    await mount();

    expect(textControl("code").getAttribute("maxlength")).toBe("10");
    // The two name fields are not codes and carry no such limit.
    expect(textControl("th").getAttribute("maxlength")).toBeNull();
    expect(textControl("en").getAttribute("maxlength")).toBeNull();
  });

  it("refuses a code longer than the column, even when it got past the browser", async () => {
    await mount();

    // A paste is what the attribute guards against, but the rule has to hold on its own: a value
    // written programmatically must not reach the mutation only to come back as a SQL error.
    setValue(textControl("code"), "ABCDEFGHIJK");
    setValue(textControl("th"), "ซีคอน");
    setValue(textControl("en"), "Seacon");

    await submitForm();

    expect(submitted).toHaveLength(0);
    expect(required(alerts()[0], "length alert").textContent)
      .toContain("crud.store.form.area_create.code_too_long");
  });
});
