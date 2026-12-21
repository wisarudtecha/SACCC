// src/core/store/api/emailIntegrationApi.ts
/**
 * Email (SMTP) integration endpoints - the mail server behind Case Escalation notifications.
 *
 * The BFF exposes the organization's mail integration as a single resource, NOT as a key in the
 * `org.config.properties` document the Organization Settings page saves:
 *
 *   GET  /organization/integrations/email      -> ConfigProperty.GetEmailIntegration
 *   PUT  /organization/integrations/email      -> ConfigProperty.SetEmailIntegration
 *   POST /organization/integrations/email/test -> ConfigProperty.TestEmailIntegration
 *
 * The root is `ConfigProperty` (staging has no `OrganizationIntegration` root; verified
 * 2026-12-21). That is why the settings section built on these hooks is `editable: false` in
 * `settings/OrganizationSettingsManagement.tsx`: the page-level Save replaces the whole settings
 * document, and mail credentials must never travel in it.
 *
 * `GetEmailIntegration` takes no input — the BFF scopes the record by the caller's token. The
 * `orgId` argument below is a CACHE-KEY SALT only: RTK Query keys an entry by the whole argument
 * object, so without it one tenant's configuration could be served to another after a switch
 * without a full page reload.
 *
 * GraphQL mapping: `src/core/store/api/graphql/emailIntegrationQueries.ts`, registered in
 * `GQL_MAP`. There is no REST fallback when `VITE_USE_GRAPHQL="true"`, so the two entries must
 * stay exactly in step with the BFF's operation and input type names.
 */
import { baseApi } from "@/core/store/api/baseApi";
import type { ApiResponse } from "@/core/types";
import type { EmailIntegrationInput } from "@/core/types/emailIntegration";

export interface EmailIntegrationQueryArgs {
  /** Cache-key salt only - see the header note. */
  orgId: string;
}

export const emailIntegrationApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    // GET /organization/integrations/email
    //
    // A tenant that has never configured a mail server answers with `data: null` (or a failure
    // envelope), which the caller must be able to tell apart from "configured but unreadable" —
    // see `useEmailIntegration`'s load state.
    getEmailIntegration: builder.query<ApiResponse<unknown>, EmailIntegrationQueryArgs>({
      query: () => "/organization/integrations/email",
      providesTags: ["EmailIntegration"],
    }),

    // PUT /organization/integrations/email
    //
    // The body IS the `EmailIntegrationInput` — `buildGraphQLQuery` passes it through as
    // `variables.input`, so a wrapper object here would arrive as a field the input type does not
    // define. `password` is present only when the admin typed one (see
    // `encodeEmailIntegrationInput`).
    setEmailIntegration: builder.mutation<ApiResponse<unknown>, EmailIntegrationInput>({
      query: input => ({
        url: "/organization/integrations/email",
        method: "PUT",
        body: input,
      }),
      invalidatesTags: ["EmailIntegration"],
    }),

    // POST /organization/integrations/email/test
    //
    // Connectivity check only — sends the draft (with the typed password, because the input
    // requires `password: String!`) and persists nothing, so it deliberately invalidates no tag.
    // The envelope answers `status: "0", msg: "Success"` even when the SMTP probe failed; the
    // verdict lives in `data.smtp.ok` / `data.imap.ok` — read it with
    // `decodeEmailIntegrationTestResult` (`@/core/utils/emailIntegration`), never from `status`.
    testEmailIntegration: builder.mutation<ApiResponse<unknown>, EmailIntegrationInput>({
      query: input => ({
        url: "/organization/integrations/email/test",
        method: "POST",
        body: input,
      }),
    }),
  }),
  // Vite HMR re-runs this module without a full page reload, which calls `injectEndpoints` a
  // second time. Without this, RTK Query keeps the definitions registered by the previous run and
  // an edit to a `query` silently has no effect until the page is reloaded.
  overrideExisting: import.meta.env.DEV,
});

export const {
  useGetEmailIntegrationQuery,
  useSetEmailIntegrationMutation,
  useTestEmailIntegrationMutation,
} = emailIntegrationApi;
