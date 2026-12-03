// src/cms/components/crm/stores/form/StoreFormModal.tsx
"use client";

/**
 * The CRM Store form, as a self-contained component.
 *
 * It is deliberately NOT `crm/Form.tsx`: product decision D4 requires that the new UI being
 * absent or broken leaves the existing screens working, so this modal reuses nothing but leaf
 * inputs. Everything it needs arrives through props - no RTK Query, no Redux, no context except
 * `useTranslation` - which is why it renders with no Provider at all and why it can be swapped
 * into (or out of) `StoreView` on its own.
 *
 * Building the request body is NOT its job: `onSubmit` receives `StoreFormValues` and the caller
 * runs them through `toStoreWritePayload` (see `@/cms/utils/storePayload`), which is what keeps
 * `STORE_WRITE_MODE` in one place.
 */
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import CustomizableSelect from "@/core/components/form/CustomizableSelect";
import Input from "@/core/components/form/input/InputField";
import Label from "@/core/components/form/Label";
import Select from "@/core/components/form/Select";
import Switch from "@/core/components/form/switch/Switch";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { StoreLookups } from "@/cms/hooks/useStoreLookups";
import type { AreaCountryTree } from "@/cms/types/area";
import type { Store } from "@/cms/types/store";
import { STORE_WRITE_MODE } from "@/cms/utils/storeAttributeContract";
import { buildStoreCountryOptions, buildStoreProvinceOptions } from "@/cms/utils/storeAreaOptions";
import {
  districtParents,
  filterStoreDistrictOptions,
  findStoreDistrictOption,
  findUniqueDistrictOption,
  storeDistrictValue,
  type StoreDistrictOption
} from "@/cms/utils/storeDistrictOptions";
import { hasInvalidEmail, isValidEmail } from "@/cms/utils/storeEmailList";
import type { StoreFormValues } from "@/cms/utils/storePayload";
import StoreDistrictSelect from "./StoreDistrictSelect";
import StoreOpeningHoursField, { type StoreOpeningHoursPatch } from "./StoreOpeningHoursField";
import StoreSearchSelect from "./StoreSearchSelect";
import {
  buildStoreFormLookupOptions,
  findStoreFormTabForField,
  fromStoreFormDraft,
  resolveStoreFieldAccess,
  selectStoreCountry,
  selectStoreDistrict,
  selectStoreProvince,
  STORE_FORM_FIELDS,
  STORE_FORM_TABS,
  toStoreFormDraft,
  validateStoreFormDraft,
  type StoreFieldAccess,
  type StoreFormDraft,
  type StoreFormFieldDescriptor,
  type StoreFormFieldKey,
  type StoreFormTabId,
  type StoreFormTextKey
} from "./storeFormFields";

export interface StoreFormModalProps {
  /** `false` renders nothing; the draft is kept so a reopen of the same record is free. */
  open: boolean;
  /** `null` = create. */
  store: Store | null;
  loading?: boolean;
  title: string;
  submitLabel: string;
  cancelLabel: string;
  /** Area districts, `buildStoreDistrictOptions` output. Thousands of entries is normal. */
  districtOptions: StoreDistrictOption[];
  /**
   * The Area hierarchy itself, from `useOrgAreaTrees`. The two parent pickers are built from it -
   * they are the same three lists the district options came from, so a second fetch would only
   * duplicate them.
   */
  areaTrees: AreaCountryTree[];
  /**
   * The Area tree is still being fetched. An empty `districtOptions` then means "not yet", not
   * "this store's district is gone"; the picker shows it and the rules that read an option wait.
   */
  districtOptionsLoading?: boolean;
  /** The Area fetch failed. Same consequence as loading, and the picker says so instead. */
  districtOptionsError?: boolean;
  lookups: StoreLookups;
  /**
   * The viewer may create the Area record the picker cannot find (`area.create` / `area.update`).
   * Passed straight through to the district picker, which owns the affordance.
   */
  canCreateDistrict?: boolean;
  /** Opens the inline Area create dialog. Absent means the affordance is not offered at all. */
  onCreateDistrictRequested?: () => void;
  /**
   * A district the create dialog just added, as its packed `${countryId}|${provId}|${distId}` key.
   * Applied as soon as the option list contains it - see the effect in the body.
   */
  districtToApply?: string | null;
  /** Called once `districtToApply` has been selected, so the caller can stop offering it. */
  onDistrictApplied?: () => void;
  /** Form values; turning them into a request body belongs to the caller. */
  onSubmit: (values: StoreFormValues) => void | Promise<void>;
  onCancel: () => void;
}

const FIELD_ID_PREFIX = "store-form-";
const TITLE_ID = "store-form-title";

/**
 * The value the two parent selects use for "no filter".
 *
 * `Select` renders its own disabled `<option value="">` as the placeholder, so `""` cannot also
 * mean "the admin picked All" - the two would be the same entry. One sentinel, mapped back to `""`
 * on the way into the draft, keeps the "not filtered" state reachable after a parent was chosen.
 */
const ALL_PARENTS = "__all__";

const fieldId = (key: string): string => `${FIELD_ID_PREFIX}${key}`;
const fieldBoxId = (key: string): string => `${FIELD_ID_PREFIX}${key}-field`;
/** One id per field's error message, so a message can be tied to the field that owns it. */
const fieldErrorId = (key: string): string => `${FIELD_ID_PREFIX}${key}-error`;
const sectionTitleId = (sectionId: string): string => `${FIELD_ID_PREFIX}section-${sectionId}`;
/**
 * The section ELEMENT's own id, distinct from its heading's.
 *
 * A section without a heading (`STORE_FORM_UNTITLED_SECTIONS`) has no `section-<id>` element to
 * point at, and tests/anchors still need one stable handle per section - so the box carries its
 * own id whatever the heading situation is.
 */
const sectionBoxId = (sectionId: string): string => `${FIELD_ID_PREFIX}section-${sectionId}-box`;

/** The district code inside a packed `${countryId}|${provId}|${distId}` key. */
const districtCodeOf = (value: string): string => value.split("|")[2] ?? "";
/** One id pair per tab, so a tab and its panel can point at each other. */
const tabId = (id: StoreFormTabId): string => `${FIELD_ID_PREFIX}tab-${id}`;
const tabPanelId = (id: StoreFormTabId): string => `${FIELD_ID_PREFIX}tab-${id}-panel`;

/**
 * The four keys `StoreInput` accepts today (`{active, discount, en, th}`) are still the only ones
 * that can actually be saved, but they no longer decide what can be TYPED - that is each field's
 * own descriptor now (decision D2, see `resolveStoreFieldAccess`).
 */

/**
 * Control types whose control renders the field's id, so `<Label htmlFor>` can bind to it.
 * `text-emails` is rendered as a raw `<textarea>`, which does carry the id.
 */
const CONTROLS_WITH_ID = new Set<string>(["text", "number", "email", "tel", "date", "textarea", "text-emails"]);

/**
 * One descriptor per key, built once.
 *
 * The renderer walks the descriptors, but two helpers ask about a single key (`isDisabled`,
 * `isReadOnly`) and one of them runs inside the text-control path where the descriptor was already
 * narrowed away. A module-level map keeps that lookup off the per-render path and, more
 * importantly, keeps the access rule reading from the SAME descriptors that decide the fields -
 * a second hand-written list of "which fields are locked" is how the asterisk and the validation
 * drifted apart before.
 */
const FIELD_BY_KEY = new Map<StoreFormFieldKey, StoreFormFieldDescriptor>(
  STORE_FORM_FIELDS.map(field => [field.key, field])
);

/** Coordinates carry up to 7 decimals in the source roster; the default step of 1 rejects them. */
const COORDINATE_STEP = 0.0000001;

const withoutMissing = (
  missing: StoreFormFieldKey[],
  ...keys: StoreFormFieldKey[]
): StoreFormFieldKey[] => (missing.length === 0 ? missing : missing.filter(key => !keys.includes(key)));

/** The Loop Email fields that hold a `;`-separated list, so each entry has to be an address. */
const EMAIL_LIST_FIELD_KEYS: StoreFormTextKey[] = [
  "agmEmails",
  "gpmEmails",
  "sfcEmails",
  "operationHoEmails"
];

/**
 * The fields whose text is present but is not sendable: one bad entry is enough, and an empty
 * field is not an error (all five are optional).
 *
 * The TO field is checked as a single address rather than as a list: "a@x.co.th; b@y.co.th" is two
 * valid LIST entries but only one mailbox may be the destination, so the list parser alone would
 * wave it through.
 */
const readInvalidEmailFields = (draft: StoreFormDraft): StoreFormFieldKey[] => {
  const invalid: StoreFormFieldKey[] = EMAIL_LIST_FIELD_KEYS.filter(key => hasInvalidEmail(draft.text[key]));

  const to = draft.text.storeEmail.trim();
  if (to !== "" && !isValidEmail(to)) {
    invalid.push("storeEmail");
  }

  return invalid;
};

export const StoreFormModal = ({
  open,
  store,
  loading = false,
  title,
  submitLabel,
  cancelLabel,
  districtOptions,
  areaTrees,
  districtOptionsLoading = false,
  districtOptionsError = false,
  lookups,
  canCreateDistrict = false,
  onCreateDistrictRequested,
  districtToApply = null,
  onDistrictApplied,
  onSubmit,
  onCancel
}: StoreFormModalProps) => {
  const { language, t } = useTranslation();

  // The option object is rebuilt only when `lookups` changes (a module-level, stable object), so
  // `CustomizableSelect` - which writes state from an effect keyed on its `options` prop - is never
  // handed a fresh array by an unrelated re-render.
  const lookupOptions = useMemo(() => buildStoreFormLookupOptions(lookups), [lookups]);

  /** What the draft was built from. A change here means "re-seed the form". */
  const seed = useMemo(() => ({ open, values: toStoreFormDraft(store) }), [open, store]);

  const [form, setForm] = useState(() => ({
    seed,
    draft: seed.values,
    missing: [] as StoreFormFieldKey[],
    /** Fields whose text is present but not a valid address - a different message from `missing`. */
    invalid: [] as StoreFormFieldKey[],
    /** The visible tab. Reset with the draft, so opening another record starts at the top. */
    tab: "general" as StoreFormTabId,
    thEdited: false
  }));

  if (form.seed !== seed) {
    // Adjusted during render rather than in an effect: an effect would paint the previously edited
    // record for one frame every time the modal opens for a different store.
    setForm({ seed, draft: seed.values, missing: [], invalid: [], tab: "general", thEdited: false });
  }

  const setTab = (tab: StoreFormTabId) => {
    setForm(previous => (previous.tab === tab ? previous : { ...previous, tab }));
  };

  const { draft } = form;

  /**
   * Ruling R22: the two attribute keys are required only while CREATING. `store === null` is the
   * create case, and it is the same condition `validateStoreFormDraft` receives on submit - so the
   * asterisk and the validation can never disagree.
   */
  const isCreating = store === null;

  /**
   * Whether the district option list is authoritative yet.
   *
   * An empty list has three causes and only one of them is about this record: the Area tree is
   * still loading, the fetch failed, or the org really has no districts. Rule D1's derivations and
   * the "no longer in Area Management" warning all treat "no option found" as "Area does not know
   * this district", which is a false accusation in the first two cases - and, because the options
   * arrive asynchronously, it also let `en`/`th` self-fill under the admin's cursor moments later.
   * So every rule that reads an option waits for the list; the picker renders the loading or failed
   * state itself, so nothing is hidden from the admin in the meantime.
   */
  const districtOptionsReady = !districtOptionsLoading && !districtOptionsError;

  /**
   * The packed key the district control works in, or "" when no district is chosen.
   *
   * Built from the draft's `area` rather than stored as its own field: the three levels have one
   * copy, so a country changed in one place cannot leave a district key pointing at the old one.
   * `storeDistrictValue("", "", "")` would be `"||"` - a non-empty key that reads as "a district
   * is selected" - hence the explicit empty case.
   */
  const districtValue = draft.text.area.distId === ""
    ? ""
    : storeDistrictValue(draft.text.area.countryId, draft.text.area.provId, draft.text.area.distId);

  const districtOption = districtOptionsReady
    ? findStoreDistrictOption(districtOptions, districtValue)
    : undefined;

  const area = draft.text.area;

  // The two parent lists, from the same hierarchy the district list came from. Memoised against
  // `areaTrees` (a stable object owned by `useOrgAreaTrees`) and `language`, so the `Select`s are
  // never handed a fresh array by an unrelated re-render.
  const countryOptions = useMemo(() => buildStoreCountryOptions(areaTrees, language), [areaTrees, language]);
  const provinceOptions = useMemo(() => buildStoreProvinceOptions(areaTrees, language), [areaTrees, language]);

  // A province is only unique inside its country, so a chosen country narrows the province list -
  // the same scoping the Area create dialog applies to the same two lists.
  const provinceChoices = useMemo(
    () => (area.countryId === ""
      ? provinceOptions
      : provinceOptions.filter(option => option.countryId === area.countryId)),
    [provinceOptions, area.countryId]
  );

  /**
   * The "no filter" row's text, memoised against the LANGUAGE rather than against `t`.
   *
   * `t` comes from `useTranslation` and is a new function identity on every render, so listing it
   * as a dependency of the two lists below would rebuild them on every render - and
   * `CustomizableSelect` writes state from an effect keyed on its `options` prop, which turns that
   * into a render loop. The catalog per language is what actually changes a label, so that is the
   * dependency; `t` is read here, never depended on.
   */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const allParentsLabel = useMemo(() => t("common.all"), [language]);

  /**
   * The two parent pickers' options, in the shape `StoreSearchSelect` renders.
   *
   * Searchable, because the requirement is that every Location level can be typed into; the native
   * `Select` that used to be here could only be scrolled. `ALL_PARENTS` is a REAL option rather
   * than a placeholder hack, because `CustomizableSelect` has no disabled placeholder row and the
   * "not filtered" state has to stay reachable after a parent was chosen.
   *
   * Both arrays are memoised on purpose - see `allParentsLabel`.
   */
  const countryChoices = useMemo(
    () => [
      { value: ALL_PARENTS, label: allParentsLabel },
      ...countryOptions.map(option => ({ value: option.value, label: option.label }))
    ],
    [countryOptions, allParentsLabel]
  );

  const provinceSelectOptions = useMemo(
    () => [
      { value: ALL_PARENTS, label: allParentsLabel },
      ...provinceChoices.map(option => ({
        value: `${option.countryId}|${option.value}`,
        label: option.label
      }))
    ],
    [provinceChoices, allParentsLabel]
  );

  /**
   * The districts the store list offers right now: every district when no parent is chosen, or the
   * ones inside the chosen country/province. Memoised because `CustomizableSelect` writes state
   * from an effect keyed on its `options` prop - a fresh array every render is a render loop.
   */
  const selectableDistricts = useMemo(
    () => filterStoreDistrictOptions(districtOptions, { countryId: area.countryId, provId: area.provId }),
    [districtOptions, area.countryId, area.provId]
  );

  /**
   * What the parent pickers should say, once the district list has arrived.
   *
   * Two cases, in that order: the stored key points at an option (the normal case), or the stored
   * key does not - a province reassigned in Area Management since the store was saved - and the
   * district CODE still identifies exactly one option. An ambiguous code is left alone, so the
   * admin sees "no longer in Area" instead of a wrong store in another province.
   */
  const parentSource = districtOption ?? (
    districtOptionsReady ? findUniqueDistrictOption(districtOptions, area.distId) : undefined
  );

  /**
   * A stored record can name three ids whose district option disagrees about the parents. The
   * option is the truth - it is what the picker can label and what the filter runs on - so the
   * parents follow it once the list has arrived. `selectStoreDistrict` returns the SAME object when
   * nothing changes, which is what keeps this from re-rendering in a loop.
   */
  useEffect(() => {
    if (parentSource === undefined) {
      return;
    }

    setForm(previous => {
      const nextArea = selectStoreDistrict(
        previous.draft.text.area,
        parentSource.countryId,
        parentSource.provId,
        parentSource.distId
      );

      return nextArea === previous.draft.text.area
        ? previous
        : { ...previous, draft: { ...previous.draft, text: { ...previous.draft.text, area: nextArea } } };
    });
  }, [parentSource]);

  // Decision D1: `en`/`th` become the district's OWN name. The composite `labelEn`/`labelTh` is
  // only what the dropdown displays. An empty Area name is not authority over anything, so it
  // never overwrites - and it is never replaced with the other language or with "?".
  const derivedEnglishName = districtOption?.districtEn.trim() ?? "";
  const derivedThaiName = districtOption?.districtTh.trim() ?? "";

  /**
   * Ruling R15: the Thai name is required exactly when nothing supplies it - no district chosen, or
   * a district whose own Thai name is empty. When the district supplies one, the value is derived
   * and demanding it as well would make a district with no Thai name at the source block every save
   * with no way out. `en` (and, in live mode, `storeFormat`/`distId`) come from
   * `validateStoreFormDraft`; this rule lives here because it is a fact about the option list, which
   * that validator never sees.
   *
   * A list that has not arrived yet supplies nothing *yet*, so it must not turn into this
   * requirement: an empty list from a fetch in flight would otherwise demand a Thai name the
   * district already has. See `districtOptionsReady`.
   */
  const districtSuppliesThaiName = derivedThaiName !== "";
  const requiresThaiName = districtOptionsReady && !districtSuppliesThaiName;

  /**
   * Ruling R19: the Thai name the field shows, which is not always the one the draft holds.
   *
   * A blank stored name is seeded from the district that already knows one. R13 protects a
   * *non-empty* name from being overwritten just by opening the record - an empty one has nothing to
   * lose, and leaving it blank would save exactly the blank Thai store name this whole rule exists
   * to prevent. It is seeded, never locked: typing a name (or clearing it) ends the suggestion, so
   * `thEdited` keeps the field from fighting the admin mid-edit.
   */
  const thaiNameShown = draft.text.th.trim() === "" && !form.thEdited
    ? derivedThaiName
    : draft.text.th;

  const setText = (key: StoreFormTextKey, value: string) => {
    setForm(previous => ({
      ...previous,
      draft: { ...previous.draft, text: { ...previous.draft.text, [key]: value } },
      missing: withoutMissing(previous.missing, key),
      // Typing is the answer to a format complaint as much as to a "required" one: a red message
      // under a field the admin is actively fixing must not survive their keystroke.
      invalid: withoutMissing(previous.invalid, key),
      // R19: once the admin touches the Thai name - including clearing the seeded one - the
      // district's suggestion is theirs to override and must not be pushed back under the cursor.
      thEdited: key === "th" ? true : previous.thEdited
    }));
  };

  const setActive = (active: boolean) => {
    setForm(previous => ({ ...previous, draft: { ...previous.draft, active } }));
  };

  const applyOpeningHours = (patch: StoreOpeningHoursPatch) => {
    setForm(previous => {
      const text = { ...previous.draft.text };

      if (patch.openTime !== undefined) {
        text.openTime = patch.openTime;
      }

      if (patch.closeTime !== undefined) {
        text.closeTime = patch.closeTime;
      }

      return {
        ...previous,
        draft: { ...previous.draft, text, is24Hours: patch.is24Hours ?? previous.draft.is24Hours }
      };
    });
  };

  /**
   * The two parent controls, which are filters and readouts at once.
   *
   * Changing a parent drops every level below it - a province belongs to exactly one country and a
   * district to one province, so the three ids can never describe a store that does not exist -
   * while re-picking the same value is a no-op (`selectStore*` returns the same selection object,
   * so nothing re-renders and no district is lost).
   */
  const handleCountryChange = (countryId: string) => {
    setForm(previous => {
      const nextArea = selectStoreCountry(previous.draft.text.area, countryId);

      return nextArea === previous.draft.text.area
        ? previous
        : { ...previous, draft: { ...previous.draft, text: { ...previous.draft.text, area: nextArea } } };
    });
  };

  const handleProvinceChange = (provId: string, countryId: string) => {
    setForm(previous => {
      const nextArea = selectStoreProvince(previous.draft.text.area, provId, countryId);

      return nextArea === previous.draft.text.area
        ? previous
        : { ...previous, draft: { ...previous.draft, text: { ...previous.draft.text, area: nextArea } } };
    });
  };

  const handleDistrictChange = (value: string) => {
    const option = findStoreDistrictOption(districtOptions, value);
    // A key the option list does not (yet) carry can still name its parents; a key that names
    // neither - including the "" a cleared control hands over - leaves the parents as they are,
    // because they are a filter the admin set and clearing the child does not unset it.
    const parents = option === undefined ? districtParents(value) : null;

    setForm(previous => {
      const current = previous.draft.text.area;
      const area = option !== undefined
        ? selectStoreDistrict(current, option.countryId, option.provId, option.distId)
        : parents !== null
          ? selectStoreDistrict(current, parents.countryId, parents.provId, districtCodeOf(value))
          : { ...current, distId: "" };

      const text = { ...previous.draft.text, area };
      // Every error this change actually resolves has to go with it: a red "required" under a
      // field that is now filled - or now locked - can never be cleared by the admin, because
      // `missing` is only rebuilt on the next submit.
      const resolved: StoreFormFieldKey[] = ["district"];

      if (option && option.districtEn.trim() !== "") {
        text.en = option.districtEn.trim();
        resolved.push("en");
      }

      if (option && option.districtTh.trim() !== "") {
        text.th = option.districtTh.trim();
        resolved.push("th");
      }

      return {
        ...previous,
        draft: { ...previous.draft, text },
        missing: withoutMissing(previous.missing, ...resolved)
      };
    });
  };

  /**
   * The district the inline create dialog just added, waiting to be selected.
   *
   * It cannot be applied at the moment it is created: the option list arrives from RTK Query,
   * which refetches because every Area mutation invalidates the "Area" tag - so for a moment there
   * is no option to find and `handleDistrictChange` would store a key the picker cannot label.
   * This effect therefore applies it when the list catches up, and does nothing until then.
   *
   * The handler is read through a ref because it is rebuilt on every render, and a dependency that
   * changes identity every render is a dependency that never matches. What decides WHETHER the
   * effect runs is `districtToApply` and `districtOptions`, and both are dependencies - the value
   * must not be read through the ref, or the transition into "the option is here now" would be
   * invisible to React (see the anti-regression note on guards read through refs).
   */
  const districtChangeRef = useRef(handleDistrictChange);
  districtChangeRef.current = handleDistrictChange;

  useEffect(() => {
    if (!districtToApply) {
      return;
    }

    if (!findStoreDistrictOption(districtOptions, districtToApply)) {
      return;
    }

    districtChangeRef.current(districtToApply);
    onDistrictApplied?.();
  }, [districtToApply, districtOptions, onDistrictApplied]);

  const handleSubmit = async () => {
    // Ruling R22: `isCreate` decides whether the two attribute keys are demanded - see
    // `validateStoreFormDraft`.
    const missingKeys = validateStoreFormDraft(draft, STORE_WRITE_MODE, isCreating);

    // A district list that has not arrived cannot judge the district half of R22 either: in live
    // mode a create would be blocked by a field the admin cannot even open. The record's own Area
    // ids still travel (`fromStoreFormDraft` keeps them), so nothing is lost by letting this one
    // requirement wait for the list the picker is already reporting on.
    const unresolved = districtOptionsReady
      ? missingKeys
      : missingKeys.filter(key => key !== "district");

    // Ruling R15, applied on top of the shared validator: a Thai name with nothing to supply it is a
    // blocker, because a blank Thai name is not something this tenant can recover from later.
    if (requiresThaiName && draft.text.th.trim() === "" && !unresolved.includes("th")) {
      unresolved.push("th");
    }

    // An address the Loop Email CC fields cannot send to is a blocker of its own kind: the value is
    // present (so "required" would be the wrong complaint) but not a mailbox. Reported separately,
    // because the two messages send the admin to different fixes.
    const invalidEmails = readInvalidEmailFields(draft);

    if (unresolved.length > 0 || invalidEmails.length > 0) {
      // Bring the admin to the first complaint. A message inside the tab they are not looking at
      // is a message they cannot act on: Save would look like a button that does nothing.
      const firstProblem = [...unresolved, ...invalidEmails][0];
      const problemTab = firstProblem === undefined ? undefined : findStoreFormTabForField(firstProblem);

      setForm(previous => ({
        ...previous,
        missing: unresolved,
        invalid: invalidEmails,
        tab: problemTab ?? previous.tab
      }));

      return;
    }

    // A submission that passed validation leaves no error behind; otherwise a red message from an
    // earlier attempt survives until the modal is reopened.
    setForm(previous => (
      previous.missing.length === 0 && previous.invalid.length === 0
        ? previous
        : { ...previous, missing: [], invalid: [] }
    ));

    try {
      // R19: submit what the field shows. A blank stored name that the district already knows is
      // saved as the district's name, not as the "" the draft still holds behind it.
      const valuesDraft = thaiNameShown === draft.text.th
        ? draft
        : { ...draft, text: { ...draft.text, th: thaiNameShown } };

      await onSubmit(fromStoreFormDraft(valuesDraft));
    }
    catch {
      // The caller owns the failure - it knows the endpoint, the message and the toast surface
      // (this modal deliberately renders none of those). Nothing is hidden from the user: the
      // modal stays open with their values intact while the caller reports the error.
    }
  };

  /**
   * Ruling R17: the form element is back, so Enter in a field submits the way it did in `crm/Form`.
   * This is the only caller of `handleSubmit`: the Save button is the form's submit control, and
   * Cancel is a `type="button"` so it can never save.
   */
  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleSubmit();
  };

  if (!open) {
    return null;
  }

  // Decision D2: the attributes are collected now and sent once the backend accepts them. The
  // screen says nothing about that - the warning that used to sit above the form was removed on
  // the team's instruction, because a banner about the backend is not something the person filling
  // in a store should have to read.

  /**
   * Per-field access, from the descriptor's own flags (see `resolveStoreFieldAccess`):
   * Store Code is editable while creating and locked while editing, Go-live Date is editable while
   * creating (a real date picker) and read-only once the store exists, and everything else is
   * editable.
   */
  const accessOf = (key: StoreFormFieldKey): StoreFieldAccess => {
    const descriptor = FIELD_BY_KEY.get(key);

    return descriptor ? resolveStoreFieldAccess(descriptor, { isCreating }) : "editable";
  };

  const isDisabled = (key: StoreFormFieldKey): boolean => accessOf(key) === "disabled";
  const isReadOnly = (key: StoreFormFieldKey): boolean => accessOf(key) === "readonly";

  const renderTextControl = (
    key: StoreFormTextKey,
    type: "text" | "number" | "email" | "tel" | "date"
  ) => {
    const isCoordinate = key === "latitude" || key === "longitude";
    const isName = key === "en" || key === "th";
    const areaName = isName ? (key === "en" ? derivedEnglishName : derivedThaiName) : "";

    // Ruling R13: the lock follows the VALUE, not the field. `en`/`th` are read-only only while
    // they already say exactly what Area says for the chosen district. A record whose name
    // diverges from its district therefore stays editable - the only way an admin can correct it -
    // and an empty name on a record that has a district is editable too, instead of being a
    // required field nothing can fill. Opening a record still never rewrites it: the draft is
    // seeded from the record, and only an explicit save after an explicit edit may change a name.
    // It judges the RECORD's value (`draft`), never the seeded display value of R19: a name the
    // district merely filled in must stay editable.
    const matchesAreaName = areaName !== "" && draft.text[key].trim() === areaName;

    // The hint judges what is on screen instead: a `th` that R19 seeded from the district is not a
    // divergence from that same district, so it must not be announced as one.
    const displayedValue = key === "th" ? thaiNameShown : draft.text[key];
    const displayedMatchesAreaName = areaName !== "" && displayedValue.trim() === areaName;

    // One hint per field, most specific first: the field is fixed by definition (Go-live Date),
    // Area has no Thai name at all (so the admin must supply it), or Area has one and the field
    // says something else (so the divergence is visible instead of being inferred from an
    // unexpectedly editable field).
    let hint: string | undefined;

    if (isReadOnly(key)) {
      hint = t("crud.store.form.readonly_hint");
    }
    else if (key === "th" && districtOption !== undefined && derivedThaiName === "") {
      hint = t("crud.store.form.district_autofilled_hint");
    }
    else if (isName && areaName !== "" && !displayedMatchesAreaName) {
      hint = t("crud.store.form.district_name_mismatch");
    }

    // A date input does NOT honour `readOnly` (the spec says so and browsers follow it), so a
    // fixed date would stay editable while looking locked. Rendering it as text is the only shape
    // where read-only is real: the value stays readable, selectable and copyable, and cannot be
    // changed. The stored value is the roster's own string, so nothing is reformatted either.
    const effectiveType = isReadOnly(key) && type === "date" ? "text" : type;

    return (
      <Input
        id={fieldId(key)}
        name={key}
        type={effectiveType}
        value={displayedValue}
        disabled={isDisabled(key)}
        readOnly={matchesAreaName || isReadOnly(key)}
        error={form.missing.includes(key)}
        hint={hint}
        step={isCoordinate ? COORDINATE_STEP : undefined}
        onChange={event => setText(key, event.target.value)}
      />
    );
  };

  const renderControl = (field: StoreFormFieldDescriptor) => {
    switch (field.type) {
      case "area-country":
        return (
          <StoreSearchSelect
            value={area.countryId === "" ? ALL_PARENTS : area.countryId}
            options={countryChoices}
            disabled={isDisabled(field.key)}
            onChange={value => handleCountryChange(value === ALL_PARENTS ? "" : value)}
          />
        );

      case "area-province": {
        // A `provId` is only unique inside its country, and this tenant has provinces whose codes
        // repeat across countries - so the option value carries both ids. Without that, choosing
        // the second "BKK" would hand the form the first one's country.
        const selectedProvince = area.provId === "" ? ALL_PARENTS : `${area.countryId}|${area.provId}`;

        return (
          <StoreSearchSelect
            value={selectedProvince}
            options={provinceSelectOptions}
            disabled={isDisabled(field.key)}
            onChange={value => {
              if (value === ALL_PARENTS) {
                handleProvinceChange("", area.countryId);
                return;
              }

              const [countryId, provId] = value.split("|");
              handleProvinceChange(provId ?? "", countryId ?? area.countryId);
            }}
          />
        );
      }

      case "district":
        return (
          <StoreDistrictSelect
            disabled={isDisabled(field.key)}
            hasError={districtOptionsError}
            isLoading={districtOptionsLoading}
            canCreate={canCreateDistrict}
            allDistrictOptions={districtOptions}
            emptyHint={t("crud.store.form.district_filter_empty")}
            options={selectableDistricts}
            value={districtValue}
            onChange={handleDistrictChange}
            onCreateRequested={onCreateDistrictRequested}
          />
        );

      case "opening-hours":
        return (
          <StoreOpeningHoursField
            closeTime={draft.text.closeTime}
            disabled={isDisabled(field.key)}
            is24Hours={draft.is24Hours}
            openTime={draft.text.openTime}
            onChange={applyOpeningHours}
          />
        );

      case "switch":
        return (
          <Switch
            label={draft.active ? t("common.active") : t("common.inactive")}
            checked={draft.active}
            disabled={isDisabled(field.key)}
            onChange={setActive}
          />
        );

      case "select": {
        const key = field.key;

        return (
          <Select
            value={draft.text[key]}
            options={field.lookup ? lookupOptions[field.lookup] : []}
            placeholder={t("common.select")}
            disabled={isDisabled(field.key)}
            onChange={value => setText(key, value)}
          />
        );
      }

      case "search-select": {
        const key = field.key;

        return (
          <CustomizableSelect
            multiple={false}
            value={draft.text[key]}
            options={field.lookup ? lookupOptions[field.lookup] : []}
            disabled={isDisabled(field.key)}
            onChange={next => setText(key, typeof next === "string" ? next : next[0] ?? "")}
          />
        );
      }

      case "textarea": {
        const key = field.key;

        // A raw <textarea>, as `crm/Form.tsx` writes it: the shared TextArea forwards no id, so a
        // `<Label htmlFor>` could not reach the control, and an unlabelled textarea is worse than
        // one that misses a shared primitive.
        return (
          <textarea
            id={fieldId(key)}
            name={key}
            rows={3}
            value={draft.text[key]}
            disabled={isDisabled(field.key)}
            onChange={event => setText(key, event.target.value)}
            className={`w-full rounded-lg border px-4 py-2.5 text-sm shadow-theme-xs focus:outline-hidden ${
              isDisabled(field.key)
                ? "cursor-not-allowed border-gray-300 bg-gray-100 text-gray-500 opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                : "border-gray-300 bg-transparent text-gray-900 focus:border-brand-300 focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:focus:border-brand-800"
            }`}
          />
        );
      }

      case "text-emails": {
        const key = field.key;

        // The Loop Email CC half: several addresses in ONE control, separated by `;` - the
        // customer's own format (see `@/cms/utils/storeEmailList`). A textarea, not a dropdown:
        // these are typed addresses, and there is no list to choose them from (the roster's work
        // mail columns are deliberately not published - see `@/cms/mocks/storeLookups`).
        // `spellCheck` off so the browser does not squiggle every address.
        return (
          <textarea
            id={fieldId(key)}
            name={key}
            rows={2}
            spellCheck={false}
            placeholder={t("crud.store.form.email_list.placeholder")}
            value={draft.text[key]}
            disabled={isDisabled(field.key)}
            onChange={event => setText(key, event.target.value)}
            className={`w-full rounded-lg border px-4 py-2.5 text-sm shadow-theme-xs focus:outline-hidden ${
              isDisabled(field.key)
                ? "cursor-not-allowed border-gray-300 bg-gray-100 text-gray-500 opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                : "border-gray-300 bg-transparent text-gray-900 focus:border-brand-300 focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:focus:border-brand-800"
            }`}
          />
        );
      }

      case "text":
      case "number":
      case "email":
      case "tel":
      case "date":
        return renderTextControl(field.key, field.type);

      default:
        // Unreachable: the case list above covers every control type in the descriptor union.
        return null;
    }
  };

  /**
   * Whether a field is required *right now*. It differs from `field.required` in two ways, and both
   * of them are read from the same flags the submission uses, so the asterisk cannot promise a
   * requirement the save does not apply (or the other way round):
   * - `th` (R15): the shared descriptor cannot know what the chosen district supplies;
   * - `storeFormat`/`district` (R12/R22, and the pending-mode half of it): required only once the
   *   attributes actually persist AND only on create. In pending mode the two inputs are disabled,
   *   so an asterisk there would mark a field that is neither required nor editable (minor M9).
   */
  const isRequiredNow = (field: StoreFormFieldDescriptor): boolean => {
    if (field.key === "th") {
      return requiresThaiName;
    }

    if (!field.required) {
      return false;
    }

    if (field.key === "storeFormat" || field.key === "district") {
      return STORE_WRITE_MODE === "live" && isCreating;
    }

    return true;
  };

  return (
    <div className="fixed inset-0 z-9999 flex items-center justify-center bg-white/90 dark:bg-black/70">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={TITLE_ID}
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-lg border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-900"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-6 py-4 dark:border-gray-800 dark:bg-gray-900">
          <h2 id={TITLE_ID} className="text-xl font-semibold text-black dark:text-white">
            {title}
          </h2>

          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label={cancelLabel}
            className="text-gray-500 hover:text-black disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-400 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Two tabs, not one long column: the first holds the form as it was before this feature
            existed, the second everything the feature added. Without that split the admin scrolls
            past five sections of new fields to reach the four they came for. */}
        <div
          role="tablist"
          aria-label={title}
          className="flex gap-1 border-b border-gray-100 px-6 dark:border-gray-800"
        >
          {STORE_FORM_TABS.map(tab => {
            const isActive = form.tab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={tabId(tab.id)}
                aria-selected={isActive}
                aria-controls={tabPanelId(tab.id)}
                // Roving tabindex: only the selected tab is in the tab order, which is what a
                // tablist is expected to do (arrow keys are not wired up, so every tab stays
                // reachable by click and by Tab into the strip).
                tabIndex={isActive ? 0 : -1}
                onClick={() => setTab(tab.id)}
                className={`-mb-px border-b-2 px-4 py-3 text-sm font-medium transition ${
                  isActive
                    ? "border-brand-500 text-brand-600 dark:border-brand-400 dark:text-brand-400"
                    : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white/90"
                }`}
              >
                {t(tab.title)}
              </button>
            );
          })}
        </div>

        {/* A real <form>, as `crm/Form.tsx` renders: that is what makes Enter in a field submit.
            `noValidate` IS needed: no control carries a `required` attribute, but the Store Email
            input is `type="email"`, and a native type constraint silently blocks the submit event
            before React sees it - the browser then shows its own bubble and this modal's message
            (the one that says WHICH entry is wrong) never appears. With `noValidate` the form's
            own validation in `handleSubmit` is the only authority, and the two cannot disagree. */}
        <form onSubmit={handleFormSubmit} noValidate>
          {/* Both panels stay mounted with the inactive one `hidden`: a hidden panel is out of the
              tab order, out of the accessibility tree and out of the visual flow, which is exactly
              what a closed tab is - while the state of every field survives a tab switch because
              nothing unmounts. It is also the shape that makes "which tab holds the error"
              answerable: the error is in the DOM, just not on screen. */}
          {STORE_FORM_TABS.map(tab => (
            <div
              key={tab.id}
              id={tabPanelId(tab.id)}
              role="tabpanel"
              aria-labelledby={tabId(tab.id)}
              hidden={form.tab !== tab.id}
              className="space-y-6 p-6"
            >
              {/* No import affordance on this tab: the team's decision (2026-12-03) is that
                  importing Loop Email lives on the LIST screen only, not inside create/edit. */}

              {tab.sections.map((section, index) => (
                <section
                  key={section.id}
                  id={sectionBoxId(section.id)}
                  // A section without its own heading is labelled by its TAB instead of a heading
                  // that is not there - the General tab's Identity block is the whole tab, so its
                  // title only repeated the tab's own label.
                  aria-labelledby={section.showTitle ? sectionTitleId(section.id) : tabId(tab.id)}
                  // A separator between sections - the first one needs none, because the tab strip
                  // already closes the block above it.
                  className={
                    index === 0
                      ? "space-y-3"
                      : "space-y-3 border-t border-gray-200 pt-6 dark:border-gray-700"
                  }
                >
                  {section.showTitle && (
                    <h3
                      id={sectionTitleId(section.id)}
                      className="text-sm font-semibold text-gray-800 dark:text-white/90"
                    >
                      {t(section.title)}
                    </h3>
                  )}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {section.fields.map(field => (
                    <div
                      key={field.key}
                      id={fieldBoxId(field.key)}
                      className={field.span === 2 ? "md:col-span-2" : undefined}
                    >
                      {/* `htmlFor` only where the control renders the id: the shared `Select`,
                          `CustomizableSelect` and `Switch` forward no id, so for those the label
                          stays a visual one - the same limitation `crm/Form.tsx` already has. */}
                      <Label htmlFor={CONTROLS_WITH_ID.has(field.type) ? fieldId(field.key) : undefined}>
                        {t(field.label)}
                        {isRequiredNow(field) && <span className="ml-1 text-red-500">*</span>}
                      </Label>

                      {renderControl(field)}

                      {form.missing.includes(field.key) && (
                        <p id={fieldErrorId(field.key)} className="mt-1 text-xs text-error-500" role="alert">
                          {t("common.required_field")}
                        </p>
                      )}

                      {/* A format complaint, not a presence one: the field holds text, the text
                          just is not an address the Loop Email could send to. Its own message and
                          its own id, because a field can only be in one of the two lists. */}
                      {form.invalid.includes(field.key) && (
                        <p
                          id={`${fieldErrorId(field.key)}-invalid`}
                          className="mt-1 text-xs text-error-500"
                          role="alert"
                        >
                          {t("crud.store.form.email_invalid")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}
            </div>
          ))}

          <div className="flex justify-end gap-3 border-t border-gray-100 p-4 dark:border-gray-800">
            {/* A native button on purpose: `Button` forwards no `type`, and a plain <button> inside
                a form is a submit button - so the shared one would save the record when the admin
                meant to cancel. The classes are Button's own (outline, sm), kept in step with it.
                Same trade-off as the raw <textarea> above. */}
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm shadow-theme-xs transition bg-white text-gray-700 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-800 dark:text-gray-400 dark:ring-gray-700 dark:hover:bg-white/[0.03] dark:hover:text-gray-300"
            >
              {cancelLabel}
            </button>

            {/* The form's submit control: no `onClick`, so the click and the Enter key reach
                `onSubmit` down the same path and a submission can never fire twice. */}
            <Button size="sm" disabled={loading}>
              {loading ? t("crud.common.form.action.saving") : submitLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default StoreFormModal;
