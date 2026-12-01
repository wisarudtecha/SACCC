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
  type StoreDistrictOption
} from "@/cms/utils/storeDistrictOptions";

interface StoreDistrictSelectProps {
  disabled?: boolean;
  /** The Area tree is still being fetched - not the same thing as "this district is gone". */
  isLoading?: boolean;
  /** The Area fetch failed, so nothing can be concluded about the stored district either. */
  hasError?: boolean;
  onChange: (value: string) => void;
  options: StoreDistrictOption[];
  /** The packed district key, "" when nothing is selected. */
  value: string;
}

const StoreDistrictSelect = ({
  disabled = false,
  isLoading = false,
  hasError = false,
  onChange,
  options,
  value
}: StoreDistrictSelectProps) => {
  const { language, t } = useTranslation();

  // Memoised on purpose: `CustomizableSelect` writes state from an effect keyed on its `options`
  // prop, so handing it a fresh array every render is a render loop, not just wasted work.
  const selectOptions = useMemo(
    () => options.map(option => ({
      label: language === "th" ? option.labelTh : option.labelEn,
      value: option.value
    })),
    [language, options]
  );

  // Only a list that has actually arrived can say a stored district is no longer in Area
  // Management. While it is loading (or after the fetch failed) the absence of an option means
  // nothing, and announcing it would accuse the record of a data problem it does not have.
  const isMissing = !isLoading && !hasError && value !== "" && findStoreDistrictOption(options, value) === undefined;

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

      {isMissing && (
        <p className="mt-1.5 text-xs text-error-500" role="alert">
          {t("crud.store.form.district_missing")}
          {": "}
          <span className="font-mono">{value}</span>
        </p>
      )}
    </>
  );
};

export default StoreDistrictSelect;
