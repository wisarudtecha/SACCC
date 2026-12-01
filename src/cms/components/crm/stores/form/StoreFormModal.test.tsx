// The Store form modal is DELIBERATELY independent of the rest of the app (decision D4):
// the new UI being absent or broken must leave the existing screens working. Everything it
// needs arrives through props, so it renders with no Redux store, no RTK Query cache and no
// Provider of any kind - which is what lets it be swapped into StoreView, or pulled out
// again, without touching anything else.
//
// The file covers BOTH branches of `STORE_WRITE_MODE`, because the two behave differently in ways
// that are invisible when wrong (ruling R12):
//
//   pending-backend  every attribute input is disabled and the notice is shown, but the four keys
//                    the backend accepts today stay savable - with `en` as the only field required
//                    unconditionally, so today's create flow keeps working;
//   live             nothing is disabled, and `storeFormat` + `distId` become required on top of
//                    `en`, because from then on they actually persist - but ONLY on create
//                    (ruling R22): no record saved before this feature carries either value, so
//                    requiring them on edit would make all 2,492 existing stores unsavable on the
//                    day the flag flips.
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
  PERSON_NOT_IN_SCOPE,
  RD_PERSONS,
  SFC_PERSONS,
  STORE_FORMATS,
  STORE_ZONES
} from "@/cms/mocks/storeLookups";
import type { StoreLookups } from "@/cms/hooks/useStoreLookups";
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
  storeZones: STORE_ZONES,
  agmZones: AGM_ZONES,
  rdPersons: RD_PERSONS,
  agmPersons: AGM_PERSONS,
  gpmPersons: GPM_PERSONS,
  sfcPersons: SFC_PERSONS,
  isLoading: false
};

// Area stores the store's own name at the district level, so this is the value en/th must
// end up equal to - the composite labelEn/labelTh is only what the dropdown displays.
const SEACON: StoreDistrictOption = {
  value: "REG-HS|BKK|SEACON",
  labelEn: "HYPERMARKET_SEACON-BANGKOK-Hyper SOUTH",
  labelTh: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์-กรุงเทพ-ใต้",
  countryId: "REG-HS",
  provId: "BKK",
  distId: "SEACON",
  districtEn: "HYPERMARKET_SEACON",
  districtTh: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์"
};

// The real state of this tenant's data: the Thai name was destroyed at the source.
const LADPRAO_WITHOUT_THAI: StoreDistrictOption = {
  value: "REG-HS|BKK|LADPRAO",
  labelEn: "HYPERMARKET_LADPRAO-BANGKOK-Hyper SOUTH",
  labelTh: "-กรุงเทพ-ใต้",
  countryId: "REG-HS",
  provId: "BKK",
  distId: "LADPRAO",
  districtEn: "HYPERMARKET_LADPRAO",
  districtTh: ""
};

const DISTRICTS: StoreDistrictOption[] = [SEACON, LADPRAO_WITHOUT_THAI];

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

  it("disables every attribute and still saves the four legacy keys", async () => {
    expect(STORE_WRITE_MODE).toBe("pending-backend");

    await mount({ store: store() });

    expect(container.textContent).toContain("crud.store.form.pending_backend_notice");

    // Every attribute, the two formerly required ones included: an edit that cannot be saved must
    // not be invited, or the admin fills it in and watches it come back empty on reopen.
    expect(inputControl("storeCode").disabled).toBe(true);
    expect(textareaControl("address").disabled).toBe(true);
    expect(selectControl("storeFormat").disabled).toBe(true);
    expect(inputControl("is24Hours").disabled).toBe(true);
    await openCustomSelect("district");
    expect(optionWithText("district", SEACON.labelEn)).toBeNull();

    // The four keys the backend accepts today stay usable.
    expect(inputControl("en").disabled).toBe(false);
    expect(inputControl("th").disabled).toBe(false);
    expect(inputControl("discount").disabled).toBe(false);

    // Minor M9: the two attributes carry no asterisk either, because in this mode they are neither
    // required nor editable - the marker would advertise a requirement the save does not apply.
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
  it("enables every attribute and shows no notice", async () => {
    await mount({ store: store() }, "live");

    // The guard goes after the mount: `mount` is what puts the mocked mode into "live".
    expect(STORE_WRITE_MODE).toBe("live");
    expect(container.textContent).not.toContain("crud.store.form.pending_backend_notice");
    expect(inputControl("storeCode").disabled).toBe(false);
    expect(textareaControl("address").disabled).toBe(false);
    expect(selectControl("storeFormat").disabled).toBe(false);

    // The district picker works, which is what makes en/th derivable at all.
    await openCustomSelect("district");
    expect(optionWithText("district", SEACON.labelEn)).not.toBeNull();
  });

  it("fills en/th from the chosen district and locks them", async () => {
    await mount({ store: store() }, "live");

    await openCustomSelect("district");
    await pickDistrict(SEACON.labelEn);

    // The district's own name, not the composite "…-BANGKOK-Hyper SOUTH" label.
    expect(inputControl("en").value).toBe(SEACON.districtEn);
    expect(inputControl("th").value).toBe(SEACON.districtTh);
    expect(inputControl("en").readOnly).toBe(true);
    expect(inputControl("th").readOnly).toBe(true);
  });

  it("hands th back to the admin when Area has no Thai name for the district", async () => {
    await mount({ store: store({ th: "" }) }, "live");

    await openCustomSelect("district");
    await pickDistrict(LADPRAO_WITHOUT_THAI.labelEn);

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
    await pickDistrict(SEACON.labelEn);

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
    await pickDistrict(LADPRAO_WITHOUT_THAI.labelEn);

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
    expect(optionWithText("district", SEACON.labelEn)).toBeNull();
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

// The out-of-scope SFC sentinel is deliberately absent from SFC_PERSONS (it is a status, not a
// person), so the form has to offer it itself. Asserted on the option list rather than through the
// dropdown because in pending mode the SFC field is disabled, and at 206 entries the sentinel would
// sit past the first page of the dropdown anyway.
describe("Store form lookup options", () => {
  it("appends the out-of-scope SFC state as an option of its own", () => {
    expect(SFC_PERSONS.some(person => person.value === PERSON_NOT_IN_SCOPE)).toBe(false);

    const options = buildStoreFormLookupOptions(LOOKUPS, "SFC not in scope");

    expect(options.sfcPersons).toHaveLength(SFC_PERSONS.length + 1);
    expect(options.sfcPersons[options.sfcPersons.length - 1]).toMatchObject({
      value: PERSON_NOT_IN_SCOPE,
      label: "SFC not in scope"
    });
    // Every real assignment is still selectable and no other list gained an entry.
    expect(options.sfcPersons.slice(0, -1)).toEqual(SFC_PERSONS);
    expect(options.gpmPersons).toHaveLength(GPM_PERSONS.length);
  });
});
