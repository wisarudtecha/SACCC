// src/cms/store/api/caseMessageApi.ts
/**
 * Message History — RTK Query endpoints (Inbox / Sent, strictly read-only).
 *
 * Four operations on the `CaseMessageHistory` root, all reads:
 *
 *   getCaseMessageInboundList     GET /case/message-inbound      -> GetCaseMessageInboundList
 *   getCaseMessageOutboundList    GET /case/message-outbound     -> GetCaseMessageOutboundList
 *   getCaseMessageInboundById     GET /case/message-inbound/:id  -> GetCaseMessageInboundById
 *   getCaseMessageOutboundById    GET /case/message-outbound/:id -> GetCaseMessageOutboundById
 *
 * The URLs are the keys of `GQL_CASE_MESSAGE_HISTORY`
 * (`src/cms/store/api/graphql/caseMessageHistoryQueries.ts`), registered in `GQL_MAP` ABOVE
 * `GQL_CASE` — see that file for why the order is load-bearing. With
 * `VITE_USE_GRAPHQL="true"` there is no REST fallback, so each key is checked against the real
 * schema by `scripts/validate-gql-map.mjs`.
 *
 * TWO THINGS CALLERS MUST NOT DO
 * ------------------------------
 * 1. Send `caseId: null`. Global context is `caseId: ""` — an empty string, and the mapping
 *    preserves it through the mapper's empty-value strip. `undefined` would drop the key.
 * 2. Send a username. There is none in `CaseMessageListInput`: the backend derives the
 *    authenticated user from the bearer token, and that is the whole point of the global
 *    Sent scope.
 *
 * NO CACHE TAGS, deliberately. This feature is read-only and nothing in the application
 * invalidates a message, so `providesTags` would add no refresh and would suggest one is
 * wired. If a write ever appears (it must not), the tag has to be registered in
 * `commonTagTypes` first — an unregistered tag is silently inert.
 *
 * The payload of every operation is the generic `JSON` scalar, so the types below stay
 * `unknown` and the shape is normalised in `src/cms/utils/caseMessageResponse.ts`.
 */
import { baseApi } from "@/core/store/api/baseApi";
import type { ApiResponse } from "@/core/types";
import type { CaseMessageListParams } from "@/cms/types/caseMessage";

export const caseMessageApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getCaseMessageInboundList: builder.query<ApiResponse<unknown>, CaseMessageListParams>({
      query: params => ({
        url: "/case/message-inbound",
        params
      })
    }),

    getCaseMessageOutboundList: builder.query<ApiResponse<unknown>, CaseMessageListParams>({
      query: params => ({
        url: "/case/message-outbound",
        params
      }),
      // The ONLY tag in this feature, and only on the Sent list: escalation email can now be sent
      // from a case (`sendCaseEscalationManual` in caseEscalationSendApi.ts invalidates it), and
      // the backend writes the outbound record itself. It also covers the folder switch - an
      // inactive query keeps serving its cached page, so without the invalidation a reader who
      // sent from the Inbox folder could see a Sent list without their message.
      providesTags: ["CaseMessage"]
    }),

    // `id` is the message UUID. The path param lands in `input.id` for `GetIdInput!`.
    getCaseMessageInboundById: builder.query<ApiResponse<unknown>, string>({
      query: id => `/case/message-inbound/${id}`
    }),

    getCaseMessageOutboundById: builder.query<ApiResponse<unknown>, string>({
      query: id => `/case/message-outbound/${id}`
    })
  }),
  // Vite HMR re-runs this module without a full page reload, which calls injectEndpoints a
  // second time; without this an edited `query` keeps the previously registered definition
  // until a hard reload.
  overrideExisting: import.meta.env.DEV
});

export const {
  useGetCaseMessageInboundListQuery,
  useGetCaseMessageOutboundListQuery,
  useGetCaseMessageInboundByIdQuery,
  useGetCaseMessageOutboundByIdQuery
} = caseMessageApi;
