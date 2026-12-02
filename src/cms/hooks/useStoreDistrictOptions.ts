// src/cms/hooks/useStoreDistrictOptions.ts
/**
 * The Store form's District options, read from the org's Area Management tree.
 *
 * A thin wrapper on purpose: joining the hierarchy, dropping inactive nodes and
 * composing the labels all live in `buildStoreDistrictOptions`, so the pure path
 * stays testable without React. `useOrgAreaTrees` already fetches countries,
 * provinces and districts and joins them client-side - reuse it rather than
 * adding a second set of area queries.
 */
import { useMemo } from "react";
import { useOrgAreaTrees } from "@/cms/hooks/useOrgAreaTrees";
import { buildStoreDistrictOptions, type StoreDistrictOption } from "@/cms/utils/storeDistrictOptions";
import type { AreaCountryTree } from "@/cms/types/area";

interface UseStoreDistrictOptionsResult {
  options: StoreDistrictOption[];
  /**
   * The same hierarchy, nested. The district picker needs only the flat list, but the inline Area
   * create dialog needs the two levels above a district (to choose a province, and to offer
   * creating one), and re-fetching them there would be a second set of identical requests.
   */
  trees: AreaCountryTree[];
  isLoading: boolean;
  /**
   * One of the Area list reads failed. Threaded through on purpose: an empty `options` while the
   * fetch is in flight and an empty `options` after it failed look identical to the form, and the
   * form must not read either one as "this store's district has left Area Management".
   */
  isError: boolean;
}

export const useStoreDistrictOptions = (): UseStoreDistrictOptionsResult => {
  const { trees, isLoading, isError } = useOrgAreaTrees();

  // `trees` is memoised in useOrgAreaTrees and only changes identity when one of
  // the three payloads changes, so keying the build on it (and not on a fresh
  // array per render) is what keeps the option list stable across renders.
  const options = useMemo(() => buildStoreDistrictOptions(trees), [trees]);

  return { options, trees, isLoading, isError };
};
