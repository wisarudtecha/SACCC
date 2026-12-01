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
import { type FormEvent, useMemo, useState } from "react";
import { X } from "lucide-react";
import CustomizableSelect from "@/core/components/form/CustomizableSelect";
import Input from "@/core/components/form/input/InputField";
import Label from "@/core/components/form/Label";
import Select from "@/core/components/form/Select";
import Switch from "@/core/components/form/switch/Switch";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { StoreLookups } from "@/cms/hooks/useStoreLookups";
import type { Store } from "@/cms/types/store";
import { STORE_WRITE_MODE } from "@/cms/utils/storeAttributeContract";
import { findStoreDistrictOption, type StoreDistrictOption } from "@/cms/utils/storeDistrictOptions";
import type { StoreFormValues } from "@/cms/utils/storePayload";
import StoreDistrictSelect from "./StoreDistrictSelect";
import StoreOpeningHoursField, { type StoreOpeningHoursPatch } from "./StoreOpeningHoursField";
import {
  buildStoreFormLookupOptions,
  fromStoreFormDraft,
  STORE_FORM_SECTIONS,
  toStoreFormDraft,
  validateStoreFormDraft,
  type StoreFormFieldDescriptor,
  type StoreFormFieldKey,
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
   * The Area tree is still being fetched. An empty `districtOptions` then means "not yet", not
   * "this store's district is gone"; the picker shows it and the rules that read an option wait.
   */
  districtOptionsLoading?: boolean;
  /** The Area fetch failed. Same consequence as loading, and the picker says so instead. */
  districtOptionsError?: boolean;
  lookups: StoreLookups;
  /** Form values; turning them into a request body belongs to the caller. */
  onSubmit: (values: StoreFormValues) => void | Promise<void>;
  onCancel: () => void;
}

const FIELD_ID_PREFIX = "store-form-";
const TITLE_ID = "store-form-title";

const fieldId = (key: string): string => `${FIELD_ID_PREFIX}${key}`;
const fieldBoxId = (key: string): string => `${FIELD_ID_PREFIX}${key}-field`;
/** One id per field's error message, so a message can be tied to the field that owns it. */
const fieldErrorId = (key: string): string => `${FIELD_ID_PREFIX}${key}-error`;
const sectionTitleId = (sectionId: string): string => `${FIELD_ID_PREFIX}section-${sectionId}`;

/**
 * The four keys `StoreInput` accepts today (`{active, discount, en, th}`). They are the only ones
 * that can actually be saved, so they are the only controls that stay editable while the
 * attributes are locked - otherwise the modal's arrival would break today's create/edit flow.
 */
const LEGACY_FIELD_KEYS: StoreFormFieldKey[] = ["en", "th", "discount", "active"];

/** Control types whose control renders the field's id, so `<Label htmlFor>` can bind to it. */
const CONTROLS_WITH_ID = new Set<string>(["text", "number", "email", "tel", "date", "textarea"]);

/** Coordinates carry up to 7 decimals in the source roster; the default step of 1 rejects them. */
const COORDINATE_STEP = 0.0000001;

const withoutMissing = (
  missing: StoreFormFieldKey[],
  ...keys: StoreFormFieldKey[]
): StoreFormFieldKey[] => (missing.length === 0 ? missing : missing.filter(key => !keys.includes(key)));

export const StoreFormModal = ({
  open,
  store,
  loading = false,
  title,
  submitLabel,
  cancelLabel,
  districtOptions,
  districtOptionsLoading = false,
  districtOptionsError = false,
  lookups,
  onSubmit,
  onCancel
}: StoreFormModalProps) => {
  const { t } = useTranslation();

  // The SFC "not in scope" option is appended by the builder, so its label has to be resolved
  // here. A string (not `t` itself) keeps the memo honest: `t` is a new function every render, and
  // handing `CustomizableSelect` a fresh `options` array every render is a render loop.
  const sfcNotInScopeLabel = t("crud.store.form.sfc_not_in_scope");
  const lookupOptions = useMemo(
    () => buildStoreFormLookupOptions(lookups, sfcNotInScopeLabel),
    [lookups, sfcNotInScopeLabel]
  );

  /** What the draft was built from. A change here means "re-seed the form". */
  const seed = useMemo(() => ({ open, values: toStoreFormDraft(store) }), [open, store]);

  const [form, setForm] = useState(() => ({
    seed,
    draft: seed.values,
    missing: [] as StoreFormFieldKey[],
    thEdited: false
  }));

  if (form.seed !== seed) {
    // Adjusted during render rather than in an effect: an effect would paint the previously edited
    // record for one frame every time the modal opens for a different store.
    setForm({ seed, draft: seed.values, missing: [], thEdited: false });
  }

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

  const districtOption = districtOptionsReady
    ? findStoreDistrictOption(districtOptions, draft.text.districtValue)
    : undefined;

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

  const handleDistrictChange = (value: string) => {
    const option = findStoreDistrictOption(districtOptions, value);

    setForm(previous => {
      const text = { ...previous.draft.text, districtValue: value };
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

    if (unresolved.length > 0) {
      setForm(previous => ({ ...previous, missing: unresolved }));

      return;
    }

    // A submission that passed validation leaves no error behind; otherwise a red message from an
    // earlier attempt survives until the modal is reopened.
    setForm(previous => (previous.missing.length === 0 ? previous : { ...previous, missing: [] }));

    try {
      // R19: submit what the field shows. A blank stored name that the district already knows is
      // saved as the district's name, not as the "" the draft still holds behind it.
      const valuesDraft = thaiNameShown === draft.text.th
        ? draft
        : { ...draft, text: { ...draft.text, th: thaiNameShown } };

      await onSubmit(fromStoreFormDraft(valuesDraft, districtOption, store ?? undefined));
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

  // Read per render (not once at import) so the mode is one switch in one place, and so a test can
  // render the form for either branch of `STORE_WRITE_MODE`.
  const attributesLocked = STORE_WRITE_MODE !== "live";

  // Decision D4, read the other way round: while the attributes cannot be saved, EVERY attribute
  // input is disabled rather than collected and dropped. A two-frame fill-then-lose would read as a
  // broken product; disabled-plus-notice states the truth. Only the four legacy keys stay live.
  const isDisabled = (key: StoreFormFieldKey): boolean =>
    attributesLocked && !LEGACY_FIELD_KEYS.includes(key);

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

    // One hint per field, most specific first: Area has no Thai name at all (so the admin must
    // supply it), or Area has one and the field says something else (so the divergence is visible
    // instead of being inferred from an unexpectedly editable field).
    let hint: string | undefined;

    if (key === "th" && districtOption !== undefined && derivedThaiName === "") {
      hint = t("crud.store.form.district_autofilled_hint");
    }
    else if (isName && areaName !== "" && !displayedMatchesAreaName) {
      hint = t("crud.store.form.district_name_mismatch");
    }

    return (
      <Input
        id={fieldId(key)}
        name={key}
        type={type}
        value={displayedValue}
        disabled={isDisabled(key)}
        readOnly={matchesAreaName}
        error={form.missing.includes(key)}
        hint={hint}
        step={isCoordinate ? COORDINATE_STEP : undefined}
        onChange={event => setText(key, event.target.value)}
      />
    );
  };

  const renderControl = (field: StoreFormFieldDescriptor) => {
    switch (field.type) {
      case "district":
        return (
          <StoreDistrictSelect
            disabled={isDisabled(field.key)}
            hasError={districtOptionsError}
            isLoading={districtOptionsLoading}
            options={districtOptions}
            value={draft.text.districtValue}
            onChange={handleDistrictChange}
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

        {attributesLocked && (
          <p
            role="status"
            className="mx-6 mt-4 rounded-lg border border-warning-300 bg-warning-50 px-4 py-3 text-sm text-warning-700 dark:border-warning-500/40 dark:bg-warning-500/10 dark:text-warning-400"
          >
            {t("crud.store.form.pending_backend_notice")}
          </p>
        )}

        {/* A real <form>, as `crm/Form.tsx` renders: that is what makes Enter in a field submit.
            `noValidate` is not needed - no control here carries a `required` attribute, so the
            browser never blocks a submit the admin cannot see the reason for. */}
        <form onSubmit={handleFormSubmit}>
          <div className="space-y-6 p-6">
            {STORE_FORM_SECTIONS.map(section => (
              <section key={section.id} aria-labelledby={sectionTitleId(section.id)} className="space-y-3">
                <h3
                  id={sectionTitleId(section.id)}
                  className="text-sm font-semibold text-gray-800 dark:text-white/90"
                >
                  {t(section.title)}
                </h3>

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
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>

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
