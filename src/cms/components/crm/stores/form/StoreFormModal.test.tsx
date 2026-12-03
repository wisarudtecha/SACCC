// The Store form modal is DELIBERATELY independent of the rest of the app (decision D4):
// the new UI being absent or broken must leave the existing screens working. Everything it
// needs arrives through props, so it renders with no Redux store, no RTK Query cache and no
// Provider of any kind - which is what lets it be swapped into StoreView, or pulled out
// again, without touching anything else.
//
// The file covers BOTH branches of `STORE_WRITE_MODE`, because the two behave differently in ways
// that are invisible when wrong (ruling R12):
//
//   pending-backend  every attribute input is EDITABLE (decision D2: collect now, persist when the
//                    backend catches up) and the notice says what does not persist yet - while the
//                    four keys the backend accepts today stay the only thing submitted, with `en`
//                    as the only field required unconditionally, so today's create flow keeps
//                    working;
//   live             `storeFormat` + `distId` become required on top of `en`, because from then on
//                    they actually persist - but ONLY on create (ruling R22): no record saved
//                    before this feature carries either value, so requiring them on edit would make
//                    all 2,492 existing stores unsavable on the day the flag flips.
//
// Independent of the mode, two fields are not freely editable: the Store Code is locked while
// EDITING (filled in once, then fixed) and the Go-live date is a real date picker while CREATING
// and read-only text once the store exists.
//
// Independent of the mode (ruling R15), `th` is required exactly when nothing supplies it: no
// district selected, or a district whose own Thai name is empty. A district that does carry one
// satisfies the requirement, so the field can never block a save it is able to fill itself.
//
// The district option list arrives asynchronously, so two of its states are pinned here too: while
// it loads (or after it failed) a stored district must NOT be announced as "no longer in Area
// Management", and neither the Thai-name rule nor R22's district requirement may block a save on
// the strength of an empty list that is merely still empty.
//
// The mode is a module constant, so the tests mock the contract module with a live getter and the
// component reads it per render. Both halves are pinned so the exception cannot rot either way.
//
// Behaviours pinned here: it renders bare (the D4 proof); a store saved before this feature keeps
// its own names; a district that left Area Management is announced, not blank; choosing a district
// fills en/th from Area and locks them (decision D1: the district's OWN name, not the composite
// dropdown label); when Area has no Thai name, th is handed back - never English, never "?";
// and what onSubmit receives is form values, not DOM strings.
//
// Rulings R15/R17 add two more: th blocks a save only when nothing supplies it, and the fields sit
// in a real <form> - so Enter submits, Save is its submit control and Cancel never saves.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AGM_PERSONS,
  AGM_ZONES,
  GPM_PERSONS,
  RD_PERSONS,
  SFC_PERSONS,
  STORE_FORMATS
} from "@/cms/mocks/storeLookups";
import type { StoreLookups } from "@/cms/hooks/useStoreLookups";
import type { AreaCountryTree } from "@/cms/types/area";
import type { Store } from "@/cms/types/store";
import { STORE_WRITE_MODE, type StoreWriteMode } from "@/cms/utils/storeAttributeContract";
import type { StoreDistrictOption } from "@/cms/utils/storeDistrictOptions";
import type { StoreFormValues } from "@/cms/utils/storePayload";
import { StoreFormModal, type StoreFormModalProps } from "./StoreFormModal";
import { buildStoreFormLookupOptions } from "./storeFormFields";

// The mutable box the mocked getter reads, so one file can render either mode.
const modeBox = vi.hoisted(() => ({ value: "pending-backend" as StoreWriteMode }));

vi.mock("@/cms/utils/storeAttributeContract", async importOriginal => {
  const actual = await importOriginal<typeof import("@/cms/utils/storeAttributeContract")>();

  return {
    ...actual,
    get STORE_WRITE_MODE() {
      return modeBox.value;
    }
  };
});

vi.mock("@/core/hooks/useTranslation", () => ({
  // Returning the key makes every label assertable without a catalog.
  useTranslation: () => ({ t: (key: string) => key, language: "en" })
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LOOKUPS: StoreLookups = {
  storeFormats: STORE_FORMATS,
  agmZones: AGM_ZONES,
  rdPersons: RD_PERSONS,
  agmPersons: AGM_PERSONS,
  gpmPersons: GPM_PERSONS,
  sfcPersons: SFC_PERSONS,
  isLoading: false
};

// Area stores the store's own name at the district level, so this is the value en/th must
// end up equal to - and it is also what the dropdown shows now that each level has its own
// control (no more `district-province-country` string).
const SEACON: StoreDistrictOption = {
  value: "REG-HS|BKK|SEACON",
  countryId: "REG-HS",
  provId: "BKK",
  distId: "SEACON",
  districtEn: "HYPERMARKET_SEACON",
  districtTh: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์"
};

// The real state of this tenant's data: the Thai name was destroyed at the source.
const LADPRAO_WITHOUT_THAI: StoreDistrictOption = {
  value: "REG-HS|BKK|LADPRAO",
  countryId: "REG-HS",
  provId: "BKK",
  distId: "LADPRAO",
  districtEn: "HYPERMARKET_LADPRAO",
  districtTh: ""
};

const DISTRICTS: StoreDistrictOption[] = [SEACON, LADPRAO_WITHOUT_THAI];

// The Area hierarchy the two parent pickers are built from. Deliberately WIDER than DISTRICTS:
// the parents must offer a country whose store list is empty, which is the only way to reach the
// "nothing matches this filter" state at all.
const AREA_TREES: AreaCountryTree[] = [
  {
    id: 1, countryId: "REG-HS", en: "Hyper SOUTH", th: "ไฮเปอร์มาร์เก็ต ใต้", active: true,
    provinces: [
      { id: 2, provId: "BKK", en: "BANGKOK", th: "กรุงเทพมหานคร", active: true, districts: [] },
      { id: 3, provId: "NBI", en: "NONTHABURI", th: "นนทบุรี", active: true, districts: [] }
    ]
  },
  {
    id: 4, countryId: "REG-NORTH", en: "Hyper NORTH", th: "ไฮเปอร์มาร์เก็ต เหนือ", active: true,
    provinces: [
      { id: 5, provId: "CNX", en: "CHIANG MAI", th: "เชียงใหม่", active: true, districts: [] }
    ]
  }
];

const BASE_STORE: Store = {
  id: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  createdBy: "tester",
  updatedBy: "tester",
  storeId: "ST-0001",
  orgId: "org-1",
  active: true,
  discount: 5,
  en: "OLD NAME (EN)",
  th: "ชื่อเดิม"
};

let container: HTMLDivElement;
let root: Root;
let submitted: StoreFormValues[];

const store = (overrides: Partial<Store> = {}): Store => ({ ...BASE_STORE, ...overrides });

async function mount(
  overrides: Partial<StoreFormModalProps> = {},
  mode: StoreWriteMode = "pending-backend"
): Promise<void> {
  modeBox.value = mode;
  submitted = [];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);

  const props: StoreFormModalProps = {
    open: true,
    store: null,
    loading: false,
    title: "TITLE",
    submitLabel: "SAVE",
    cancelLabel: "CANCEL",
    districtOptions: DISTRICTS,
    areaTrees: AREA_TREES,
    lookups: LOOKUPS,
    onSubmit: values => {
      submitted.push(values);
    },
    onCancel: () => {},
    ...overrides
  };

  await act(async () => {
    root.render(<StoreFormModal {...props} />);
  });
}

function required<T extends Element>(element: T | null, what: string): T {
  if (!element) {
    throw new Error(`the form rendered no ${what}`);
  }

  return element;
}

/** The box that wraps one field. Every field has one, whatever control it holds. */
const fieldBox = (key: string): HTMLElement => required(
  container.querySelector<HTMLElement>(`#store-form-${key}-field`),
  `field box #store-form-${key}-field`
);

/** A control that is an <input> of its own (text, number, date, time, checkbox). */
const inputControl = (key: string): HTMLInputElement => required(
  container.querySelector<HTMLInputElement>(`#store-form-${key}`),
  `input #store-form-${key}`
);

const textareaControl = (key: string): HTMLTextAreaElement => required(
  fieldBox(key).querySelector<HTMLTextAreaElement>("textarea"),
  `textarea of ${key}`
);

const selectControl = (key: string): HTMLSelectElement => required(
  fieldBox(key).querySelector<HTMLSelectElement>("select"),
  `select of ${key}`
);

/** The clickable box of a CustomizableSelect (district, agmZone, agmCode, gpmCode, sfcCode). */
const customTrigger = (key: string): HTMLElement => required(
  fieldBox(key).querySelector<HTMLElement>(":scope > div > div"),
  `trigger of ${key}`
);

/** Leaf <div>s only: every ancestor of an option carries the same text. */
const optionWithText = (key: string, text: string): HTMLElement | null => Array.from(
  fieldBox(key).querySelectorAll<HTMLElement>("div")
).find(element => element.children.length === 0 && (element.textContent ?? "").trim() === text) ?? null;

async function openCustomSelect(key: string): Promise<void> {
  await act(async () => {
    customTrigger(key).click();
  });
}

async function pickDistrict(label: string): Promise<void> {
  const option = optionWithText("district", label);

  if (!option) {
    throw new Error(`the district select rendered no option "${label}"`);
  }

  await act(async () => {
    option.click();
  });
}

/**
 * Choose an option of one of the searchable Location levels (Level 1 / Level 2) by its label.
 *
 * These are `StoreSearchSelect` (a `CustomizableSelect`) rather than a native <select>, because
 * the requirement is that every Location level can be typed into - so driving one means opening
 * it and clicking the option, exactly as a user would.
 */
async function pickSearchOption(key: string, label: string): Promise<void> {
  await openCustomSelect(key);

  const option = optionWithText(key, label);

  if (!option) {
    throw new Error(`the ${key} select rendered no option "${label}"`);
  }

  await act(async () => {
    option.click();
  });
}

/** The label a searchable select is currently showing as its choice. */
const searchSelectText = (key: string): string => (customTrigger(key).textContent ?? "").trim();

/** Open a searchable select and return the search box it renders, to prove it can be typed into. */
async function searchBoxOf(key: string): Promise<HTMLInputElement> {
  await openCustomSelect(key);

  return required(fieldBox(key).querySelector<HTMLInputElement>("input"), `search box of ${key}`);
}

async function clickButton(label: string): Promise<void> {
  const element = button(label);

  await act(async () => {
    element.click();
  });
}

/** A button by its visible label. */
function button(label: string): HTMLButtonElement {
  return required(
    Array.from(container.querySelectorAll<HTMLButtonElement>("button"))
      .find(element => (element.textContent ?? "").trim() === label) ?? null,
    `button labelled "${label}"`
  );
}

/** Submit the form the way the Enter key does: a submit event on the form element itself. */
async function submitForm(): Promise<void> {
  const form = required(container.querySelector<HTMLFormElement>("form"), "form element");

  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

/** Type into a text control the way a keystroke does: through React's own value tracker. */
async function typeInto(key: string, value: string): Promise<void> {
  const input = inputControl(key);
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;

  await act(async () => {
    setValue?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Type into a textarea the same way, through its own value setter. */
async function typeIntoTextarea(key: string, value: string): Promise<void> {
  const control = textareaControl(key);
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;

  await act(async () => {
    setValue?.call(control, value);
    control.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Toggle a controlled checkbox the way a click does. */
async function toggleCheckbox(key: string): Promise<void> {
  await act(async () => {
    inputControl(key).click();
  });
}

const missingMessages = (): number => container.querySelectorAll('[role="alert"]').length;

/** Whether a field's label carries the required asterisk. */
const asterisked = (key: string): boolean =>
  fieldBox(key).querySelector("label span.text-red-500") !== null;

beforeEach(() => {
  submitted = [];
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("StoreFormModal while STORE_WRITE_MODE is pending-backend", () => {
  it("renders a store with no Provider of any kind", async () => {
    // Nothing in this file wraps the component in a Provider - the render passing at all is
    // the D4 proof. The assertions only prove it rendered the real form, not a placeholder.
    await mount({ store: store() });

    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain("TITLE");
    expect(inputControl("en")).toBeTruthy();
    expect(inputControl("storeCode")).toBeTruthy();
  });

  it("keeps the names of a store saved before this feature", async () => {
    await mount({ store: store() });

    expect(inputControl("en").value).toBe("OLD NAME (EN)");
    expect(inputControl("th").value).toBe("ชื่อเดิม");
    // No district stored: that is an empty field, not the "left Area Management" state.
    expect(container.textContent).not.toContain("crud.store.form.district_missing");
  });

  it("announces a district that is no longer in Area Management", async () => {
    await mount({
      store: store({ countryId: "REG-OLD", provId: "OLD-PROV", distId: "OLD-DIST" })
    });

    const text = container.textContent ?? "";

    expect(text).toContain("crud.store.form.district_missing");
    // The stored value itself, so an admin can see what the record points at.
    expect(text).toContain("REG-OLD|OLD-PROV|OLD-DIST");
  });

  it("leaves every attribute editable and still saves only the four legacy keys", async () => {
    // Decision D2: the new inputs are usable NOW and the backend catches up later, so nothing here
    // is disabled - the notice states what does not persist, instead of a greyed-out form stating
    // it by accident.
    expect(STORE_WRITE_MODE).toBe("pending-backend");

    await mount({ store: store() });

    // No banner about the backend: the team removed it from the screen.
    expect(container.querySelector('[role="status"]')).toBeNull();

    expect(textareaControl("address").disabled).toBe(false);
    expect(selectControl("storeFormat").disabled).toBe(false);
    expect(inputControl("is24Hours").disabled).toBe(false);
    // The ONE attribute nobody types is the Store Code: the backend generates it, so the form only
    // displays it (see the access rules below); everything else is editable.
    expect(inputControl("storeCode").readOnly).toBe(true);

    // The district picker opens and its options are selectable.
    await openCustomSelect("district");
    expect(optionWithText("district", SEACON.districtEn)).not.toBeNull();

    // The four keys the backend accepts today stay usable.
    expect(inputControl("en").disabled).toBe(false);
    expect(inputControl("th").disabled).toBe(false);
    expect(inputControl("discount").disabled).toBe(false);

    // `storeFormat` and `district` carry no asterisk in this mode: they are editable, but the save
    // does not require them until they persist, and the marker must not promise otherwise.
    expect(asterisked("en")).toBe(true);
    expect(asterisked("storeFormat")).toBe(false);
    expect(asterisked("district")).toBe(false);

    // …and a store can still be edited with them alone: `en` is the only required field.
    await clickButton("SAVE");

    expect(submitted).toHaveLength(1);
    expect(submitted[0].en).toBe("OLD NAME (EN)");
    expect(submitted[0].discount).toBe(5);
    expect(submitted[0].storeFormat).toBeUndefined();
    expect(submitted[0].distId).toBeUndefined();
    // A record's identity never travels inside form values, even on the fallback path.
    expect(submitted[0]).not.toHaveProperty("storeId");
    expect(submitted[0]).not.toHaveProperty("orgId");
  });

  it("refuses to submit without the required English name", async () => {
    // The Thai name is filled here, so `en` is the only blocker this case is about; R15's own
    // cases sit in their own tests below.
    await mount({ store: store({ en: "", th: "ชื่อเดิม" }) });

    await clickButton("SAVE");

    expect(submitted).toHaveLength(0);
    expect(missingMessages()).toBe(1);
    expect(container.querySelector("#store-form-en-error")).not.toBeNull();
    expect(container.textContent).toContain("common.required_field");
  });

  it("refuses a Thai name that nothing supplies", async () => {
    // Ruling R15: no district chosen means nothing can fill `th`, and a blank Thai store name is
    // what this tenant cannot recover from later. `en` is filled, so `th` is the only blocker.
    await mount({ store: store({ en: "SEACON (EN)", th: "" }) });

    await clickButton("SAVE");

    expect(submitted).toHaveLength(0);
    expect(container.querySelector("#store-form-th-error")).not.toBeNull();
    expect(container.querySelector("#store-form-en-error")).toBeNull();
    expect(missingMessages()).toBe(1);
  });

  it("fills a blank Thai name from the district the record already points at", async () => {
    // Ruling R19, in today's mode: the record points at a district whose Thai name exists, so the
    // field is seeded from it and the save carries the district's name instead of "".
    await mount({
      store: store({
        countryId: SEACON.countryId,
        provId: SEACON.provId,
        distId: SEACON.distId,
        en: "SEACON (EN)",
        th: ""
      })
    });

    const thaiName = inputControl("th");

    expect(thaiName.value).toBe(SEACON.districtTh);
    expect(thaiName.readOnly).toBe(false);
    expect(thaiName.disabled).toBe(false);

    await clickButton("SAVE");

    expect(submitted).toHaveLength(1);
    expect(submitted[0].th).toBe(SEACON.districtTh);
  });
});

describe("StoreFormModal once STORE_WRITE_MODE is live", () => {
  it("enables every editable attribute and shows no banner in either mode", async () => {
    await mount({ store: store() }, "live");

    // The guard goes after the mount: `mount` is what puts the mocked mode into "live".
    expect(STORE_WRITE_MODE).toBe("live");
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(textareaControl("address").disabled).toBe(false);
    expect(selectControl("storeFormat").disabled).toBe(false);
    // Editing an existing record: the Store Code is read-only in every mode (the backend owns it).
    expect(inputControl("storeCode").readOnly).toBe(true);

    // The district picker works, which is what makes en/th derivable at all.
    await openCustomSelect("district");
    expect(optionWithText("district", SEACON.districtEn)).not.toBeNull();
  });

  it("fills en/th from the chosen district and locks them", async () => {
    await mount({ store: store() }, "live");

    await openCustomSelect("district");
    await pickDistrict(SEACON.districtEn);

    // The district's own name, not the composite "…-BANGKOK-Hyper SOUTH" label.
    expect(inputControl("en").value).toBe(SEACON.districtEn);
    expect(inputControl("th").value).toBe(SEACON.districtTh);
    expect(inputControl("en").readOnly).toBe(true);
    expect(inputControl("th").readOnly).toBe(true);
  });

  it("hands th back to the admin when Area has no Thai name for the district", async () => {
    await mount({ store: store({ th: "" }) }, "live");

    await openCustomSelect("district");
    await pickDistrict(LADPRAO_WITHOUT_THAI.districtEn);

    const thaiName = inputControl("th");

    expect(thaiName.readOnly).toBe(false);
    expect(container.textContent).toContain("crud.store.form.district_autofilled_hint");
    // Never English, never "?" - an empty Thai name is the honest state.
    expect(thaiName.value).toBe("");
  });

  it("requires the store format and the district when CREATING", async () => {
    // Ruling R22: the requirement exists, but only for a record that does not exist yet. `en` (and,
    // by R15, `th`) are filled first, so the only blockers left are the two attribute keys.
    await mount({ store: null }, "live");
    await typeInto("en", "NEW_STORE (EN)");
    await typeInto("th", "ร้านใหม่");

    // The asterisk follows the same flag as the validation (R22 + M9).
    expect(asterisked("storeFormat")).toBe(true);
    expect(asterisked("district")).toBe(true);

    await clickButton("SAVE");

    expect(submitted).toHaveLength(0);
    expect(container.querySelector("#store-form-storeFormat-error")).not.toBeNull();
    expect(container.querySelector("#store-form-district-error")).not.toBeNull();
    expect(missingMessages()).toBe(2);
  });

  it("lets an existing record with no format and no district save (R22, the flip-day case)", async () => {
    // The flip-day blocker: no legacy record carries either value, so requiring them on EDIT would
    // make all 2,492 existing stores unsavable the moment the flag turns live. Editing one field of
    // such a record must still work.
    await mount({ store: store() }, "live");

    expect(inputControl("en").value).toBe("OLD NAME (EN)");

    await clickButton("SAVE");

    expect(submitted).toHaveLength(1);
    expect(container.querySelector("#store-form-storeFormat-error")).toBeNull();
    expect(container.querySelector("#store-form-district-error")).toBeNull();
    expect(submitted[0].storeFormat).toBeUndefined();
    expect(submitted[0].distId).toBeUndefined();
    // …and neither field advertises a requirement that no longer exists (M9).
    expect(asterisked("storeFormat")).toBe(false);
    expect(asterisked("district")).toBe(false);
  });

  it("submits form values, not the DOM's strings", async () => {
    await mount({
      store: store({
        countryId: SEACON.countryId,
        provId: SEACON.provId,
        distId: SEACON.distId,
        storeFormat: "Hypermarket",
        storeCode: "5001",
        latitude: 13.6924626,
        longitude: null
      })
    }, "live");

    // Ruling R13: the record says "OLD NAME (EN)" while its district says HYPERMARKET_SEACON, so
    // the name stays the admin's to correct and the divergence is shown. Opening a record never
    // rewrites it - only an explicit save after an explicit edit may change a name.
    expect(inputControl("en").readOnly).toBe(false);
    expect(container.textContent).toContain("crud.store.form.district_name_mismatch");

    await clickButton("SAVE");

    expect(submitted).toHaveLength(1);

    const values = submitted[0];

    expect(values.latitude).toBe(13.6924626);
    expect(values.longitude).toBeNull();
    expect(values.discount).toBe(5);
    expect(values.active).toBe(true);
    expect(values.is24Hours).toBe(false);
    expect(values.storeFormat).toBe("Hypermarket");
    expect(values.countryId).toBe(SEACON.countryId);
    expect(values.provId).toBe(SEACON.provId);
    expect(values.distId).toBe(SEACON.distId);
    // The admin's value, not the district's: submitting must not rename the store behind them.
    expect(values.en).toBe("OLD NAME (EN)");
    // The record's identity never travels back inside form values.
    expect(values).not.toHaveProperty("storeId");
    expect(values).not.toHaveProperty("orgId");
  });

  it("locks a name that already says what its district says", async () => {
    // The complement of the mismatch case: only an exact match is read-only.
    await mount({
      store: store({
        countryId: SEACON.countryId,
        provId: SEACON.provId,
        distId: SEACON.distId,
        en: SEACON.districtEn,
        th: SEACON.districtTh
      })
    }, "live");

    expect(inputControl("en").readOnly).toBe(true);
    expect(inputControl("th").readOnly).toBe(true);
    expect(container.textContent).not.toContain("crud.store.form.district_name_mismatch");
  });

  it("clears the requirements a district choice resolves", async () => {
    // The un-clearable-error sequence: raise the errors first, then let the district fill en/th.
    // A create on purpose (R22): the District error only exists while creating, and that is the
    // sequence an admin actually walks through.
    await mount({ store: null }, "live");

    await clickButton("SAVE");

    // en (required), th (R15: nothing supplies it yet), storeFormat and district.
    expect(container.querySelector("#store-form-en-error")).not.toBeNull();
    expect(container.querySelector("#store-form-district-error")).not.toBeNull();
    expect(missingMessages()).toBe(4);

    await openCustomSelect("district");
    await pickDistrict(SEACON.districtEn);

    // Both were resolved by the choice, so both messages are gone - not left red until reopen.
    expect(container.querySelector("#store-form-en-error")).toBeNull();
    expect(container.querySelector("#store-form-district-error")).toBeNull();
    // The one the choice cannot resolve stays: the format is still empty.
    expect(container.querySelector("#store-form-storeFormat-error")).not.toBeNull();
    expect(missingMessages()).toBe(1);
  });

  it("fills a blank Thai name from the district and saves it", async () => {
    // Ruling R19's first branch: the district knows a Thai name, so a record with none is seeded
    // with it - editable, not required - instead of showing and saving "". A blank Thai store name
    // is the outcome this whole rule exists to prevent.
    await mount({
      store: store({
        countryId: SEACON.countryId,
        provId: SEACON.provId,
        distId: SEACON.distId,
        storeFormat: "Hypermarket",
        th: ""
      })
    }, "live");

    const thaiName = inputControl("th");

    expect(thaiName.value).toBe(SEACON.districtTh);
    // Seeded, never locked: the admin may still change it before saving.
    expect(thaiName.readOnly).toBe(false);
    expect(container.querySelector("#store-form-th-error")).toBeNull();
    // Nor announced as a divergence from the very district that supplied it. Scoped to the `th`
    // box on purpose: `en` diverges from Area here, so the hint does appear - on that field.
    expect(fieldBox("th").textContent).not.toContain("crud.store.form.district_name_mismatch");

    await clickButton("SAVE");

    expect(submitted).toHaveLength(1);
    expect(submitted[0].th).toBe(SEACON.districtTh);
  });

  it("never overwrites a Thai name the record already has", async () => {
    // R13 still holds: the seeding only fills an EMPTY name, so a name that differs from the
    // district's stays the admin's to change - not the form's.
    await mount({
      store: store({
        countryId: SEACON.countryId,
        provId: SEACON.provId,
        distId: SEACON.distId,
        storeFormat: "Hypermarket",
        th: "ชื่อเดิม"
      })
    }, "live");

    expect(inputControl("th").value).toBe("ชื่อเดิม");
    expect(inputControl("th").readOnly).toBe(false);

    await clickButton("SAVE");

    expect(submitted[0].th).toBe("ชื่อเดิม");
  });

  it("keeps the Thai name required when the chosen district has none", async () => {
    // R15 is not "never required": a district whose own Thai name is empty supplies nothing, so the
    // admin has to type one - otherwise this is the case that becomes unsatisfiable.
    await mount({ store: store({ th: "", storeFormat: "Hypermarket" }) }, "live");

    await openCustomSelect("district");
    await pickDistrict(LADPRAO_WITHOUT_THAI.districtEn);

    // Area has nothing to hand over, so the field must stay editable rather than lock at "".
    expect(inputControl("th").readOnly).toBe(false);

    await clickButton("SAVE");

    expect(submitted).toHaveLength(0);
    expect(container.querySelector("#store-form-th-error")).not.toBeNull();
    expect(missingMessages()).toBe(1);
  });
});

// The Area tree arrives from three org-wide queries, so `districtOptions` is [] for the first
// moments of every form open - and again if one of those reads fails. An empty list therefore means
// "not yet", never "this store's district left Area Management", and it must not be able to block a
// save either. Both of those were real defects: the warning fired during every load, and the
// R15/R22 rules built on an empty list could demand a district nobody could select.
describe("StoreFormModal while the district list is not available", () => {
  it("does not announce a district as deleted while the list is still loading", async () => {
    await mount({
      store: store({ countryId: "REG-HS", provId: "BKK", distId: "SEACON" }),
      districtOptions: [],
      districtOptionsLoading: true
    });

    const text = container.textContent ?? "";

    expect(text).not.toContain("crud.store.form.district_missing");
    // The picker says what is actually happening instead, and offers nothing to pick yet.
    expect(text).toContain("crud.store.form.district_loading");
    await openCustomSelect("district");
    expect(optionWithText("district", SEACON.districtEn)).toBeNull();
    // Nor did the empty list let a district name self-fill under the admin's cursor.
    expect(inputControl("en").value).toBe("OLD NAME (EN)");
  });

  it("does not block the save of a record whose district list has not loaded", async () => {
    // Live mode on an existing record: neither R22's district requirement nor R15's Thai-name rule
    // can be judged from a list that has not arrived, so neither may hold the save hostage.
    await mount({
      store: store({
        countryId: SEACON.countryId,
        provId: SEACON.provId,
        distId: SEACON.distId,
        th: "",
        storeFormat: "Hypermarket"
      }),
      districtOptions: [],
      districtOptionsLoading: true
    }, "live");

    await clickButton("SAVE");

    expect(submitted).toHaveLength(1);
    // The record's own Area ids travel rather than being dropped along with the empty list…
    expect(submitted[0].distId).toBe(SEACON.distId);
    // …and nothing was invented for the Thai name that could not be derived.
    expect(submitted[0].th).toBe("");
  });

  it("announces a failed Area fetch instead of calling the district deleted", async () => {
    await mount({
      store: store({ countryId: "REG-OLD", provId: "OLD-PROV", distId: "OLD-DIST" }),
      districtOptions: [],
      districtOptionsError: true
    });

    const text = container.textContent ?? "";

    expect(text).toContain("crud.store.form.district_load_failed");
    // The third cause of an empty list, and the only one that is about the record itself, is not
    // what happened here - so it must not be reported.
    expect(text).not.toContain("crud.store.form.district_missing");
    expect(text).not.toContain("crud.store.form.district_loading");
  });
});

// Task 4's deferred minor 14 (second half): the 24-hour flag is the only thing that disables the
// two times in live mode, and an editable time beside "open 24 hours" contradicts the record that
// gets saved (the payload builder drops both, see storePayload.test.ts).
describe("StoreFormModal opening hours", () => {
  it("disables the two time inputs while the 24-hour flag is on", async () => {
    await mount({
      store: store({ storeFormat: "Hypermarket", openTime: "09:00", closeTime: "21:00" })
    }, "live");

    expect(inputControl("openTime").disabled).toBe(false);
    expect(inputControl("closeTime").disabled).toBe(false);

    await toggleCheckbox("is24Hours");

    expect(inputControl("is24Hours").checked).toBe(true);
    expect(inputControl("openTime").disabled).toBe(true);
    expect(inputControl("closeTime").disabled).toBe(true);
  });
});

// Ruling R17: `crm/Form` wrapped its fields in a real <form>, and losing that silently removed the
// Enter key from a form the admin fills in every day.
describe("StoreFormModal's form element", () => {
  it("submits through the form, which is what the Enter key fires", async () => {
    await mount({ store: store() });

    await submitForm();

    // Once, with the values the old `Form` would have handed over.
    expect(submitted).toHaveLength(1);
    expect(submitted[0].en).toBe("OLD NAME (EN)");
    expect(submitted[0].discount).toBe(5);
  });

  it("keeps Save the submit control and never lets Cancel submit", async () => {
    let cancelled = 0;

    await mount({
      store: store(),
      onCancel: () => {
        cancelled += 1;
      }
    });

    // Save carries no `type` of its own and sits inside the form, so it is the default button.
    expect(button("SAVE").type).toBe("submit");
    // Cancel must not be: a plain <button> inside a form would save the record being cancelled.
    expect(button("CANCEL").type).toBe("button");

    await clickButton("CANCEL");

    expect(cancelled).toBe(1);
    expect(submitted).toHaveLength(0);
  });

  it("submits once per click on Save", async () => {
    // The click and the form's submit event are the same path, so Save must not save twice.
    await mount({ store: store() });

    await clickButton("SAVE");

    expect(submitted).toHaveLength(1);
  });
});

// Decision D2 replaced the old blanket lock with per-field rules, so the three exceptions are
// pinned here rather than inferred from a global flag:
//   Store Code  editable while creating, locked while editing (filled in once, then fixed);
//   Go-live     read-only in both modes;
//   everything else  editable.
describe("StoreFormModal access rules", () => {
  it("shows the Store Code read-only while CREATING: the backend generates it", async () => {
    // Confirmed by the backend on 2026-12-03: the store code is theirs to assign, so the form only
    // displays it. Read-only (not disabled) keeps a value that does arrive readable and copyable.
    await mount({ store: null }, "live");

    const storeCode = inputControl("storeCode");

    expect(storeCode.readOnly).toBe(true);
    expect(storeCode.disabled).toBe(false);
    expect(storeCode.value).toBe("");
  });

  it("shows the Store Code read-only while editing, in every mode", async () => {
    await mount({ store: store({ storeCode: "5001" }) }, "live");

    expect(inputControl("storeCode").readOnly).toBe(true);
    expect(inputControl("storeCode").value).toBe("5001");

    await act(async () => {
      root.unmount();
    });
    container.remove();

    await mount({ store: store({ storeCode: "5001" }) }, "pending-backend");

    expect(inputControl("storeCode").readOnly).toBe(true);
  });

  it("offers a real date picker for the Go-live date while CREATING", async () => {
    // The team's rule: the date is CHOSEN when the store is opened, and fixed from then on.
    await mount({ store: null }, "pending-backend");

    const goLive = inputControl("goLiveDate");

    expect(goLive.type).toBe("date");
    expect(goLive.disabled).toBe(false);
    expect(goLive.readOnly).toBe(false);

    await typeInto("en", "NEW STORE");
    await typeInto("th", "ร้านใหม่");

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(goLive, "2026-01-15");
      goLive.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await clickButton("SAVE");

    expect(submitted).toHaveLength(1);
    expect(submitted[0].goLiveDate).toBe("2026-01-15");
  });

  it("renders the Go-live date read-only once the store exists, in every mode", async () => {
    // A date input ignores `readOnly`, so a fixed date rendered as one would stay changeable while
    // looking fixed. Text is the only shape where read-only is real, and the stored value is the
    // roster's own string, so nothing is reformatted either.
    await mount({ store: store({ goLiveDate: "1994-10-28" }) }, "live");

    const goLive = inputControl("goLiveDate");

    expect(goLive.readOnly).toBe(true);
    expect(goLive.disabled).toBe(false);
    expect(goLive.type).toBe("text");
    expect(goLive.value).toBe("1994-10-28");
    expect(fieldBox("goLiveDate").textContent).toContain("crud.store.form.readonly_hint");

    await act(async () => {
      root.unmount();
    });
    container.remove();

    await mount({ store: store({ goLiveDate: "1994-10-28" }) }, "pending-backend");

    expect(inputControl("goLiveDate").readOnly).toBe(true);
    expect(inputControl("goLiveDate").type).toBe("text");
  });
});

// Decision D2 also settled WHERE these fields live, and the team has since moved them: the Loop
// Email block has a TAB of its own, after Additional Info. The CC halves are `;`-separated lists in
// the customer's own format - a textarea each, never a dropdown (there is no list of addresses to
// choose from).
describe("StoreFormModal Loop Email", () => {
  it("puts the Loop Email block on a tab of its own, after Additional Info", async () => {
    await mount({ store: store() });

    // Ruling: Loop Email is a mail-routing block rather than a store attribute, so it is not one
    // of the sections the Additional Info tab scrolls through any more.
    const additionalPanel = required(
      container.querySelector<HTMLElement>("#store-form-tab-additional-panel"),
      "Additional Info tab panel"
    );

    expect(additionalPanel.querySelectorAll("h3").length).toBe(4);
    expect(additionalPanel.textContent).not.toContain("crud.store.form.section.loopEmail");

    const loopEmailPanel = required(
      container.querySelector<HTMLElement>("#store-form-tab-loopEmail-panel"),
      "Loop Email tab panel"
    );

    expect(loopEmailPanel.querySelectorAll("section")).toHaveLength(1);
  });

  it("offers NO import button: importing Loop Email lives on the list screen only", async () => {
    await mount({ store: store() });

    // The team's decision (2026-12-03): the create/edit form does not start an import. Keeping a
    // second entry point here would mean two places to maintain for one process, and the form is
    // where a single store is typed in anyway.
    const importButtons = Array.from(container.querySelectorAll<HTMLButtonElement>("button"))
      .filter(element => (element.textContent ?? "").includes("crud.store.importLoopEmail"));

    expect(importButtons).toHaveLength(0);
    expect(container.textContent).not.toContain("crud.store.importLoopEmail");
  });

  // The first section is the form as it was before this feature existed: Thai name, English name,
  // discount, status, in that order and next to each other. Anything added later lives in its own
  // section below, so the legacy block keeps reading exactly as it always did. It also carries no
  // heading of its own - it IS the General tab, so a title there only repeated the tab's label.
  it("keeps the legacy fields together in their original order, under no section title", async () => {
    await mount({ store: store() });

    const generalPanel = required(
      container.querySelector<HTMLElement>("#store-form-tab-general-panel"),
      "General tab panel"
    );

    const legacySection = required(generalPanel.querySelector<HTMLElement>("section"), "identity section");

    expect(legacySection.querySelector("h3")).toBeNull();
    expect(generalPanel.textContent).not.toContain("crud.store.form.section.identity");

    // Every field box in that section, in render order: the four legacy fields, in the order the
    // old `crm/Form` config declared them (Thai first, then English, then the discount, then the
    // status) - and nothing the feature added.
    const keys = Array.from(legacySection.querySelectorAll('[id^="store-form-"][id$="-field"]'))
      .map(box => box.id.replace("store-form-", "").replace("-field", ""));

    expect(keys).toEqual(["th", "en", "discount", "active"]);
  });

  it("holds the TO address and the four CC lists", async () => {
    await mount({ store: store() });

    // TO is a single mailbox input.
    expect(inputControl("storeEmail").type).toBe("email");

    for (const key of ["agmEmails", "gpmEmails", "sfcEmails", "operationHoEmails"]) {
      expect(textareaControl(key).tagName).toBe("TEXTAREA");
      expect(textareaControl(key).placeholder).toBe("crud.store.form.email_list.placeholder");
    }
  });

  it("seeds the CC lists from the record as typed", async () => {
    await mount({
      store: store({
        agmEmails: "agm11@lotuss.com; agm12@lotuss.com",
        sfcEmails: "sfc.bkk2@lotuss.com"
      })
    });

    expect(textareaControl("agmEmails").value).toBe("agm11@lotuss.com; agm12@lotuss.com");
    expect(textareaControl("sfcEmails").value).toBe("sfc.bkk2@lotuss.com");
    expect(textareaControl("gpmEmails").value).toBe("");
  });

  it("normalises a typed list on submit: trimmed, de-duplicated, joined with '; '", async () => {
    await mount({ store: store({ en: "SEACON (EN)", th: "ชื่อเดิม" }) });

    await typeIntoTextarea("agmEmails", "  agm11@lotuss.com ;agm11@LOTUSS.com;  agm12@lotuss.com ; ");

    await clickButton("SAVE");

    expect(submitted).toHaveLength(1);
    // One address repeated in another case is one recipient, kept in the spelling typed first.
    expect(submitted[0].agmEmails).toBe("agm11@lotuss.com; agm12@lotuss.com");
  });

  it("refuses a CC list with an entry that is not an address", async () => {
    await mount({ store: store({ en: "SEACON (EN)", th: "ชื่อเดิม" }) });

    await typeIntoTextarea("sfcEmails", "sfc.bkk2@lotuss.com; not an address");

    await clickButton("SAVE");

    expect(submitted).toHaveLength(0);
    expect(container.querySelector("#store-form-sfcEmails-error-invalid")).not.toBeNull();
    expect(container.textContent).toContain("crud.store.form.email_invalid");
  });

  it("refuses a TO field that is not one address", async () => {
    await mount({ store: store({ en: "SEACON (EN)", th: "ชื่อเดิม" }) });

    // Two valid LIST entries, but the TO field is a single mailbox.
    await typeInto("storeEmail", "store001@lotuss.com; store002@lotuss.com");

    await clickButton("SAVE");

    expect(submitted).toHaveLength(0);
    expect(container.querySelector("#store-form-storeEmail-error-invalid")).not.toBeNull();
  });

  it("lets an empty CC list through - all five are optional", async () => {
    await mount({ store: store({ en: "SEACON (EN)", th: "ชื่อเดิม" }) });

    await typeIntoTextarea("agmEmails", "   ");

    await clickButton("SAVE");

    expect(submitted).toHaveLength(1);
    expect(submitted[0].agmEmails).toBe("");
  });
});

// The zone was removed from the store entirely, so the form must not offer it any more - and the
// district picker is now labelled as a store list (the customer's wording for the same field).
describe("StoreFormModal field set", () => {
  it("renders no Zone field at all", async () => {
    await mount({ store: store() });

    expect(container.querySelector("#store-form-zone")).toBeNull();
    expect(container.querySelector("#store-form-zone-field")).toBeNull();
    expect(container.textContent).not.toContain("crud.store.form.zone.label");
  });

  it("holds the customer's own Location Code beside the other codes", async () => {
    // CreateStore keeps a Location Code apart from the store number and the Area ids, so the form
    // has to collect it (decision 2026-12-03) - and it has to travel back out on submit.
    await mount({ store: store({ locationCode: "TH15000001" }) });

    expect(fieldBox("locationCode").textContent).toContain("crud.store.form.locationCode.label");
    expect(inputControl("locationCode").value).toBe("TH15000001");

    await typeInto("locationCode", "TH15000002");
    await clickButton("SAVE");

    expect(submitted).toHaveLength(1);
    expect(submitted[0].locationCode).toBe("TH15000002");
  });

  it("labels the three Location levels 1/2/3 and keeps every one of them searchable", async () => {
    await mount({ store: store() });

    // The team's requirement: the same three dropdowns address a hierarchy whose level names
    // differ per deployment, so the form speaks in levels.
    expect(fieldBox("areaCountry").textContent).toContain("crud.store.form.location.level1");
    expect(fieldBox("areaProvince").textContent).toContain("crud.store.form.location.level2");
    expect(fieldBox("district").textContent).toContain("crud.store.form.location.level3");

    // Every level is typed into, not scrolled: a native <select> with thousands of options is
    // unusable, and Level 1/2 used to be exactly that.
    for (const key of ["areaCountry", "areaProvince", "district"]) {
      expect(await searchBoxOf(key)).toBeTruthy();
    }
  });

  it("filters a Location level as it is typed into", async () => {
    await mount({ store: store() });

    const search = await searchBoxOf("areaCountry");
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;

    await act(async () => {
      setValue?.call(search, "NORTH");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });

    expect(optionWithText("areaCountry", "Hyper SOUTH (ไฮเปอร์มาร์เก็ต ใต้)")).toBeNull();
    expect(optionWithText("areaCountry", "Hyper NORTH (ไฮเปอร์มาร์เก็ต เหนือ)")).not.toBeNull();
  });
});

// The form is split in three tabs: the legacy screen on the first, the store-attribute sections on
// the second, and the Loop Email block on the third. The split is what the team asked for - one
// scrolling column of six sections buried the four fields the operator actually came for.
describe("StoreFormModal tabs", () => {
  const tabButton = (id: "general" | "additional" | "loopEmail"): HTMLButtonElement => required(
    container.querySelector<HTMLButtonElement>(`#store-form-tab-${id}`),
    `tab button ${id}`
  );
  const panel = (id: "general" | "additional" | "loopEmail"): HTMLElement => required(
    container.querySelector<HTMLElement>(`#store-form-tab-${id}-panel`),
    `tab panel ${id}`
  );
  // Each section element carries its own id, whatever its heading situation - so this reads the
  // section a panel really holds, not the label it happens to point at.
  const sectionIds = (element: HTMLElement): string[] => Array.from(element.querySelectorAll("section"))
    .map(section => (section.getAttribute("id") ?? "")
      .replace("store-form-section-", "")
      .replace("-box", ""));

  const switchTab = async (id: "general" | "additional" | "loopEmail"): Promise<void> => {
    await act(async () => {
      tabButton(id).click();
    });
  };

  it("opens on the legacy tab and keeps the added sections on the other two", async () => {
    await mount({ store: store() });

    expect(tabButton("general").getAttribute("aria-selected")).toBe("true");
    expect(tabButton("additional").getAttribute("aria-selected")).toBe("false");
    expect(tabButton("loopEmail").getAttribute("aria-selected")).toBe("false");

    expect(panel("general").hidden).toBe(false);
    expect(panel("additional").hidden).toBe(true);
    expect(panel("loopEmail").hidden).toBe(true);

    // The legacy tab holds exactly the form as it was; every added section is on another one, in
    // the order the team ruled: Store Codes & Format -> Location -> Contact -> Operation.
    expect(sectionIds(panel("general"))).toEqual(["identity"]);
    expect(sectionIds(panel("additional"))).toEqual(["storeCodes", "location", "contact", "operation"]);
    expect(sectionIds(panel("loopEmail"))).toEqual(["loopEmail"]);

    // A section without a heading is labelled by its tab instead, so the region still has a name.
    expect(panel("general").querySelector("section")?.getAttribute("aria-labelledby"))
      .toBe("store-form-tab-general");
  });

  it("switches tabs without losing what was typed", async () => {
    await mount({ store: store({ en: "" }) });

    await typeInto("en", "TYPED NAME");
    await switchTab("additional");

    expect(panel("additional").hidden).toBe(false);
    expect(panel("general").hidden).toBe(true);

    await switchTab("general");

    // Nothing unmounts on a tab switch, so the draft is exactly where the admin left it.
    expect(inputControl("en").value).toBe("TYPED NAME");
    expect(tabButton("general").getAttribute("aria-selected")).toBe("true");
  });

  it("draws a separator between sections, but not above the first", async () => {
    await mount({ store: store() });

    const sections = Array.from(panel("additional").querySelectorAll("section"));

    expect(sections.length).toBeGreaterThan(1);
    expect(sections[0].className).not.toContain("border-t");

    for (const section of sections.slice(1)) {
      expect(section.className).toContain("border-t");
    }
  });

  it("moves to the tab that holds the error a save could not show", async () => {
    // Live mode + create: the store format and the district become required, and both live on the
    // second tab. A save that leaves the admin on tab 1 would look like a button doing nothing.
    await mount({ store: null, districtOptions: DISTRICTS }, "live");

    expect(tabButton("general").getAttribute("aria-selected")).toBe("true");

    await typeInto("en", "NEW STORE");
    await typeInto("th", "ร้านใหม่");

    await clickButton("SAVE");

    expect(submitted).toHaveLength(0);
    expect(tabButton("additional").getAttribute("aria-selected")).toBe("true");
    expect(container.querySelector("#store-form-storeFormat-error")).not.toBeNull();
  });
});

// The lookup builder is what the form reads its option lists from. It no longer appends the
// out-of-scope SFC sentinel, because the SFC person picker is gone from the screen.
describe("Store form lookup options", () => {
  it("exposes only the store formats list", () => {
    const options = buildStoreFormLookupOptions(LOOKUPS);

    expect(Object.keys(options)).toEqual(["storeFormats"]);
    expect(options.storeFormats).toBe(STORE_FORMATS);
  });
});

// The form can CREATE the Area record its picker cannot find, without leaving the store it is
// entering. The dialog and the mutation live in `StoreAreaCreateModal` / `StoreFormContainer`
// (this modal stays query-free - decision D4); what the form itself owns is the affordance and the
// selection that has to follow a create.
describe("StoreFormModal Area create affordance", () => {
  const ACTION_LABEL = "crud.store.form.area_create.action";

  let current: StoreFormModalProps;

  const start = async (overrides: Partial<StoreFormModalProps> = {}): Promise<void> => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    current = {
      open: true,
      store: null,
      loading: false,
      title: "TITLE",
      submitLabel: "SAVE",
      cancelLabel: "CANCEL",
      districtOptions: DISTRICTS,
      areaTrees: AREA_TREES,
      lookups: LOOKUPS,
      onSubmit: values => {
        submitted.push(values);
      },
      onCancel: () => {},
      ...overrides
    };

    await act(async () => {
      root.render(<StoreFormModal {...current} />);
    });
  };

  const update = async (overrides: Partial<StoreFormModalProps>): Promise<void> => {
    current = { ...current, ...overrides };

    await act(async () => {
      root.render(<StoreFormModal {...current} />);
    });
  };

  it("offers no create action to a viewer who may not create Area records", async () => {
    await start({ canCreateDistrict: false, onCreateDistrictRequested: () => {} });

    expect(container.textContent).not.toContain(ACTION_LABEL);
  });

  it("offers the create action to a viewer who may", async () => {
    const requested = vi.fn();

    await start({ canCreateDistrict: true, onCreateDistrictRequested: requested });

    await act(async () => {
      button(ACTION_LABEL).click();
    });

    expect(requested).toHaveBeenCalledTimes(1);
  });

  it("hides it while the district list is still loading", async () => {
    // Until the list arrives "this district is not in Area Management" is not a fact, so there is
    // nothing to create yet - and the picker itself is disabled.
    await start({ canCreateDistrict: true, onCreateDistrictRequested: () => {}, districtOptionsLoading: true });

    expect(container.textContent).not.toContain(ACTION_LABEL);
  });

  it("still offers it after the Area fetch failed", async () => {
    // The one state where no district can be selected at all: refusing to create too would leave
    // the admin with no way forward inside this form.
    await start({ canCreateDistrict: true, onCreateDistrictRequested: () => {}, districtOptionsError: true });

    expect(container.textContent).toContain(ACTION_LABEL);
  });

  it("selects the district a create just added, once the option list contains it", async () => {
    const applied = vi.fn();

    // The option list is a query result: at the moment the record is created there is no option to
    // find, so the value has to wait for the refetch rather than be applied at creation time.
    await start({
      store: store({ en: "", th: "" }),
      districtOptions: [],
      districtToApply: SEACON.value,
      onDistrictApplied: applied
    });

    expect(applied).not.toHaveBeenCalled();
    expect(inputControl("en").value).toBe("");

    await update({ districtOptions: DISTRICTS });

    expect(applied).toHaveBeenCalledTimes(1);
    // Decision D1: the store's names come from the district's OWN name, not the composite label.
    expect(inputControl("en").value).toBe("HYPERMARKET_SEACON");
    expect(inputControl("th").value).toBe("ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์");
  });

  it("keeps waiting when the pending district is still absent from the list", async () => {
    const applied = vi.fn();

    await start({
      store: store({ en: "", th: "" }),
      districtOptions: [],
      districtToApply: "REG-HS|BKK|NOT-CREATED-YET",
      onDistrictApplied: applied
    });

    await update({ districtOptions: DISTRICTS });

    // A key the picker cannot label must not be written into the draft: the field would go blank
    // and the record would be saved pointing at nothing.
    expect(applied).not.toHaveBeenCalled();
    expect(inputControl("en").value).toBe("");
  });
});

describe("Store list parents (country / province)", () => {
  // The labels the two searchable pickers show for the fixtures above, in the "en" language the
  // mocked `useTranslation` reports.
  const COUNTRY_SOUTH = "Hyper SOUTH (ไฮเปอร์มาร์เก็ต ใต้)";
  const COUNTRY_NORTH = "Hyper NORTH (ไฮเปอร์มาร์เก็ต เหนือ)";
  const PROVINCE_BKK = "BANGKOK (กรุงเทพมหานคร)";

  it("choosing a store list fills both of its parents", async () => {
    await mount({ store: store() });

    await openCustomSelect("district");
    await pickDistrict(SEACON.districtEn);

    // Requirement #4: the child carries its parents, so the two ids can never disagree - and the
    // two pickers READ them back, which is what makes them a readout as well as a filter.
    expect(searchSelectText("areaCountry")).toBe(COUNTRY_SOUTH);
    expect(searchSelectText("areaProvince")).toBe(PROVINCE_BKK);
  });

  it("filters the store list by country and says so when nothing matches", async () => {
    await mount({ store: store() });

    await pickSearchOption("areaCountry", COUNTRY_NORTH);
    await openCustomSelect("district");

    expect(optionWithText("district", SEACON.districtEn)).toBeNull();
    // A filter that matched nothing is a different fact from a district that left Area, so it
    // gets its own message instead of the "no longer in Area Management" accusation.
    expect(container.textContent).toContain("crud.store.form.district_filter_empty");
    expect(container.textContent).not.toContain("crud.store.form.district_missing");
  });

  it("filters the store list by province alone, without choosing a country first", async () => {
    await mount({ store: store() });

    await pickSearchOption("areaProvince", PROVINCE_BKK);

    // A province carries its own country (a provId is only unique inside one).
    expect(searchSelectText("areaCountry")).toBe(COUNTRY_SOUTH);
    await openCustomSelect("district");
    expect(optionWithText("district", SEACON.districtEn)).not.toBeNull();
  });

  it("changing the country clears the province and store list it held", async () => {
    await mount({ store: store({ countryId: "REG-HS", provId: "BKK", distId: "SEACON" }) });

    await pickSearchOption("areaCountry", COUNTRY_NORTH);

    expect(searchSelectText("areaCountry")).toBe(COUNTRY_NORTH);
    // BKK belonged to the country that just went away, so the province falls back to "all".
    expect(searchSelectText("areaProvince")).toBe("common.all");
    expect(container.textContent).not.toContain("crud.store.form.district_missing");
  });

  it("repairs parents that disagree with Area, using the district code", async () => {
    // A province reassigned in Area Management since the store was saved: the stored key no longer
    // matches any option, but the district CODE still identifies exactly one.
    await mount({ store: store({ countryId: "REG-OLD", provId: "OLD", distId: "SEACON" }) });

    expect(searchSelectText("areaCountry")).toBe(COUNTRY_SOUTH);
    expect(searchSelectText("areaProvince")).toBe(PROVINCE_BKK);
  });

  it("does not repair an ambiguous district code", async () => {
    // Two provinces hold a district with the same code. Picking either would point the store at the
    // other province's store, so the record keeps its own ids and is announced as missing.
    const ambiguous: StoreDistrictOption = {
      value: "REG-NORTH|CNX|SEACON",
      countryId: "REG-NORTH",
      provId: "CNX",
      distId: "SEACON",
      districtEn: "HYPERMARKET_SEACON_NORTH",
      districtTh: ""
    };

    await mount({
      store: store({ countryId: "REG-OLD", provId: "OLD", distId: "SEACON" }),
      districtOptions: [...DISTRICTS, ambiguous]
    });

    // No repair: the record still points at exactly the ids it stored, and the admin is told the
    // district is not in Area instead of being silently moved to another province's store.
    expect(container.textContent).toContain("crud.store.form.district_missing");

    await submitForm();

    expect(submitted).toHaveLength(1);
    expect(submitted[0].countryId).toBe("REG-OLD");
    expect(submitted[0].provId).toBe("OLD");
    expect(submitted[0].distId).toBe("SEACON");
  });
});
