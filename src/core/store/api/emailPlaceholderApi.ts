// src/core/store/api/emailPlaceholderApi.ts
/**
 * Email placeholder variables (Global Variable root, `GetPlaceholders`).
 *
 * ONE operation, on purpose: this phase reads the placeholder definitions the
 * backend owns. Global Variable create/read-by-id/update/delete belong to Global
 * Variable Management and are NOT implemented here — do not add them to this
 * slice just because the BFF exposes them.
 *
 * Mirrors messageTemplateApi.ts: same `baseApi` injection, and a "GlobalVariable"
 * cache tag (registered in `commonTagTypes`, src/core/store/api/baseApi.ts) so a
 * future writer can refresh this read. The tag is provided here even though this
 * phase has no mutation, because a tag that is not registered is silently inert
 * and the next phase would otherwise invalidate nothing.
 *
 * GraphQL: `/global_variable/placeholders` is the key of
 * GQL_EMAIL_PLACEHOLDER (src/core/store/api/graphql/emailPlaceholderQueries.ts),
 * registered in `GQL_MAP`. With `VITE_USE_GRAPHQL="true"` there is no REST
 * fallback, so a missing key is a hard failure rather than a degrade.
 *
 * A conclusive business failure (`status: "-1"`) is already an RTK rejection
 * here — `hybridBaseQuery` converts it — so the hook's `isError` is authoritative
 * and callers do not re-check the envelope.
 */
import { baseApi } from "@/core/store/api/baseApi";
import type { ApiResponse } from "@/core/types";

export const emailPlaceholderApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    // GET /global_variable/placeholders - no parameters: the operation returns
    // every placeholder variable the backend defines.
    getEmailPlaceholders: builder.query<ApiResponse<unknown>, void>({
      query: () => "/global_variable/placeholders",
      providesTags: ["GlobalVariable"],
    }),
  }),
  // Vite HMR re-runs this module without a full page reload, which calls
  // injectEndpoints a second time; without this an edited `query` keeps the
  // previously registered definition until a hard reload.
  overrideExisting: import.meta.env.DEV,
});

export const {
  useGetEmailPlaceholdersQuery,
} = emailPlaceholderApi;
