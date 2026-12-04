// src/cms/store/api/storeApi.ts
/**
 * Store Management API Endpoints
 * Store CRUD operations, etc.
 */
import { baseApiCrm } from "@/core/store/api/baseApi";
import type { ApiResponse } from "@/core/types";
import type {
  Store,
  StoreCreateInput,
  StoreImportFilePayload,
  StoreQueryParams,
  StoreUpdateData
} from "@/cms/types/store";
import {
  isStoreImportConfigured,
  STORE_IMPORT_ENDPOINT,
  STORE_IMPORT_FILE_FIELD
} from "@/cms/utils/storeImportContract";

export const storeApi = baseApiCrm.injectEndpoints({
  endpoints: builder => ({
    // POST api/v1/store
    // Body is plain JSON, not FormData: Store carries no attachment. The body is
    // `StoreCreateInput` - the BFF's own field names - which `toStoreCreateInput` builds; update
    // keeps `StoreUpdateData` until the backend confirms UpdateStore's shape.
    createStore: builder.mutation<ApiResponse<string>, StoreCreateInput>({
      query: data => ({
        url: "/store",
        method: "POST",
        body: data,
      }),
      invalidatesTags: ["Store"],
    }),

    // GET api/v1/store
    readStore: builder.query<ApiResponse<Store[]>, StoreQueryParams>({
      query: params => {
        const searchParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
          if (value !== undefined) {
            searchParams.append(key, String(value));
          }
        });
        return `/store?${searchParams.toString()}`;
      },
      providesTags: ["Store"],
    }),

    // PUT api/v1/store/{storeId}
    updateStore: builder.mutation<ApiResponse<unknown>, { storeId: string; data: StoreUpdateData }>({
      query: ({ storeId, data }) => ({
        url: `/store/${storeId}`,
        method: "PUT",
        body: data
      }),
      invalidatesTags: ["Store"],
    }),

    // DELETE api/v1/store/{storeId}
    deleteStore: builder.mutation<ApiResponse<void>, string>({
      query: storeId => ({
        url: `/store/${storeId}`,
        method: "DELETE"
      }),
      invalidatesTags: ["Store"],
    }),

    // POST api/v1/store/bulk_import - multipart/form-data
    //
    // The path, the multipart field name and the GraphQL operation all come from
    // @/cms/utils/storeImportContract, which is the single place that declares them
    // (the GraphQL map key has to be this exact url - see
    // store/api/graphql/storeQueries.ts, which imports the same constants).
    //
    // No Content-Type header on purpose: the browser sets the multipart boundary
    // itself, and setting the header by hand drops it, leaving the BFF unable to
    // parse the body.
    //
    // `invalidatesTags: ["Store"]` is what repopulates the list after an import: the
    // screen's useReadStoreQuery provides that tag, so no manual refetch is needed.
    importStoreFile: builder.mutation<ApiResponse<unknown>, StoreImportFilePayload>({
      query: ({ file }) => {
        if (!isStoreImportConfigured()) {
          throw new Error("The store import endpoint is not configured.");
        }

        const formData = new FormData();
        formData.append(STORE_IMPORT_FILE_FIELD, file);

        return {
          url: STORE_IMPORT_ENDPOINT,
          method: "POST",
          body: formData,
        };
      },
      invalidatesTags: ["Store"],
    }),
  }),
  // Vite HMR re-runs this module without a full page reload, which calls injectEndpoints a
  // second time. Without this, RTK Query keeps the definitions registered by the previous
  // run and an edit to a `query` silently has no effect until the page is reloaded.
  overrideExisting: import.meta.env.DEV,
});

export const {
  useReadStoreQuery,
  useCreateStoreMutation,
  useUpdateStoreMutation,
  useDeleteStoreMutation,
  useImportStoreFileMutation
} = storeApi;
