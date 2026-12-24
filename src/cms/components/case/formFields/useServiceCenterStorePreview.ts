// src/cms/components/case/formFields/useServiceCenterStorePreview.ts
import { useMemo } from "react";
import type { Area } from "@/cms/store/api/area";
import { useReadStoreQuery } from "@/cms/store/api/storeApi";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  buildServiceCenterStoreQuery,
  resolveServiceCenterStorePreview,
  type StorePreviewResult
} from "./serviceCenterStorePreview";

const EMPTY_STORE_QUERY = { start: 0, length: 0 };

/**
 * Loads the active Store(s) for the selected Service Center.
 *
 * Only runs while an area is selected; RTK Query caches by the exact query args.
 * `currentData` is intentionally used instead of `data`: on a Service Center change,
 * `data` can still hold the previous area's stores until the new argument succeeds.
 */
export function useServiceCenterStorePreview(
  area: Area | null | undefined
): { result: StorePreviewResult } {
  const { language } = useTranslation();

  const countryId = area?.countryId ?? "";
  const provId = area?.provId ?? "";
  const distId = area?.distId ?? "";
  const areaIds = useMemo(
    () => ({ countryId, provId, distId }),
    [countryId, provId, distId]
  );
  const query = useMemo(() => buildServiceCenterStoreQuery(areaIds), [areaIds]);

  const { currentData, isError, error } = useReadStoreQuery(
    query ?? EMPTY_STORE_QUERY,
    { skip: !query }
  );

  const result = useMemo(
    () =>
      resolveServiceCenterStorePreview({
        area: areaIds,
        payload: currentData,
        isError,
        error,
        language
      }),
    [areaIds, currentData, isError, error, language]
  );

  return { result };
}
