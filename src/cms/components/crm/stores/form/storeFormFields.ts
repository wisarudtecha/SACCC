// src/cms/components/crm/stores/form/storeFormFields.ts
/**
 * The Store form's own field list, its draft shape and the two conversions between that draft
 * and `StoreFormValues`.
 *
 * Deliberately NOT `FieldConfig` from `@/cms/types/product`: that type is the shared CRUD form's
 * contract (`crm/Form.tsx`), and this modal exists so the new attributes can ship without
 * widening it - product decision D4, "the new UI being absent or broken must leave the existing
 * screens working". Describing the fields here also keeps every field's control, section and
 * option source in one readable list instead of 25 hand-written JSX blocks.
 *
 * Pure and React-free on purpose: the modal reads it, and the tests can read it directly.
 */
import type { StoreLookups } from "@/cms/hooks/useStoreLookups";
import type { LookupOption } from "@/cms/mocks/storeLookups";
import type { Store, StoreAttributeFields, StoreFormat } from "@/cms/types/store";
import { STORE_WRITE_MODE, type StoreWriteMode } from "@/cms/utils/storeAttributeContract";
import { normalizeEmailList } from "@/cms/utils/storeEmailList";
import {
  parseCoordinate,
  toStoreFormValues,
  type StoreFormValues
} from "@/cms/utils/storePayload";

export type StoreFormSectionId =
  | "identity"
  | "storeCodes"
  | "loopEmail"
  | "location"
  | "operation"
  | "contact";

/** The lists a field may read from the `lookups` prop. */
export type StoreFormLookupSource = "storeFormats";

/**
 * Every value the form edits as text, exactly as the DOM hands it over - numbers included, so a
 * half-typed "13." or "-" is never parsed mid-keystroke. `area` holds the three Area levels the
 * store points at; it is one value with ONE copy, because the country and province controls are
 * both a filter for the district list and a readout of the district that is chosen.
 */
export interface StoreFormDraftText {
  area: StoreFormAreaSelection;
  en: string;
  th: string;
  storeCode: string;
  rmsCode: string;
  /** The customer's own location code (the roster's "Location Code", e.g. "TH15000001"). */
  locationCode: string;
  storeFormat: string;
  address: string;
  openTime: string;
  closeTime: string;
  goLiveDate: string;
  discount: string;
  storeManagerName: string;
  storeManagerTel: string;
  storeEmail: string;
  /**
   * Loop Email CC fields, each a `;`-separated list in the customer's own format. Kept as text
   * because that is what the textarea holds and what the record stores - see
   * `@/cms/utils/storeEmailList`.
   */
  agmEmails: string;
  gpmEmails: string;
  sfcEmails: string;
  operationHoEmails: string;
  storeTel: string;
  tel2: string;
  latitude: string;
  longitude: string;
  remark: string;
}

export type StoreFormTextFieldKey = keyof StoreFormDraftText;

/** Text keys that name a rendered control - everything except the three Area levels. */
export type StoreFormTextKey = Exclude<StoreFormTextFieldKey, "area">;

export interface StoreFormDraft {
  text: StoreFormDraftText;
  active: boolean;
  is24Hours: boolean;
}

/** The three Area ids, unpacked from the district picker or carried over from the record. */
export type StoreFormAreaIds = Pick<StoreAttributeFields, "countryId" | "provId" | "distId">;

/**
 * The three Area levels as the form holds them, all three always present as strings.
 *
 * `""` means "this level is not chosen", which for the two parents also means "do not filter by
 * it" - a blank country is how the district list offers every district in the org.
 */
export interface StoreFormAreaSelection {
  countryId: string;
  provId: string;
  distId: string;
}

export const emptyStoreAreaSelection = (): StoreFormAreaSelection => ({
  countryId: "",
  provId: "",
  distId: ""
});

/**
 * The three cascade rules, in one place, each returning the SAME object when nothing changed so a
 * caller can compare identity instead of deep-comparing (and an unchanged selection cannot cause a
 * re-render of the pickers).
 *
 * - Country: changing it drops the province and the district, both of which belonged to the
 *   country that just went away. Re-picking the same country changes nothing.
 * - Province: carries its own country, because a `provId` is only unique inside one country - the
 *   province control can be used without touching the country control first.
 * - District: carries both parents. Requirement #4 - choosing a child selects the parent with it,
 *   which is also what keeps the payload's three ids consistent.
 */
export const selectStoreCountry = (
  selection: StoreFormAreaSelection,
  countryId: string
): StoreFormAreaSelection => (
  selection.countryId === countryId
    ? selection
    : { countryId, provId: "", distId: "" }
);

export const selectStoreProvince = (
  selection: StoreFormAreaSelection,
  provId: string,
  countryId: string
): StoreFormAreaSelection => (
  selection.provId === provId && selection.countryId === countryId
    ? selection
    : { countryId, provId, distId: "" }
);

export const selectStoreDistrict = (
  selection: StoreFormAreaSelection,
  countryId: string,
  provId: string,
  distId: string
): StoreFormAreaSelection => (
  selection.countryId === countryId && selection.provId === provId && selection.distId === distId
    ? selection
    : { countryId, provId, distId }
);

export type StoreFormControlType =
  | "text"
  | "number"
  | "email"
  | "tel"
  | "date"
  | "textarea"
  | "select"
  | "search-select"
  /** A `;`-separated address list, edited as a textarea (the customer's own format). */
  | "text-emails";

interface StoreFormFieldBase {
  /** i18n key of the visible label. */
  label: string;
  section: StoreFormSectionId;
  /** `2` spans both columns of the section's grid. */
  span?: 1 | 2;
  required?: boolean;
  /** Which `StoreLookups` list feeds this field's options. */
  lookup?: StoreFormLookupSource;
  /**
   * Filled in once, then fixed: editable while CREATING, locked while editing. The Store Code is
   * the case - it is assigned when the store is opened and is the key every other system quotes.
   */
  editLocked?: true;
  /**
   * Never editable in either mode. Rendered read-only rather than disabled, so the value stays
   * readable and copyable while the record is being viewed or edited.
   *
   * The Store Code: the backend assigns it (confirmed 2026-12-03), so the form shows it and sends
   * nothing - an admin neither types it on create nor changes it later.
   */
  alwaysReadOnly?: true;
  /**
   * Fixed while EDITING, editable while CREATING - the Go-live Date's rule.
   *
   * Rendered read-only (as text) rather than disabled, so the stored value stays readable and
   * copyable while the record is being edited. The date input is the CREATE shape: a date input
   * ignores `readOnly`, so in the read-only state this field is rendered as text instead.
   */
  readonlyWhileEditing?: true;
}

/**
 * A field is a discriminated union on `type` rather than one flat shape, so `switch (field.type)`
 * narrows `field.key` to a real key of the draft. A flat `key: StoreFormTextFieldKey | "district"`
 * would push a cast into every branch of the renderer.
 */
export type StoreFormFieldDescriptor =
  | (StoreFormFieldBase & { key: StoreFormTextKey; type: StoreFormControlType })
  | (StoreFormFieldBase & { key: "district"; type: "district" })
  /** The two levels above the store list. Both are filters AND readouts of the chosen district. */
  | (StoreFormFieldBase & { key: "areaCountry"; type: "area-country" })
  | (StoreFormFieldBase & { key: "areaProvince"; type: "area-province" })
  | (StoreFormFieldBase & { key: "active"; type: "switch" })
  /** One control group that edits openTime, closeTime and is24Hours together. */
  | (StoreFormFieldBase & { key: "openingHours"; type: "opening-hours" });

/** Every key a rendered field can carry, including the two composite controls. */
export type StoreFormFieldKey = StoreFormFieldDescriptor["key"];

/**
 * Identity, Store Codes & Format, Location, Contact, Operation and Loop Email, in the order
 * rendered.
 *
 * The order is the team's ruling: inside the Additional Info tab the four attribute sections read
 * Store Codes & Format -> Location -> Contact -> Operation, and Loop Email has a tab of its own
 * because it is a mail-routing block rather than a store attribute (see `STORE_FORM_TAB_SECTIONS`).
 *
 * The FIRST section is the form as it was before this feature existed, untouched and unnamed by
 * anything new: Thai name, English name, discount, status - the legacy order (Thai first), the
 * legacy adjacency (a name sits next to the discount). Nothing added by the feature is allowed
 * into it, which is why the codes and the format have a section of their own instead of being
 * folded into Identity. It also renders WITHOUT a heading (see `STORE_FORM_UNTITLED_SECTIONS`):
 * it is the whole General tab, so a title there only repeated the tab's name.
 *
 * Only `en`, `storeFormat` and `district` are required (and the last two only on CREATE once the
 * attributes persist - see `validateStoreFormDraft`). `th` is not: it is derived from the Area
 * record, and this tenant's Area data has no Thai at all, so requiring it would block every save.
 */
export const STORE_FORM_FIELDS: StoreFormFieldDescriptor[] = [
  // The legacy form, exactly as it was: th, en, discount, active.
  { key: "th", type: "text", label: "crud.store.form.th.label", section: "identity" },
  { key: "en", type: "text", label: "crud.store.form.en.label", section: "identity", required: true },
  { key: "discount", type: "number", label: "crud.store.form.discount.label", section: "identity" },
  { key: "active", type: "switch", label: "crud.store.form.active.label", section: "identity" },

  // Added by this feature - its own section, so the block above keeps reading as it always did.
  //
  // The Store Code is DISPLAYED but never typed: the backend generates it (confirmed 2026-12-03),
  // so there is nothing for an admin to fill in - on create or on edit. Read-only rather than
  // disabled, so the value stays readable and copyable when it exists.
  {
    key: "storeCode",
    type: "text",
    label: "crud.store.form.storeCode.label",
    section: "storeCodes",
    alwaysReadOnly: true
  },
  { key: "rmsCode", type: "text", label: "crud.store.form.rmsCode.label", section: "storeCodes" },
  {
    key: "storeFormat",
    type: "select",
    label: "crud.store.form.storeFormat.label",
    section: "storeCodes",
    required: true,
    lookup: "storeFormats"
  },
  // Added for CreateStore's own payload (the backend keeps a Location Code apart from the store
  // number and the Area ids). Appended rather than inserted, so the three fields above keep the
  // order and the adjacency they have always had.
  {
    key: "locationCode",
    type: "text",
    label: "crud.store.form.locationCode.label",
    section: "storeCodes"
  },

  // Loop Email - the TO half is the store's own mailbox; the four CC halves are `;`-separated
  // lists (the customer's format), never dropdowns.
  { key: "storeEmail", type: "email", label: "crud.store.form.storeEmail.label", section: "loopEmail", span: 2 },
  {
    key: "agmEmails",
    type: "text-emails",
    label: "crud.store.form.agmEmails.label",
    section: "loopEmail",
    span: 2
  },
  {
    key: "gpmEmails",
    type: "text-emails",
    label: "crud.store.form.gpmEmails.label",
    section: "loopEmail",
    span: 2
  },
  {
    key: "sfcEmails",
    type: "text-emails",
    label: "crud.store.form.sfcEmails.label",
    section: "loopEmail",
    span: 2
  },
  {
    key: "operationHoEmails",
    type: "text-emails",
    label: "crud.store.form.operationHoEmails.label",
    section: "loopEmail",
    span: 2
  },

  // Location
  //
  // The store list is reached through its two parents, in the Area Management order: the country
  // and the province narrow the list, and picking a store fills both of them back in.
  //
  // The three labels say "Level 1 / 2 / 3" rather than naming the Area level, on the team's
  // instruction: the same three dropdowns address a hierarchy whose level names differ per
  // deployment, and the requirement is written in levels. They are their OWN keys, so Area
  // Management keeps the names it uses ("Country", "Province").
  {
    key: "areaCountry",
    type: "area-country",
    label: "crud.store.form.location.level1",
    section: "location"
  },
  {
    key: "areaProvince",
    type: "area-province",
    label: "crud.store.form.location.level2",
    section: "location"
  },
  {
    key: "district",
    type: "district",
    label: "crud.store.form.location.level3",
    section: "location",
    span: 2,
    required: true
  },
  { key: "address", type: "textarea", label: "crud.store.form.address.label", section: "location", span: 2 },

  // Operation
  {
    key: "openingHours",
    type: "opening-hours",
    label: "crud.store.form.openingHours.label",
    section: "operation",
    span: 2
  },
  {
    key: "goLiveDate",
    type: "date",
    label: "crud.store.form.goLiveDate.label",
    section: "operation",
    // Requirement: a real date picker - but only while CREATING. Once the store exists the date is
    // fixed, so the EDIT shape is read-only text (a date input ignores `readOnly`).
    readonlyWhileEditing: true
  },

  // Contact - the store manager's two fields live here now that People is gone.
  { key: "storeManagerName", type: "text", label: "crud.store.form.storeManagerName.label", section: "contact" },
  { key: "storeManagerTel", type: "tel", label: "crud.store.form.storeManagerTel.label", section: "contact" },
  { key: "storeTel", type: "tel", label: "crud.store.form.storeTel.label", section: "contact" },
  { key: "tel2", type: "tel", label: "crud.store.form.tel2.label", section: "contact" },
  { key: "latitude", type: "number", label: "crud.store.form.latitude.label", section: "contact" },
  { key: "longitude", type: "number", label: "crud.store.form.longitude.label", section: "contact" },
  { key: "remark", type: "textarea", label: "crud.store.form.remark.label", section: "contact", span: 2 }
];

/**
 * Section titles, in RENDER order.
 *
 * The order of these keys is the order the sections appear in, because `STORE_FORM_SECTIONS` is
 * derived from `Object.keys` of this record and each tab then filters that one list. Ruling:
 * Additional Info reads Store Codes & Format -> Location -> Contact -> Operation, and Loop Email
 * sits last here because it is the whole body of its own tab.
 */
export const STORE_FORM_SECTION_TITLES: Record<StoreFormSectionId, string> = {
  identity: "crud.store.form.section.identity",
  storeCodes: "crud.store.form.section.storeCodes",
  location: "crud.store.form.section.location",
  contact: "crud.store.form.section.contact",
  operation: "crud.store.form.section.operation",
  loopEmail: "crud.store.form.section.loopEmail"
};

/**
 * Sections rendered WITHOUT their own heading.
 *
 * `identity` is the entire General tab, so a title there repeated the tab's own label - the team
 * asked for it to go. The section element stays (it keeps the field grouping and the list of
 * fields' own landmarks) and is labelled by the tab button instead; see `StoreFormModal`.
 */
export const STORE_FORM_UNTITLED_SECTIONS: ReadonlySet<StoreFormSectionId> = new Set(["identity"]);

export interface StoreFormSection {
  id: StoreFormSectionId;
  title: string;
  /** `false` renders the fields with no section heading. */
  showTitle: boolean;
  fields: StoreFormFieldDescriptor[];
}

/**
 * The form's tabs, in render order.
 *
 * The split is the same decision that kept the legacy fields contiguous: everything the feature
 * ADDED lives in its own tab, so the first tab is the screen as it always was and nothing new
 * competes with it for attention. A single scrolling column of six sections was the previous
 * arrangement and the team asked for it to be separated.
 *
 * Loop Email got its OWN tab after Additional Info rather than staying among the attributes: it is
 * a mail-routing block (a TO mailbox and four CC lists), not a property of the store, and the team
 * asked for it to be reachable without scrolling past the rest.
 */
export type StoreFormTabId = "general" | "additional" | "loopEmail";

export interface StoreFormTab {
  id: StoreFormTabId;
  /** i18n key of the tab label. */
  title: string;
  sections: StoreFormSection[];
}

/** Which sections each tab holds. Declaration order is the tab order. */
const STORE_FORM_TAB_SECTIONS: Record<StoreFormTabId, StoreFormSectionId[]> = {
  general: ["identity"],
  additional: ["storeCodes", "location", "contact", "operation"],
  loopEmail: ["loopEmail"]
};

export const STORE_FORM_TAB_TITLES: Record<StoreFormTabId, string> = {
  general: "crud.store.form.tab.general",
  additional: "crud.store.form.tab.additional",
  loopEmail: "crud.store.form.tab.loopEmail"
};

/**
 * What the form may do with one field right now.
 *
 * - `editable` - a normal input.
 * - `readonly`  - the value is shown and copyable but not typed over (Go-live Date, and R13's
 *   name fields once they already say what Area says). Read-only rather than disabled on purpose:
 *   a disabled control reads as "this does not concern you", a read-only one as "this is fixed".
 * - `disabled`  - the field exists but is not part of this operation at all (Store Code while
 *   editing).
 */
export type StoreFieldAccess = "editable" | "readonly" | "disabled";

/**
 * The access rule, in one place, per field.
 *
 * It replaces the old "everything except the four legacy keys is disabled while the backend is
 * pending" rule (decision D2): the team asked for the new inputs to be usable now and for the
 * backend to catch up later, so a field is editable unless its OWN descriptor says otherwise.
 * The wire contract is unaffected - `toStoreWritePayload` still sends only what
 * `STORE_WRITE_MODE` allows.
 *
 * `isCreating` is the only input besides the descriptor, and it only matters to the two flags that
 * describe a create/edit distinction:
 * - `readonlyWhileEditing` - fixed once the record exists (Go-live Date);
 * - `editLocked` - filled in once, then fixed. NO FIELD USES IT today (the Store Code became
 *   `alwaysReadOnly` when the backend took ownership of generating it); the branch stays so the
 *   distinction is available rather than re-invented later.
 *
 * They differ in the STATE they produce, not the rule: a disabled control is one that does not take
 * part in this operation, a read-only one is one whose value is to be read and copied but not typed
 * over.
 */
export const resolveStoreFieldAccess = (
  field: StoreFormFieldDescriptor,
  options: { isCreating: boolean }
): StoreFieldAccess => {
  if (field.alwaysReadOnly) {
    return "readonly";
  }

  if (field.readonlyWhileEditing && !options.isCreating) {
    return "readonly";
  }

  if (field.editLocked && !options.isCreating) {
    return "disabled";
  }

  return "editable";
};

/** The fields above, grouped for rendering. Declaration order is the rendered order. */
export const STORE_FORM_SECTIONS: StoreFormSection[] = (
  Object.keys(STORE_FORM_SECTION_TITLES) as StoreFormSectionId[]
).map(id => ({
  id,
  title: STORE_FORM_SECTION_TITLES[id],
  showTitle: !STORE_FORM_UNTITLED_SECTIONS.has(id),
  fields: STORE_FORM_FIELDS.filter(field => field.section === id)
}));

/**
 * The sections above, grouped into the form's tabs, in rendered order.
 *
 * Derived from `STORE_FORM_SECTIONS` rather than declared again, so a section added to the field
 * list appears on its tab without a second list to keep in step.
 */
export const STORE_FORM_TABS: StoreFormTab[] = (
  Object.keys(STORE_FORM_TAB_TITLES) as StoreFormTabId[]
).map(id => ({
  id,
  title: STORE_FORM_TAB_TITLES[id],
  sections: STORE_FORM_SECTIONS.filter(section => STORE_FORM_TAB_SECTIONS[id].includes(section.id))
}));

/**
 * Which tab holds a field - used to bring the admin to the error they cannot otherwise see.
 *
 * A validation message rendered inside a hidden tab is indistinguishable from a save that does
 * nothing: the modal stays open, no field is marked, and the only visible effect is a click that
 * appears ignored.
 */
export const findStoreFormTabForField = (key: StoreFormFieldKey): StoreFormTabId | undefined =>
  STORE_FORM_TABS.find(tab => tab.sections.some(section => section.fields.some(field => field.key === key)))
    ?.id;

export type StoreFormLookupOptions = Record<StoreFormLookupSource, LookupOption[]>;

/**
 * The option lists the form renders, resolved from the `lookups` prop.
 *
 * No sentinel is appended any more: the SFC person picker that needed the "not in scope" option
 * was removed from the screen (see `STORE_FORM_FIELDS`), so the exported `PERSON_NOT_IN_SCOPE`
 * stays a data concern of `@/cms/mocks/storeLookups` and nothing here has to know about it.
 *
 * Returns a fresh object on every call, so call sites must memoise it against `lookups` - which
 * is stable (a module-level object) - rather than against anything rebuilt per render.
 */
export const buildStoreFormLookupOptions = (lookups: StoreLookups): StoreFormLookupOptions => ({
  storeFormats: lookups.storeFormats
});

/** A discount a form field may hand over: `Number`, never `NaN`, and 0 for an empty field. */
const toDiscount = (raw: string): number => {
  const parsed = Number(raw.trim());

  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * The form's starting draft: the edit case from a record, the create case from `null`.
 *
 * A record saved before this feature carries none of the attributes, and every one of them has to
 * arrive here as a string the DOM can render - hence `?? ""` and `String(...)` rather than a cast.
 * Coordinates become "" (not "0", not "null") because `parseCoordinate` reads "" as "no
 * coordinate" in both directions.
 */
export const toStoreFormDraft = (store: Store | null): StoreFormDraft => {
  const values = toStoreFormValues(store);

  return {
    text: {
      area: {
        countryId: values.countryId ?? "",
        provId: values.provId ?? "",
        distId: values.distId ?? ""
      },
      en: values.en,
      th: values.th,
      storeCode: values.storeCode ?? "",
      rmsCode: values.rmsCode ?? "",
      locationCode: values.locationCode ?? "",
      storeFormat: values.storeFormat ?? "",
      address: values.address ?? "",
      openTime: values.openTime ?? "",
      closeTime: values.closeTime ?? "",
      goLiveDate: values.goLiveDate ?? "",
      discount: String(values.discount),
      storeManagerName: values.storeManagerName ?? "",
      storeManagerTel: values.storeManagerTel ?? "",
      storeEmail: values.storeEmail ?? "",
      agmEmails: values.agmEmails ?? "",
      gpmEmails: values.gpmEmails ?? "",
      sfcEmails: values.sfcEmails ?? "",
      operationHoEmails: values.operationHoEmails ?? "",
      storeTel: values.storeTel ?? "",
      tel2: values.tel2 ?? "",
      latitude: values.latitude === null || values.latitude === undefined ? "" : String(values.latitude),
      longitude: values.longitude === null || values.longitude === undefined ? "" : String(values.longitude),
      remark: values.remark ?? ""
    },
    active: values.active,
    is24Hours: values.is24Hours === true
  };
};

/**
 * The values handed to `onSubmit`.
 *
 * The three Area ids come from the draft's own `area`, which is seeded from the record, so editing
 * a store whose district left Area Management cannot silently drop the area it still points at -
 * the ids are only replaced when the admin actually picks something else.
 *
 * The trio is sent as a whole or not at all: a district code alone is ambiguous across provinces,
 * and a province without its district is not a store location. So `distId === ""` yields no Area
 * ids at all rather than two halves of a reference.
 *
 * The ids are copied one by one, never spread: a caller may pass the whole `Store`, and spreading
 * it would carry `storeId`/`orgId`/`id` into form values.
 *
 * `latitude`/`longitude` go through `parseCoordinate` - the single converter in this feature - so
 * an empty or "TBC" field becomes `null` and never `0`/`NaN`.
 */
export const fromStoreFormDraft = (draft: StoreFormDraft): StoreFormValues => {
  const text = draft.text;
  const hasDistrict = text.area.distId !== "";
  const areaIds: StoreFormAreaIds = hasDistrict
    ? {
      countryId: text.area.countryId,
      provId: text.area.provId,
      distId: text.area.distId
    }
    : { countryId: undefined, provId: undefined, distId: undefined };

  return {
    active: draft.active,
    discount: toDiscount(text.discount),
    en: text.en.trim(),
    th: text.th.trim(),
    is24Hours: draft.is24Hours,
    latitude: parseCoordinate(text.latitude),
    longitude: parseCoordinate(text.longitude),
    ...areaIds,
    address: text.address.trim(),
    closeTime: text.closeTime.trim(),
    goLiveDate: text.goLiveDate.trim(),
    openTime: text.openTime.trim(),
    remark: text.remark.trim(),
    rmsCode: text.rmsCode.trim(),
    storeCode: text.storeCode.trim(),
    locationCode: text.locationCode.trim(),
    storeEmail: text.storeEmail.trim(),
    // The four CC fields are normalised, not trimmed: trim alone would keep a trailing ";"
    // (an empty entry) and a duplicated address, and both become a second mail target later.
    agmEmails: normalizeEmailList(text.agmEmails),
    gpmEmails: normalizeEmailList(text.gpmEmails),
    sfcEmails: normalizeEmailList(text.sfcEmails),
    operationHoEmails: normalizeEmailList(text.operationHoEmails),
    // The four formats come from `STORE_FORMATS`, and `Store.storeFormat` is already `StoreFormat`,
    // so the native select can only produce one of them (or "", which submission rules out).
    storeFormat: (text.storeFormat.trim() || undefined) as StoreFormat | undefined,
    storeManagerName: text.storeManagerName.trim(),
    storeManagerTel: text.storeManagerTel.trim(),
    storeTel: text.storeTel.trim(),
    tel2: text.tel2.trim()
  };
};

/**
 * The required keys that are still empty.
 *
 * `en` is the only always-required field. `storeFormat` and `distId` are required only when
 * `mode` is "live", because while the backend does not accept the attributes they cannot be saved
 * at all: demanding them then would make every create unsatisfiable, and the admin would fill in
 * two fields only to watch them come back empty on reopen.
 *
 * Ruling R22: even in "live" mode they are required only on CREATE (`isCreate`). No store saved
 * before this feature carries either value, so requiring them on edit would make all 2,492
 * existing stores unsavable on the day the flag flips - an admin editing a phone number would be
 * stopped by two fields that have nothing to do with that change. What the flag adds on edit is
 * that the two attributes become editable, not mandatory.
 *
 * `th` is intentionally absent in both modes - it is derived from Area and may legitimately have
 * no value in this tenant - and coordinates are optional (`parseCoordinate` turns "" into `null`).
 *
 * `mode` and `isCreate` are parameters only so the tests can prove every branch; call sites pass
 * the module constant and `store === null`. Both defaults are evaluated per call, not at import.
 */
export const validateStoreFormDraft = (
  draft: StoreFormDraft,
  mode: StoreWriteMode = STORE_WRITE_MODE,
  isCreate = true
): StoreFormFieldKey[] => {
  const missing: StoreFormFieldKey[] = [];

  if (draft.text.en.trim() === "") {
    missing.push("en");
  }

  if (mode !== "live") {
    return missing;
  }

  if (!isCreate) {
    return missing;
  }

  if (draft.text.storeFormat.trim() === "") {
    missing.push("storeFormat");
  }

  if (draft.text.area.distId === "") {
    missing.push("district");
  }

  return missing;
};
