// src/cms/store/api/caseEscalationApi.ts
/**
 * Case Escalation Management — RTK Query endpoints.
 *
 * Four operations, and no per-rule delete: `DeleteCaseEscalationRule` removes an
 * entire Configuration Group by `groupId`, while removing a single Level is a local
 * draft edit followed by `SaveCaseEscalationRule`, which replaces the whole group.
 *
 * The REST-shaped URLs below are the keys of `GQL_CASE_ESCALATION`
 * (`src/cms/store/api/graphql/caseEscalationQueries.ts`), registered in `GQL_MAP`.
 * With `VITE_USE_GRAPHQL="true"` there is no REST fallback, so each key is checked
 * against the real schema by `scripts/validate-gql-map.mjs`.
 *
 * The "CaseEscalation" cache tag is registered in `commonTagTypes`
 * (`src/core/store/api/baseApi.ts`) - a tag that is not registered there is silently
 * inert, so the list would not refresh after a save or a delete.
 *
 * Business failures are not re-checked by callers: `hybridBaseQuery` turns a
 * conclusive `status: "-1"` envelope into an RTK error, so `.unwrap()` rejects and
 * the caller can surface the backend's own wording.
 */
import { baseApi } from "@/core/store/api/baseApi";
import type { ApiResponse } from "@/core/types";
import type {
  CaseEscalationListParams,
  CaseEscalationSaveInput
} from "@/cms/types/caseEscalation";

export const caseEscalationApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    // GET /case_escalation_rules?typeId=&sTypeId=&start=0&length=n
    //
    // The screen calls this WITHOUT the pair, so it answers every configuration in the
    // organisation; the filters narrow that in the view rather than in the request
    // (`typeId`/`sTypeId` are optional in `CaseEscalationRuleListInput`).
    // Returns ONE ROW PER CONFIGURATION, so responses are grouped by `groupId` -
    // see `groupCaseEscalationRules`.
    getCaseEscalationRules: builder.query<ApiResponse<unknown>, CaseEscalationListParams>({
      query: params => ({
        url: "/case_escalation_rules",
        params
      }),
      providesTags: ["CaseEscalation"]
    }),

    // GET /case_escalation_rules/{groupId} - the whole group, every level.
    //
    // The path parameter is the GROUP UUID. This is what fills the editor, because
    // the list is paginated and a group with more levels than one page would
    // otherwise be edited from a partial read.
    getCaseEscalationRulesByGroupId: builder.query<ApiResponse<unknown>, string>({
      query: groupId => `/case_escalation_rules/${groupId}`,
      providesTags: ["CaseEscalation"]
    }),

    // POST /case_escalation_rules/save
    //
    // Create and update are the same call: the backend identifies the group by
    // `typeId + sTypeId`, and the submitted `levels` array replaces the stored one
    // entirely. There is deliberately no separate update endpoint here.
    saveCaseEscalationRule: builder.mutation<ApiResponse<unknown>, CaseEscalationSaveInput>({
      query: data => ({
        url: "/case_escalation_rules/save",
        method: "POST",
        body: data
      }),
      invalidatesTags: ["CaseEscalation"]
    }),

    // DELETE /case_escalation_rules/{groupId} - the ENTIRE group.
    //
    // Never called to remove a single level, and never called optimistically: the
    // group leaves the list only after the server confirms, via the invalidated tag.
    deleteCaseEscalationRule: builder.mutation<ApiResponse<unknown>, string>({
      query: groupId => ({
        url: `/case_escalation_rules/${groupId}`,
        method: "DELETE"
      }),
      invalidatesTags: ["CaseEscalation"]
    })
  }),
  // Vite HMR re-runs this module without a full page reload, which calls
  // injectEndpoints a second time; without this an edited `query` keeps the
  // previously registered definition until a hard reload.
  overrideExisting: import.meta.env.DEV
});

export const {
  useGetCaseEscalationRulesQuery,
  // The list is PAGINATED and returns one row per level, so the screen walks it page by
  // page with the lazy form instead of reading a single response.
  useLazyGetCaseEscalationRulesQuery,
  useGetCaseEscalationRulesByGroupIdQuery,
  useSaveCaseEscalationRuleMutation,
  useDeleteCaseEscalationRuleMutation
} = caseEscalationApi;
