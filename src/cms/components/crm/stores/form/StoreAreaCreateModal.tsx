// src/cms/components/crm/stores/form/StoreAreaCreateModal.tsx
/**
 * The inline "create an Area record" dialog used by the Store form.
 *
 * Why it exists: the Store form's district picker (the "Store List" field) can only offer what
 * Area Management already holds, and until now a search that found nothing produced an explanation
 * and a dead end - the admin had to leave the store they were entering, add the area, and start
 * again. This dialog creates the missing record without leaving the form.
 *
 * Why it creates all THREE levels: a district needs a province, and a province needs a country, so
 * a district-only dialog would dead-end the moment the province was missing too. The level toggle
 * is the same hierarchy Area Management shows, and after creating a parent the caller reopens this
 * dialog one level down with that parent preselected - so the admin walks down to the district
 * they actually wanted.
 *
 * Why it has no geometry field: decision recorded with the team - a record created here has no
 * polygon and its boundary is drawn later in Area Management. Rendering
 * `BoundaryGeometryField` here would drag a map SDK into a screen that has none, which is the same
 * mistake the pure-helper rule in CLAUDE.md warns about.
 *
 * Like `StoreFormModal` it is DELIBERATELY free of RTK Query, Redux and context beyond
 * `useTranslation` (decision D4): everything arrives through props, so it renders bare in a test
 * and the data layer stays in `StoreFormContainer`.
 */
import { type FormEvent, useState } from "react";
import { Modal } from "@/core/components/ui/modal";
import Input from "@/core/components/form/input/InputField";
import Label from "@/core/components/form/Label";
import Select from "@/core/components/form/Select";
import Switch from "@/core/components/form/switch/Switch";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  changeStoreAreaLevel,
  emptyStoreAreaDraft,
  isStoreAreaCodeTooLong,
  STORE_AREA_CODE_MAX_LENGTH,
  STORE_AREA_LEVELS,
  validateStoreAreaDraft,
  type StoreAreaDraft,
  type StoreAreaFieldKey,
  type StoreAreaLevel
} from "@/cms/utils/storeAreaCreate";
import type { StoreAreaOption } from "@/cms/utils/storeAreaOptions";

/**
 * What the dialog opens on. The caller bumps `requestId` to force a fresh draft, so reopening the
 * dialog for the same level and parents cannot silently keep the previous attempt's text.
 */
export interface StoreAreaCreateSeed {
  level: StoreAreaLevel;
  countryId: string;
  provId: string;
  requestId: number;
}

export interface StoreAreaCreateModalProps {
  open: boolean;
  seed: StoreAreaCreateSeed;
  countryOptions: StoreAreaOption[];
  provinceOptions: StoreAreaOption[];
  loading?: boolean;
  /** The server's own refusal, shown above the footer - the dialog never invents a reason. */
  errorMessage?: string;
  onSubmit: (draft: StoreAreaDraft) => void | Promise<void>;
  onCancel: () => void;
}

const FIELD_ID_PREFIX = "store-area-create-";
const TITLE_ID = "store-area-create-title";

const fieldId = (key: string): string => `${FIELD_ID_PREFIX}${key}`;

/**
 * Labels come from the Area Management catalogs rather than being re-typed here: these are the
 * same three fields, and a second set of translations is a second set to keep in step. Only the
 * keys this dialog introduces (its title, its level names, its entry-point action) are new.
 */
const CODE_LABEL: Record<StoreAreaLevel, string> = {
  country: "crud.area.form.country.countryCode.label",
  province: "crud.area.form.province.provinceCode.label",
  district: "crud.area.form.district.districtCode.label"
};

const TH_LABEL: Record<StoreAreaLevel, string> = {
  country: "crud.area.form.country.countryTh.label",
  province: "crud.area.form.province.provinceTh.label",
  district: "crud.area.form.district.districtTh.label"
};

const EN_LABEL: Record<StoreAreaLevel, string> = {
  country: "crud.area.form.country.countryEn.label",
  province: "crud.area.form.province.provinceEn.label",
  district: "crud.area.form.district.districtEn.label"
};

const LEVEL_LABEL: Record<StoreAreaLevel, string> = {
  country: "crud.store.form.area_create.level.country",
  province: "crud.store.form.area_create.level.province",
  district: "crud.store.form.area_create.level.district"
};

const COUNTRY_LABEL = "crud.area.form.province.provinceCountryId.label";
const PROVINCE_LABEL = "crud.area.form.district.districtProvId.label";
const ACTIVE_LABEL = "crud.area.form.active.label";

export const StoreAreaCreateModal = ({
  open,
  seed,
  countryOptions,
  provinceOptions,
  loading = false,
  errorMessage,
  onSubmit,
  onCancel
}: StoreAreaCreateModalProps) => {
  const { t } = useTranslation();

  const [form, setForm] = useState(() => ({
    seed,
    draft: emptyStoreAreaDraft(seed.level, seed),
    missing: [] as StoreAreaFieldKey[],
    /** The code is present but longer than the database column accepts - a different message. */
    codeTooLong: false
  }));

  if (form.seed !== seed) {
    // Adjusted during render, not in an effect (same reason as `StoreFormModal`): an effect would
    // paint the previous attempt for one frame every time the dialog reopens.
    setForm({ seed, draft: emptyStoreAreaDraft(seed.level, seed), missing: [], codeTooLong: false });
  }

  const { draft } = form;

  const setText = (key: "code" | "en" | "th", value: string) => {
    setForm(previous => ({
      ...previous,
      draft: { ...previous.draft, [key]: value },
      // Typing is the answer to a "required" complaint as much as to anything else - and to a
      // length complaint: shortening the code has to clear the message that named it.
      missing: previous.missing.filter(entry => entry !== key),
      codeTooLong: key === "code" ? false : previous.codeTooLong
    }));
  };

  /**
   * Changing the country clears the province: the province list is scoped to the country, so a
   * stale selection would submit a province belonging to a different country (the district form in
   * Area Management resets it for exactly this reason).
   */
  const setCountryId = (countryId: string) => {
    setForm(previous => ({
      ...previous,
      draft: { ...previous.draft, countryId, provId: "" },
      missing: previous.missing.filter(entry => entry !== "countryId" && entry !== "provId")
    }));
  };

  const setProvId = (provId: string) => {
    setForm(previous => ({
      ...previous,
      draft: { ...previous.draft, provId },
      missing: previous.missing.filter(entry => entry !== "provId")
    }));
  };

  const setActive = (active: boolean) => {
    setForm(previous => ({ ...previous, draft: { ...previous.draft, active } }));
  };

  const setLevel = (level: StoreAreaLevel) => {
    setForm(previous => (
      previous.draft.level === level
        ? previous
        : { ...previous, draft: changeStoreAreaLevel(previous.draft, level), missing: [], codeTooLong: false }
    ));
  };

  const handleSubmit = async () => {
    const missing = validateStoreAreaDraft(draft);
    const codeTooLong = isStoreAreaCodeTooLong(draft);

    if (missing.length > 0 || codeTooLong) {
      setForm(previous => ({ ...previous, missing, codeTooLong }));
      return;
    }

    setForm(previous => (
      previous.missing.length === 0 && !previous.codeTooLong
        ? previous
        : { ...previous, missing: [], codeTooLong: false }
    ));

    try {
      await onSubmit(draft);
    }
    catch {
      // The caller owns the failure: it knows the mutation, the envelope message and the toast
      // surface. The draft stays on screen so nothing typed is lost.
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleSubmit();
  };

  if (!open) {
    return null;
  }

  const isMissing = (key: StoreAreaFieldKey): boolean => form.missing.includes(key);

  const renderText = (key: "code" | "en" | "th", label: string) => (
    <div>
      <Label htmlFor={fieldId(key)}>
        {t(label)}
        <span className="ml-1 text-red-500">*</span>
      </Label>
      <Input
        id={fieldId(key)}
        name={key}
        type="text"
        // The business code is a `character varying(10)` column at the BFF, so the browser is
        // stopped at the same limit the database enforces: an 11th character could only ever
        // produce a rejected write and a raw SQL error.
        maxLength={key === "code" ? STORE_AREA_CODE_MAX_LENGTH : undefined}
        value={draft[key]}
        error={isMissing(key) || (key === "code" && form.codeTooLong)}
        onChange={event => setText(key, event.target.value)}
      />
      {isMissing(key) && (
        <p className="mt-1 text-xs text-error-500" role="alert">
          {t("common.required_field")}
        </p>
      )}
      {key === "code" && form.codeTooLong && (
        <p className="mt-1 text-xs text-error-500" role="alert">
          {t("crud.store.form.area_create.code_too_long").replace("_MAX_", String(STORE_AREA_CODE_MAX_LENGTH))}
        </p>
      )}
    </div>
  );

  return (
    <Modal isOpen onClose={onCancel} className="max-w-2xl p-6">
      <div role="dialog" aria-modal="true" aria-labelledby={TITLE_ID}>
        <h2 id={TITLE_ID} className="text-lg font-semibold text-black dark:text-white">
          {t("crud.store.form.area_create.title")}
        </h2>

        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {t("crud.store.form.area_create.hint")}
        </p>

        {/* A toggle group rather than a tablist: one form, one panel, three choices of what it
            creates. `aria-pressed` says that honestly; tab semantics would promise panels that
            do not exist. */}
        <div className="mt-4 flex gap-2" role="group" aria-label={t("crud.store.form.area_create.title")}>
          {STORE_AREA_LEVELS.map(level => {
            const isActive = draft.level === level;

            return (
              <button
                key={level}
                type="button"
                aria-pressed={isActive}
                onClick={() => setLevel(level)}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? "bg-brand-500 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
                }`}
              >
                {t(LEVEL_LABEL[level])}
              </button>
            );
          })}
        </div>

        {/* A real <form> with `noValidate`: Enter submits, Save is the submit control, and the
            browser never blocks the submit with a native constraint message instead of ours. */}
        <form onSubmit={handleFormSubmit} noValidate>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {draft.level !== "country" && (
              <div>
                <Label>
                  {t(COUNTRY_LABEL)}
                  <span className="ml-1 text-red-500">*</span>
                </Label>
                <Select
                  value={draft.countryId}
                  options={countryOptions.map(option => ({ value: option.value, label: option.label }))}
                  placeholder={t("common.select")}
                  onChange={setCountryId}
                />
                {isMissing("countryId") && (
                  <p className="mt-1 text-xs text-error-500" role="alert">
                    {t("common.required_field")}
                  </p>
                )}
              </div>
            )}

            {draft.level === "district" && (
              <div>
                <Label>
                  {t(PROVINCE_LABEL)}
                  <span className="ml-1 text-red-500">*</span>
                </Label>
                <Select
                  value={draft.provId}
                  options={provinceOptions
                    .filter(option => option.countryId === draft.countryId)
                    .map(option => ({ value: option.value, label: option.label }))}
                  placeholder={t("common.select")}
                  disabled={draft.countryId === ""}
                  onChange={setProvId}
                />
                {isMissing("provId") && (
                  <p className="mt-1 text-xs text-error-500" role="alert">
                    {t("common.required_field")}
                  </p>
                )}
              </div>
            )}

            {renderText("code", CODE_LABEL[draft.level])}
            {renderText("th", TH_LABEL[draft.level])}
            {renderText("en", EN_LABEL[draft.level])}

            <div>
              <Label>{t(ACTIVE_LABEL)}</Label>
              <Switch
                label={draft.active ? t("common.active") : t("common.inactive")}
                checked={draft.active}
                disabled={loading}
                onChange={setActive}
              />
            </div>
          </div>

          {errorMessage && (
            <p className="mt-4 text-sm text-error-500" role="alert">
              {errorMessage}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-3">
            {/* A native button on purpose: `Button` forwards no `type`, and a plain <button>
                inside a form is a submit button - so the shared one would save when the admin
                meant to cancel. Same trade-off `StoreFormModal` documents. */}
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm shadow-theme-xs transition bg-white text-gray-700 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-800 dark:text-gray-400 dark:ring-gray-700 dark:hover:bg-white/[0.03] dark:hover:text-gray-300"
            >
              {t("crud.common.form.action.cancel")}
            </button>

            <Button size="sm" disabled={loading}>
              {loading ? t("crud.common.form.action.saving") : t("crud.common.form.action.save")}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
};

export default StoreAreaCreateModal;
