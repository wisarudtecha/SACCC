// src/cms/utils/storeListFilters.ts
/**
 * The CRM Store list's browser-side filters.
 *
 * Why these filters live here and not on the server: `GetListStore` returns no record count
 * and the list already fetches the whole filtered set once (see `ALL_RECORDS_LENGTH` in
 * `StoreView`), so filtering costs no request and cannot fail a query. `zone` and `storeFormat`
 * are NOT `ListDataInput` fields - sending one fails the entire list with `BAD_USER_INPUT` - so
 * they must never reach `useReadStoreQuery` (ruling R1, the rule that derives `apiQuery` by
 * picking only the API-safe keys).
 *
 * `active` is supported below but deliberately unused by the screen: it IS a real
 * `ListDataInput` field, so the server keeps filtering it. It appears here because
 * `false` is a filter value, not an absence of one, and that distinction belongs next to
 * the other filters rather than in a truthiness test at the call site.
 *
 * A district filter and a district label were removed from this module (rulings R20 and R23):
 * nothing called them, and resolving a district needs the org's Area tree - up to 20 000 rows -
 * which Task 5 deliberately keeps behind the store form being open. Until a surface needs it the
 * district is still findable: by decision D1 a store's own name IS its district's name, so the
 * `search` box already searches it. That surface will need `findStoreDistrictOption` from
 * `./storeDistrictOptions`, and the composite `${countryId}|${provId}|${distId}` key - a district
 * code is only unique inside its province - so build it here when it arrives.
 */
import type { Store } from "@/cms/types/store";

export interface StoreListFilterState {
  zone?: string;
  storeFormat?: string;
  /** `undefined` = do not filter; `false` = keep only inactive stores. */
  active?: boolean;
}

/**
 * A text filter means "do not filter" for `undefined`, `null` and `""`.
 *
 * The empty string is not theoretical: `View`'s select filter is a `CustomizableSelect`,
 * whose clear button calls `onChange("")`, so treating `""` as a value would leave a
 * cleared filter matching nothing at all.
 */
const hasText = (value: string | null | undefined): value is string =>
  typeof value === "string" && value !== "";

/**
 * Every store that matches all the given filters (AND). An absent filter is skipped; the
 * input array is returned unchanged when nothing is set, because that is the common case and
 * copying 10 000 rows to change nothing is pure cost.
 */
export const filterStores = (
  stores: Store[],
  filters: StoreListFilterState
): Store[] => {
  const zone = hasText(filters.zone) ? filters.zone : undefined;
  const storeFormat = hasText(filters.storeFormat) ? filters.storeFormat : undefined;
  // `typeof … === "boolean"`, never `Boolean(…)`: `active: false` is a filter, and a
  // truthiness check would silently return every store instead of the inactive ones.
  const active = typeof filters.active === "boolean" ? filters.active : undefined;

  if (zone === undefined && storeFormat === undefined && active === undefined) {
    return stores;
  }

  return stores.filter(store => {
    if (zone !== undefined && store.zone !== zone) {
      return false;
    }

    if (storeFormat !== undefined && store.storeFormat !== storeFormat) {
      return false;
    }

    if (active !== undefined && store.active !== active) {
      return false;
    }

    return true;
  });
};
