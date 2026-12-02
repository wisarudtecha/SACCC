// src/cms/utils/storeDistrictOptions.ts
/**
 * The org's Area Management hierarchy as one flat list of Store options.
 *
 * For this tenant the hierarchy's names do not mean what they say: the country
 * level holds the REGION (`Hyper SOUTH`), the province level holds the province
 * (`BANGKOK`), and the district level holds the STORE's own name
 * (`HYPERMARKET_SEACON`).
 *
 * Each level is now chosen in its own control, so the label of a district is the
 * district's OWN name - it no longer carries the province and the country with it.
 * The parents are still part of the option (`countryId`/`provId`) because they are
 * what the two parent pickers filter by and what they are re-selected from when a
 * district is chosen.
 *
 * Pure and React-free on purpose: the Store form wraps this in
 * `useStoreDistrictOptions`, and the tests read it directly.
 */
import type { AreaCountryTree } from "@/cms/types/area";

/**
 * The option value of one district: `${countryId}|${provId}|${distId}`, never the bare `distId`.
 *
 * A district code is only unique within its province - `AreaDistrictCreateData` carries all three
 * ids for that reason - so two provinces may each hold their own "SEACON".
 *
 * Exported because the form has to name the same key from OUTSIDE this builder: after the inline
 * create dialog adds a district, the stored district has to be selected by exactly this string.
 * A second hand-written template is how the two would drift.
 */
export const storeDistrictValue = (countryId: string, provId: string, distId: string): string =>
  `${countryId}|${provId}|${distId}`;

export interface StoreDistrictOption {
  /** `storeDistrictValue(countryId, provId, distId)`. */
  value: string;
  countryId: string;
  provId: string;
  distId: string;
  /** The district's own names - the province and the country are NOT part of them. */
  districtEn: string;
  districtTh: string;
  postcode?: string | null;
}

/** The two levels above a district, as the store form's parent pickers hold them. */
export interface StoreDistrictParents {
  countryId?: string;
  provId?: string;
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
 * The names are carried exactly as authored in Area Management: untrimmed, unescaped.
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
          value: storeDistrictValue(country.countryId, province.provId, district.distId),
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

/**
 * The one option carrying this district code, or undefined when none - or more than one - does.
 *
 * Used to repair a record whose stored parents disagree with Area Management (a province was
 * reassigned since the store was saved): the district code is all the two have in common, and the
 * option is the only thing that can say which province it belongs to now.
 *
 * Ambiguity is deliberately NOT repaired. This tenant's district codes repeat across provinces,
 * so a code that matches two options cannot identify either of them, and picking one would point
 * the store at a different province's store while looking like a successful repair.
 */
export const findUniqueDistrictOption = (
  options: StoreDistrictOption[],
  distId: string
): StoreDistrictOption | undefined => {
  if (distId === "") {
    return undefined;
  }

  const matches = options.filter(option => option.distId === distId);

  return matches.length === 1 ? matches[0] : undefined;
};

/**
 * The text a district control shows: the district's OWN name in the active language.
 *
 * The province and the country are deliberately absent - each is chosen in its own
 * control, so repeating them on every row was three levels of noise for one word.
 *
 * A blank name resolves to the OTHER language rather than to an empty row, and then to
 * the district's code: this tenant's Area data has districts with no Thai name, and a
 * row that renders as nothing is indistinguishable from a missing record. The value is
 * returned untrimmed - these names are authored in Area Management and must appear
 * exactly as stored.
 */
export const storeDistrictLabel = (option: StoreDistrictOption, language: string): string => {
  const isThai = language === "th";
  const primary = (isThai ? option.districtTh : option.districtEn) ?? "";
  const secondary = (isThai ? option.districtEn : option.districtTh) ?? "";

  if (primary.trim() !== "") {
    return primary;
  }

  if (secondary.trim() !== "") {
    return secondary;
  }

  return option.distId;
};

/**
 * The districts inside the parents currently chosen.
 *
 * An empty parent means "not filtered", never "matches nothing": the child may be
 * searched on its own (every district in the org), or scoped by a country, or by a
 * province - which is why the two conditions are independent rather than nested.
 */
export const filterStoreDistrictOptions = (
  options: StoreDistrictOption[],
  parents: StoreDistrictParents
): StoreDistrictOption[] => {
  const countryId = parents.countryId ?? "";
  const provId = parents.provId ?? "";

  if (countryId === "" && provId === "") {
    return options;
  }

  return options.filter(option =>
    (countryId === "" || option.countryId === countryId)
    && (provId === "" || option.provId === provId)
  );
};

/**
 * The two parents a packed district value points at.
 *
 * Used to restore the parent pickers from a stored value without re-deriving them from
 * the option list (which may not have arrived yet). A value that is empty or is not in
 * the `${countryId}|${provId}|${distId}` shape has no parents to return - `null`, not a
 * partial object, so a caller cannot mistake half a key for a whole one.
 */
export const districtParents = (value: string): { countryId: string; provId: string } | null => {
  const parts = value.split("|");

  if (parts.length !== 3) {
    return null;
  }

  const [countryId, provId, distId] = parts;

  return countryId !== "" && provId !== "" && distId !== ""
    ? { countryId, provId }
    : null;
};
