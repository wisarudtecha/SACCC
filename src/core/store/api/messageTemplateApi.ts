// src/core/store/api/messageTemplateApi.ts
/**
 * Email Template (MessageTemplate root) CRUD.
 *
 * System Configuration -> Email Templates. Phase 0 manages reusable HTML email
 * bodies only: no subject, no placeholder definition, no escalation-level link.
 *
 * Mirrors caseResultApi.ts: same `baseApi` injection, same `{ id, data }` PATCH
 * convention, and a "MessageTemplate" cache tag so create/update/delete refresh
 * the visible list in place. The tag is registered in `commonTagTypes`
 * (src/core/store/api/baseApi.ts) - an unregistered tag is silently inert.
 *
 * GraphQL: the REST-shaped URLs below are the keys of GQL_MESSAGE_TEMPLATE
 * (src/core/store/api/graphql/messageTemplateQueries.ts), registered in
 * `GQL_MAP`. With `VITE_USE_GRAPHQL="true"` there is no REST fallback, so a
 * missing key would be a hard failure rather than a degrade.
 *
 * Business failures are not something the callers re-check: `hybridBaseQuery`
 * turns a conclusive `status: "-1"` envelope into an RTK error, so `.unwrap()`
 * rejects and `readMutationError` can surface the backend's own wording.
 */
import { baseApi } from "@/core/store/api/baseApi";
import type { ApiResponse } from "@/core/types";
import type {
  MessageTemplateCreateData,
  MessageTemplateListParams,
  MessageTemplateUpdateData,
} from "@/core/types/messageTemplate";

export const messageTemplateApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    // GET /message_templates?type=email&start=0&length=20
    getMessageTemplates: builder.query<ApiResponse<unknown>, MessageTemplateListParams>({
      query: params => ({
        url: "/message_templates",
        params,
      }),
      providesTags: ["MessageTemplate"],
    }),

    // GET /message_templates/{id}
    getMessageTemplateById: builder.query<ApiResponse<unknown>, string>({
      query: id => `/message_templates/${id}`,
      providesTags: ["MessageTemplate"],
    }),

    // POST /message_templates/add
    createMessageTemplate: builder.mutation<ApiResponse<unknown>, MessageTemplateCreateData>({
      query: data => ({
        url: "/message_templates/add",
        method: "POST",
        body: data,
      }),
      invalidatesTags: ["MessageTemplate"],
    }),

    // PATCH /message_templates/{id} - name/body/active only; the id travels in
    // the URL and is merged into `MessageTemplateUpdateInput` as a path param.
    updateMessageTemplate: builder.mutation<
      ApiResponse<unknown>,
      { id: string; data: MessageTemplateUpdateData }
    >({
      query: ({ id, data }) => ({
        url: `/message_templates/${id}`,
        method: "PATCH",
        body: data,
      }),
      invalidatesTags: ["MessageTemplate"],
    }),

    // DELETE /message_templates/{id} - the backend rejects a template that is
    // still referenced by email escalation; that rejection reaches the caller as
    // a rejected mutation, so the row is never removed optimistically.
    deleteMessageTemplate: builder.mutation<ApiResponse<unknown>, string>({
      query: id => ({
        url: `/message_templates/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["MessageTemplate"],
    }),
  }),
  // Vite HMR re-runs this module without a full page reload, which calls
  // injectEndpoints a second time; without this an edited `query` keeps the
  // previously registered definition until a hard reload.
  overrideExisting: import.meta.env.DEV,
});

export const {
  useGetMessageTemplatesQuery,
  useGetMessageTemplateByIdQuery,
  useCreateMessageTemplateMutation,
  useUpdateMessageTemplateMutation,
  useDeleteMessageTemplateMutation,
} = messageTemplateApi;
