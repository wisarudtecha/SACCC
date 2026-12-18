// src/cms/store/api/caseEscalationSendApi.ts
/**
 * Sending escalation email from a case: one preview read and one manual send.
 *
 *   getCaseEscalationPreview     GET  /case/caseId/:caseId/escalation-preview -> GetCaseEscalationPreview
 *   sendCaseEscalationManual     POST /case/escalation-manual                -> SendCaseEscalationManual
 *
 * The URLs are the keys of `GQL_CASE_ESCALATION_SEND`
 * (`src/cms/store/api/graphql/caseEscalationSendQueries.ts`), registered in `GQL_MAP` ABOVE
 * `GQL_CASE` — see that file for why the order is load-bearing. With `VITE_USE_GRAPHQL="true"`
 * there is no REST fallback, so both keys are checked against the real schema by
 * `scripts/validate-gql-map.mjs`.
 *
 * WHY THE SEND INVALIDATES `CaseMessage`
 * --------------------------------------
 * The backend writes the outbound history record itself, and the mutation response may not return
 * an id (unconfirmed), so the Sent list is the only reliable way to see what was sent. The
 * `CaseMessage` tag is provided by `getCaseMessageOutboundList`, so invalidating it refetches that
 * list where it is mounted AND drops its cache entry where it is not — which matters because a
 * `skip`ped query keeps serving its cached page for `keepUnusedDataFor` after the reader switches
 * folder. The tag is registered in `commonTagTypes`; an unregistered tag is silently inert.
 *
 * There is no Send All, no batch input and no retry endpoint here, by design: each call is one
 * email, and the caller decides when to make it.
 */
import { baseApi } from "@/core/store/api/baseApi";
import type { ApiResponse } from "@/core/types";
import type { SendCaseEscalationInput } from "@/cms/types/caseEscalationSend";

export const caseEscalationSendApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    // The path parameter is named `caseId` because the mapper uses it as the GraphQL input field
    // name (`CaseEscalationPreviewInput.caseId`). One request returns the whole collection.
    getCaseEscalationPreview: builder.query<ApiResponse<unknown>, string>({
      query: caseId => `/case/caseId/${caseId}/escalation-preview`
    }),

    // One email per request. `unwrap()` rejects on a conclusive business failure (the hybrid base
    // query converts those), and the caller must still read the envelope for the HTTP-style
    // failures that arrive as a fulfilled 200 (see `readSendOutcome`).
    sendCaseEscalationManual: builder.mutation<ApiResponse<unknown>, SendCaseEscalationInput>({
      query: input => ({
        url: "/case/escalation-manual",
        method: "POST",
        body: input
      }),
      invalidatesTags: ["CaseMessage"]
    })
  }),
  // Vite HMR re-runs this module without a full page reload, which calls injectEndpoints a second
  // time; without this an edited `query` keeps the previously registered definition until a hard
  // reload.
  overrideExisting: import.meta.env.DEV
});

export const { useGetCaseEscalationPreviewQuery, useSendCaseEscalationManualMutation } =
  caseEscalationSendApi;
