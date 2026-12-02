// src/cms/utils/storeAreaOptions.ts
/**
 * Country and province option lists for the Store form's inline Area create dialog.
 *
 * The Store form's district picker already reads the org's Area hierarchy through
 * `buildStoreDistrictOptions`; creating a province or a country needs the two levels ABOVE a
 * district, and it must present them the same way the rest of the screen does. Pure and
 * React-free on purpose, exactly like `storeDistrictOptions`, so the tests can read it directly
 * and no rendering SDK is pulled in with it.
 */
import type { AreaCountryTree } from "@/cms/types/area";

/** One option of a country or province picker. `value` is the business code, not the row id. */
export interface StoreAreaOption {
  /** `countryId` for a country option, `provId` for a province option. */
  value: string;
  label: string;
  /**
   * The country the option belongs to - its own code for a country option, the parent's for a
   * province option. The district form scopes its province picker by this, because a `provId` is
   * only unique within its country.
   */
  countryId: string;
}

/**
 * `EN (TH)` / `TH (EN)`, with the empty side left out.
 *
 * Area Management composes the same label with `language === "th" && a || b`, which renders a
 * bare " (EN)" whenever the Thai name is blank - and this tenant's Area data has districts with
 * no Thai name at all. A create dialog is where that would be most misleading, so the missing
 * half is dropped here instead of being rendered as an empty parenthesis.
 */
const composeAreaLabel = (primary: string, secondary: string): string => {
  const first = primary.trim();
  const second = secondary.trim();

  if (first === "") {
    return second;
  }

  if (second === "") {
    return first;
  }

  return `${first} (${second})`;
};

const toLabel = (language: string, en: string, th: string): string =>
  language === "th" ? composeAreaLabel(th, en) : composeAreaLabel(en, th);

/**
 * Every active country in the trees, as a picker list.
 *
 * Only `active === false` is skipped: an absent flag means active everywhere else in this
 * feature (`buildStoreDistrictOptions` makes the same choice), and a payload that omits the
 * field must not empty the picker.
 */
export const buildStoreCountryOptions = (
  trees: AreaCountryTree[],
  language: string
): StoreAreaOption[] =>
  trees
    .filter(country => country.active !== false)
    .map(country => ({
      value: country.countryId,
      label: toLabel(language, country.en, country.th),
      countryId: country.countryId
    }));

/** Every active province, each carrying the country it belongs to so a picker can scope them. */
export const buildStoreProvinceOptions = (
  trees: AreaCountryTree[],
  language: string
): StoreAreaOption[] =>
  trees
    .filter(country => country.active !== false)
    .flatMap(country =>
      (country.provinces || [])
        .filter(province => province.active !== false)
        .map(province => ({
          value: province.provId,
          label: toLabel(language, province.en, province.th),
          countryId: country.countryId
        }))
    );
