// src/cms/utils/storeDistrictOptions.ts
/**
 * The org's Area Management hierarchy as one flat list of Store options.
 *
 * For this tenant the hierarchy's names do not mean what they say: the country
 * level holds the REGION (`Hyper SOUTH`), the province level holds the province
 * (`BANGKOK`), and the district level holds the STORE's own name
 * (`HYPERMARKET_SEACON`). Labels therefore read district-province-country, e.g.
 * "HYPERMARKET_SEACON-BANGKOK-Hyper SOUTH".
 *
 * Pure and React-free on purpose: the Store form wraps this in
 * `useStoreDistrictOptions`, and the tests read it directly.
 */
import type { AreaCountryTree } from "@/cms/types/area";

export interface StoreDistrictOption {
  /**
   * `${countryId}|${provId}|${distId}` - never the bare `distId`. A district code
   * is only unique within its province - AreaDistrictCreateData carries all three
   * ids for that reason - so two provinces may each hold their own "SEACON".
   */
  value: string;
  /** `${district.en}-${province.en}-${country.en}` */
  labelEn: string;
  labelTh: string;
  countryId: string;
  provId: string;
  distId: string;
  districtEn: string;
  districtTh: string;
  postcode?: string | null;
}

/**
 * Every active district in the trees, ordered as a searchable single-select list.
 *
 * Order follows the tree the API returned - countries, then their provinces, then
 * their districts. Deliberately unsorted: the Area hierarchy's own order is the
 * business's ordering, and sorting by label would scramble it.
 *
 * A node is skipped only when it is explicitly `active: false`. An absent flag is
 * treated as active, so a payload that omits the field cannot empty the select -
 * a blank dropdown reads as a broken screen, an extra row does not.
 *
 * Labels join the source values with a plain `-`, untrimmed and unescaped. These
 * names are authored in Area Management and must appear here exactly as stored.
 */
export const buildStoreDistrictOptions = (trees: AreaCountryTree[]): StoreDistrictOption[] => {
  const options: StoreDistrictOption[] = [];

  for (const country of trees) {
    if (country.active === false) {
      continue;
    }

    for (const province of country.provinces || []) {
      if (province.active === false) {
        continue;
      }

      for (const district of province.districts || []) {
        if (district.active === false) {
          continue;
        }

        options.push({
          value: `${country.countryId}|${province.provId}|${district.distId}`,
          labelEn: `${district.en}-${province.en}-${country.en}`,
          labelTh: `${district.th}-${province.th}-${country.th}`,
          countryId: country.countryId,
          provId: province.provId,
          distId: district.distId,
          districtEn: district.en,
          districtTh: district.th,
          postcode: district.postcode
        });
      }
    }
  }

  return options;
};

/**
 * The option a stored value points at, or undefined when the Store's Area record
 * has left the hierarchy (deleted, renamed, deactivated since it was saved).
 *
 * Callers render their own "not found in Area" state. A blank label or a throw
 * would hide a real data problem behind an innocent-looking empty row.
 */
export const findStoreDistrictOption = (
  options: StoreDistrictOption[],
  value?: string
): StoreDistrictOption | undefined => {
  if (!value) {
    return undefined;
  }

  return options.find(option => option.value === value);
};
