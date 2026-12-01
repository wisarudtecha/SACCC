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
import {
  PERSON_NOT_IN_SCOPE,
  type LookupOption,
  type PersonLookupOption
} from "@/cms/mocks/storeLookups";
import type { Store, StoreAttributeFields, StoreFormat } from "@/cms/types/store";
import { STORE_WRITE_MODE, type StoreWriteMode } from "@/cms/utils/storeAttributeContract";
import type { StoreDistrictOption } from "@/cms/utils/storeDistrictOptions";
import {
  parseCoordinate,
  toStoreFormValues,
  type StoreFormValues
} from "@/cms/utils/storePayload";

export type StoreFormSectionId = "identity" | "location" | "operation" | "people" | "contact";

/** The lists a field may read from the `lookups` prop. */
export type StoreFormLookupSource =
  | "storeFormats"
  | "storeZones"
  | "agmZones"
  | "rdPersons"
  | "agmPersons"
  | "gpmPersons"
  | "sfcPersons";

/**
 * Every value the form edits as text, exactly as the DOM hands it over - numbers included, so a
 * half-typed "13." or "-" is never parsed mid-keystroke. `districtValue` is the packed
 * `${countryId}|${provId}|${distId}` key the district picker works in.
 */
export interface StoreFormDraftText {
  districtValue: string;
  en: string;
  th: string;
  storeCode: string;
  rmsCode: string;
  storeFormat: string;
  zone: string;
  address: string;
  openTime: string;
  closeTime: string;
  goLiveDate: string;
  discount: string;
  rdCode: string;
  agmZone: string;
  agmCode: string;
  gpmCode: string;
  sfcCode: string;
  storeManagerName: string;
  storeManagerTel: string;
  storeEmail: string;
  storeTel: string;
  tel2: string;
  latitude: string;
  longitude: string;
  remark: string;
}

export type StoreFormTextFieldKey = keyof StoreFormDraftText;

/** Text keys that name a rendered control - everything except the district picker's own value. */
export type StoreFormTextKey = Exclude<StoreFormTextFieldKey, "districtValue">;

export interface StoreFormDraft {
  text: StoreFormDraftText;
  active: boolean;
  is24Hours: boolean;
}

/** The three Area ids, unpacked from the district picker or carried over from the record. */
export type StoreFormAreaIds = Pick<StoreAttributeFields, "countryId" | "provId" | "distId">;

export type StoreFormControlType =
  | "text"
  | "number"
  | "email"
  | "tel"
  | "date"
  | "textarea"
  | "select"
  | "search-select";

interface StoreFormFieldBase {
  /** i18n key of the visible label. */
  label: string;
  section: StoreFormSectionId;
  /** `2` spans both columns of the section's grid. */
  span?: 1 | 2;
  required?: boolean;
  /** Which `StoreLookups` list feeds this field's options. */
  lookup?: StoreFormLookupSource;
}

/**
 * A field is a discriminated union on `type` rather than one flat shape, so `switch (field.type)`
 * narrows `field.key` to a real key of the draft. A flat `key: StoreFormTextFieldKey | "district"`
 * would push a cast into every branch of the renderer.
 */
export type StoreFormFieldDescriptor =
  | (StoreFormFieldBase & { key: StoreFormTextKey; type: StoreFormControlType })
  | (StoreFormFieldBase & { key: "district"; type: "district" })
  | (StoreFormFieldBase & { key: "active"; type: "switch" })
  /** One control group that edits openTime, closeTime and is24Hours together. */
  | (StoreFormFieldBase & { key: "openingHours"; type: "opening-hours" });

/** Every key a rendered field can carry, including the two composite controls. */
export type StoreFormFieldKey = StoreFormFieldDescriptor["key"];

/**
 * The 25 attributes plus the two names and the discount, in the order they are rendered.
 *
 * Only `en`, `storeFormat` and `district` are required. `th` is not: it is derived from the Area
 * record, and this tenant's Area data has no Thai at all, so requiring it would block every save.
 */
export const STORE_FORM_FIELDS: StoreFormFieldDescriptor[] = [
  // Identity
  { key: "en", type: "text", label: "crud.store.form.en.label", section: "identity", required: true },
  { key: "th", type: "text", label: "crud.store.form.th.label", section: "identity" },
  { key: "storeCode", type: "text", label: "crud.store.form.storeCode.label", section: "identity" },
  { key: "rmsCode", type: "text", label: "crud.store.form.rmsCode.label", section: "identity" },
  {
    key: "storeFormat",
    type: "select",
    label: "crud.store.form.storeFormat.label",
    section: "identity",
    required: true,
    lookup: "storeFormats"
  },
  { key: "active", type: "switch", label: "crud.store.form.active.label", section: "identity" },

  // Location
  {
    key: "district",
    type: "district",
    label: "crud.store.form.district.label",
    section: "location",
    span: 2,
    required: true
  },
  { key: "zone", type: "select", label: "crud.store.form.zone.label", section: "location", lookup: "storeZones" },
  { key: "address", type: "textarea", label: "crud.store.form.address.label", section: "location", span: 2 },

  // Operation
  {
    key: "openingHours",
    type: "opening-hours",
    label: "crud.store.form.openingHours.label",
    section: "operation",
    span: 2
  },
  { key: "goLiveDate", type: "date", label: "crud.store.form.goLiveDate.label", section: "operation" },
  { key: "discount", type: "number", label: "crud.store.form.discount.label", section: "operation" },

  // People
  { key: "rdCode", type: "select", label: "crud.store.form.rdCode.label", section: "people", lookup: "rdPersons" },
  {
    key: "agmZone",
    type: "search-select",
    label: "crud.store.form.agmZone.label",
    section: "people",
    lookup: "agmZones"
  },
  {
    key: "agmCode",
    type: "search-select",
    label: "crud.store.form.agmCode.label",
    section: "people",
    lookup: "agmPersons"
  },
  {
    key: "gpmCode",
    type: "search-select",
    label: "crud.store.form.gpmCode.label",
    section: "people",
    lookup: "gpmPersons"
  },
  {
    key: "sfcCode",
    type: "search-select",
    label: "crud.store.form.sfcCode.label",
    section: "people",
    lookup: "sfcPersons"
  },
  { key: "storeManagerName", type: "text", label: "crud.store.form.storeManagerName.label", section: "people" },
  { key: "storeManagerTel", type: "tel", label: "crud.store.form.storeManagerTel.label", section: "people" },

  // Contact
  { key: "storeEmail", type: "email", label: "crud.store.form.storeEmail.label", section: "contact" },
  { key: "storeTel", type: "tel", label: "crud.store.form.storeTel.label", section: "contact" },
  { key: "tel2", type: "tel", label: "crud.store.form.tel2.label", section: "contact" },
  { key: "latitude", type: "number", label: "crud.store.form.latitude.label", section: "contact" },
  { key: "longitude", type: "number", label: "crud.store.form.longitude.label", section: "contact" },
  { key: "remark", type: "textarea", label: "crud.store.form.remark.label", section: "contact", span: 2 }
];

export const STORE_FORM_SECTION_TITLES: Record<StoreFormSectionId, string> = {
  identity: "crud.store.form.section.identity",
  location: "crud.store.form.section.location",
  operation: "crud.store.form.section.operation",
  people: "crud.store.form.section.people",
  contact: "crud.store.form.section.contact"
};

export interface StoreFormSection {
  id: StoreFormSectionId;
  title: string;
  fields: StoreFormFieldDescriptor[];
}

/** The fields above, grouped for rendering. Declaration order is the rendered order. */
export const STORE_FORM_SECTIONS: StoreFormSection[] = (
  Object.keys(STORE_FORM_SECTION_TITLES) as StoreFormSectionId[]
).map(id => ({
  id,
  title: STORE_FORM_SECTION_TITLES[id],
  fields: STORE_FORM_FIELDS.filter(field => field.section === id)
}));

export type StoreFormLookupOptions = Record<StoreFormLookupSource, LookupOption[]>;

/**
 * The option lists the form renders, resolved from the `lookups` prop.
 *
 * `SFC_PERSONS` deliberately excludes the out-of-scope state - it is a status, not a person - so
 * the form appends that option itself. Its label arrives already translated: taking the label
 * (a string) rather than `t` keeps this function memo-friendly, because `t` is a new function on
 * every render and a fresh `options` array is exactly what makes `CustomizableSelect` loop.
 */
export const buildStoreFormLookupOptions = (
  lookups: StoreLookups,
  sfcNotInScopeLabel: string
): StoreFormLookupOptions => {
  const notInScope: PersonLookupOption = {
    value: PERSON_NOT_IN_SCOPE,
    label: sfcNotInScopeLabel,
    name: ""
  };

  return {
    storeFormats: lookups.storeFormats,
    storeZones: lookups.storeZones,
    agmZones: lookups.agmZones,
    rdPersons: lookups.rdPersons,
    agmPersons: lookups.agmPersons,
    gpmPersons: lookups.gpmPersons,
    sfcPersons: [...lookups.sfcPersons, notInScope]
  };
};

/** The packed district key of a record, or "" when it carries no complete Area pointer. */
const packDistrictValue = (values: StoreAttributeFields): string => {
  const { countryId, distId, provId } = values;

  return countryId && provId && distId ? `${countryId}|${provId}|${distId}` : "";
};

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
      districtValue: packDistrictValue(values),
      en: values.en,
      th: values.th,
      storeCode: values.storeCode ?? "",
      rmsCode: values.rmsCode ?? "",
      storeFormat: values.storeFormat ?? "",
      zone: values.zone ?? "",
      address: values.address ?? "",
      openTime: values.openTime ?? "",
      closeTime: values.closeTime ?? "",
      goLiveDate: values.goLiveDate ?? "",
      discount: String(values.discount),
      rdCode: values.rdCode ?? "",
      agmZone: values.agmZone ?? "",
      agmCode: values.agmCode ?? "",
      gpmCode: values.gpmCode ?? "",
      sfcCode: values.sfcCode ?? "",
      storeManagerName: values.storeManagerName ?? "",
      storeManagerTel: values.storeManagerTel ?? "",
      storeEmail: values.storeEmail ?? "",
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
 * `district` is the option the stored key points at. When it is `undefined` the record's own ids
 * are kept, so editing a store whose district left Area Management cannot silently drop the area
 * it still points at. The three ids are copied one by one, never spread: a caller may pass the
 * whole `Store`, and spreading it would carry `storeId`/`orgId`/`id` into form values.
 *
 * `latitude`/`longitude` go through `parseCoordinate` - the single converter in this feature - so
 * an empty or "TBC" field becomes `null` and never `0`/`NaN`.
 */
export const fromStoreFormDraft = (
  draft: StoreFormDraft,
  district?: StoreDistrictOption,
  storedAreaIds?: StoreFormAreaIds
): StoreFormValues => {
  const text = draft.text;
  const areaIds: StoreFormAreaIds = district
    ? { countryId: district.countryId, provId: district.provId, distId: district.distId }
    : {
      countryId: storedAreaIds?.countryId,
      provId: storedAreaIds?.provId,
      distId: storedAreaIds?.distId
    };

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
    agmCode: text.agmCode.trim(),
    agmZone: text.agmZone.trim(),
    closeTime: text.closeTime.trim(),
    goLiveDate: text.goLiveDate.trim(),
    gpmCode: text.gpmCode.trim(),
    openTime: text.openTime.trim(),
    rdCode: text.rdCode.trim(),
    remark: text.remark.trim(),
    rmsCode: text.rmsCode.trim(),
    sfcCode: text.sfcCode.trim(),
    storeCode: text.storeCode.trim(),
    storeEmail: text.storeEmail.trim(),
    // The four formats come from `STORE_FORMATS`, and `Store.storeFormat` is already `StoreFormat`,
    // so the native select can only produce one of them (or "", which submission rules out).
    storeFormat: (text.storeFormat.trim() || undefined) as StoreFormat | undefined,
    storeManagerName: text.storeManagerName.trim(),
    storeManagerTel: text.storeManagerTel.trim(),
    storeTel: text.storeTel.trim(),
    tel2: text.tel2.trim(),
    zone: text.zone.trim()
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

  if (draft.text.districtValue === "") {
    missing.push("district");
  }

  return missing;
};
