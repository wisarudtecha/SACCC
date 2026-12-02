// src/cms/components/crm/stores/form/StoreDistrictSelect.tsx
/**
 * The store's Area district, chosen from a list that can hold thousands of entries.
 *
 * `CustomizableSelect` (searchable, paged client-side) rather than the native `Select`, because a
 * native dropdown with thousands of Thai/English labels is unusable. The displayed label is the
 * composite `${district}-${province}-${country}`; the value is the packed
 * `${countryId}|${provId}|${distId}` key, since a district code alone is only unique within its
 * province.
 *
 * The component owns the "no longer in Area Management" state on purpose: a stored district that
 * has been deleted, renamed or deactivated must be announced together with the stored value, never
 * rendered as a silently blank field (a blank field reads as "never filled in", which is a
 * different and false statement about the record).
 *
 * It also owns the two states that are NOT that, and that used to be mistaken for it: the Area list
 * arrives from three org-wide queries, so while they are in flight `options` is empty and every
 * stored district would be announced as deleted. An empty list is therefore never evidence on its
 * own - `isLoading` and `hasError` say which of the three situations this is, and only the third
 * (a list that arrived without this district in it) is announced as gone.
 */
import { useMemo } from "react";
import CustomizableSelect from "@/core/components/form/CustomizableSelect";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  findStoreDistrictOption,
  storeDistrictLabel,
  type StoreDistrictOption
} from "@/cms/utils/storeDistrictOptions";

interface StoreDistrictSelectProps {
  disabled?: boolean;
  /**
   * Every district in the org, unfiltered. The picker judges "this district left Area
   * Management" against THIS list, because `options` may be narrowed by the parent pickers
   * and a district outside the current filter is not a missing record.
   */
  allDistrictOptions?: StoreDistrictOption[];
  /**
   * Shown when the parent filter excluded every district. Absent means the caller does not
   * want that state announced.
   */
  emptyHint?: string;
  /** The Area tree is still being fetched - not the same thing as "this district is gone". */
  isLoading?: boolean;
  /** The Area fetch failed, so nothing can be concluded about the stored district either. */
  hasError?: boolean;
  /**
   * The viewer may create Area records (`area.create` / `area.update`). The dialog itself
   * re-checks the permission before writing - this only decides whether the affordance exists.
   */
  canCreate?: boolean;
  onChange: (value: string) => void;
  /** Opens the inline Area create dialog, one level at a time, from the district upwards. */
  onCreateRequested?: () => void;
  options: StoreDistrictOption[];
  /** The packed district key, "" when nothing is selected. */
  value: string;
}

const StoreDistrictSelect = ({
  disabled = false,
  allDistrictOptions,
  emptyHint,
  isLoading = false,
  hasError = false,
  canCreate = false,
  onChange,
  onCreateRequested,
  options,
  value
}: StoreDistrictSelectProps) => {
  const { language, t } = useTranslation();

  // Memoised on purpose: `CustomizableSelect` writes state from an effect keyed on its `options`
  // prop, so handing it a fresh array every render is a render loop, not just wasted work.
  const selectOptions = useMemo(
    () => options.map(option => ({
      label: storeDistrictLabel(option, language),
      value: option.value
    })),
    [language, options]
  );

  // Judged against the UNFILTERED list, not against `options`. The two differ the moment a parent
  // is chosen: a stored district that still exists but sits outside the current parent filter is
  // not "gone from Area Management", and saying so would accuse the record of a data problem it
  // does not have.
  const allOptions = allDistrictOptions ?? options;
  const isMissing = !isLoading && !hasError && value !== "" && findStoreDistrictOption(allOptions, value) === undefined;

  // Nothing to pick from, and not because anything is wrong: the parent filter excluded every
  // district. It is still an empty control with no rows, so it says why - with its own message,
  // because "no district matches these parents" and "this district left Area" are different facts.
  const isEmptyAfterFilter = !isLoading && !hasError && options.length === 0 && emptyHint !== undefined;

  // No wrapper element around the select: the field row already owns the spacing, and an extra
  // element here would sit between the select and its field box for no gain.
  return (
    <>
      <CustomizableSelect
        multiple={false}
        disabled={disabled || isLoading}
        options={selectOptions}
        value={value}
        onChange={next => onChange(typeof next === "string" ? next : next[0] ?? "")}
      />

      {isLoading && (
        <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400" role="status">
          {t("crud.store.form.district_loading")}
        </p>
      )}

      {hasError && !isLoading && (
        // The list's own failure, not a field error: announced (`role="alert"`) because an empty
        // picker with no explanation reads as "there are no districts", but it does not block the
        // save - the record's stored Area ids still travel untouched.
        <p className="mt-1.5 text-xs text-error-500" role="alert">
          {t("crud.store.form.district_load_failed")}
        </p>
      )}

      {isEmptyAfterFilter && (
        <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400" role="status">
          {emptyHint}
        </p>
      )}

      {isMissing && (
        <p className="mt-1.5 text-xs text-error-500" role="alert">
          {t("crud.store.form.district_missing")}
          {": "}
          <span className="font-mono">{value}</span>
        </p>
      )}

      {/* The way out of every "not in the list" state, including the failed one: the admin can
          add the missing Area record without leaving the store form. Hidden while the list is
          still loading, because until it arrives "not there" is not a fact yet - and shown after
          a failed load, which is exactly when nobody can select anything and this is the only
          remaining action. */}
      {canCreate && onCreateRequested && !isLoading && (
        <button
          type="button"
          onClick={onCreateRequested}
          disabled={disabled}
          className="mt-1.5 text-xs font-medium text-brand-600 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-brand-400 dark:hover:text-brand-300"
        >
          {t("crud.store.form.area_create.action")}
        </button>
      )}
    </>
  );
};

export default StoreDistrictSelect;
