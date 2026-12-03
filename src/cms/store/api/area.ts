import { AreaResponse, Province, District, Subdistrict } from "@/cms/types/area";
import type {
    CountryCreateData, CountryUpdateData,
    AreaProvinceCreateData, AreaProvinceUpdateData,
    AreaDistrictCreateData, AreaDistrictUpdateData,
    Country, AreaProvince, AreaDistrict,
    OrgCountryTree
} from "@/cms/types/area";
import { PaginationParams } from "@/cms/types/dispatch";
import type { AreaImportFilePayload } from "@/cms/types/areaImport";
import {
    AREA_IMPORT_ENDPOINT,
    AREA_IMPORT_FILE_FIELD,
    isAreaImportConfigured
} from "@/cms/utils/areaImportContract";
import { baseApi, baseWelcomeCrmApi } from "@/core/store/api/baseApi";
import { ApiResponse } from "@/core/types";

// The Area import wire contract - the endpoint path, the multipart field name and
// the GraphQL operation/input type - is declared once in
// @/cms/utils/areaImportContract, because the GraphQL map key must be the exact
// same string as this endpoint's url. Fill the values in there; nothing in this
// file needs to change for the import to start working.
export { isAreaImportConfigured };


export interface Area {
    id: string;
    orgId: string;
    countryId: string;
    provId: string;
    distId: string;
    districtEn: string;
    districtTh: string;
    districtActive: boolean;
    provinceEn: string;
    provinceTh: string;
    provinceActive: boolean;
    countryEn: string;
    countryTh: string;
    countryActive: boolean;
}

export const mergeArea = (data: Area, language: string) => {
    if (language === "th") {
        return `${data.countryTh ? `${data.countryTh}` : ""}` +
            `${data.provinceTh ? `-${data.provinceTh}` : ""}` +
            `${data.districtTh ? `-${data.districtTh}` : ""}`
    } else {
        return `${data.countryEn ? `${data.countryEn}` : ""}` +
            `${data.provinceEn ? `-${data.provinceEn}` : ""}` +
            `${data.districtEn ? `-${data.districtEn}` : ""}`
    }
}

export const areaApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({

        getArea: builder.query<ApiResponse<Area[]>, null>({
            query: () => ({
                url: "/area/country_province_districts",
            }),
            providesTags: ["Area"],
        }),

        // ===================================================================
        // Country / Province / District lists (dedicated per-level endpoints,
        // each returns records carrying their own real numeric `id`)
        // ===================================================================

        // GET api/v1/area/countries
        getCountries: builder.query<ApiResponse<Country[]>, PaginationParams>({
            query: (params) => ({
                url: "/area/countries",
                params,
            }),
            providesTags: ["Area"],
        }),

        // GET api/v1/area/provinces
        getProvinces: builder.query<ApiResponse<AreaProvince[]>, PaginationParams & { countryId?: string }>({
            query: (params) => ({
                url: "/area/provinces",
                params,
            }),
            providesTags: ["Area"],
        }),

        // GET api/v1/area/districts
        getDistricts: builder.query<ApiResponse<AreaDistrict[]>, PaginationParams & { countryId?: string; provId?: string }>({
            query: (params) => ({
                url: "/area/districts",
                params,
            }),
            providesTags: ["Area"],
        }),

        // ===================================================================
        // Single records
        // ===================================================================
        // The authoritative read for one row. The org tree carries the same data
        // but is a server-side cache, so prefer these wherever a stale record
        // would be written back.

        // GET api/v1/area/countries/{id}
        getCountryById: builder.query<ApiResponse<Country>, string | number>({
            query: id => ({
                url: `/area/countries/${id}`,
            }),
            providesTags: ["Area"],
        }),

        // GET api/v1/area/provinces/{id}
        getProvinceById: builder.query<ApiResponse<AreaProvince>, string | number>({
            query: id => ({
                url: `/area/provinces/${id}`,
            }),
            providesTags: ["Area"],
        }),

        // GET api/v1/area/districts/{id}
        getDistrictById: builder.query<ApiResponse<AreaDistrict>, string | number>({
            query: id => ({
                url: `/area/districts/${id}`,
            }),
            providesTags: ["Area"],
        }),

        // ===================================================================
        // Country
        // ===================================================================

        // POST api/v1/countries/add
        createCountry: builder.mutation<ApiResponse<Area>, CountryCreateData>({
            query: data => ({
                url: "/countries/add",
                method: "POST",
                body: data,
            }),
            invalidatesTags: ["Area"],
        }),

        // PATCH api/v1/countries/{id}
        updateCountry: builder.mutation<ApiResponse<Area>, { id: string; data: CountryUpdateData }>({
            query: ({ id, data }) => ({
                url: `/countries/${id}`,
                method: "PATCH",
                body: data
            }),
            invalidatesTags: ["Area"],
        }),

        // DELETE api/v1/countries/{id}
        deleteCountry: builder.mutation<ApiResponse<void>, string | number>({
            query: id => ({
                url: `/countries/${id}`,
                method: "DELETE"
            }),
            invalidatesTags: ["Area"],
        }),

        // ===================================================================
        // Province
        // ===================================================================

        // POST api/v1/provinces/add
        createProvince: builder.mutation<ApiResponse<Area>, AreaProvinceCreateData>({
            query: data => ({
                url: "/provinces/add",
                method: "POST",
                body: data,
            }),
            invalidatesTags: ["Area"],
        }),

        // PATCH api/v1/provinces/{id}
        updateProvince: builder.mutation<ApiResponse<Area>, { id: string; data: AreaProvinceUpdateData }>({
            query: ({ id, data }) => ({
                url: `/provinces/${id}`,
                method: "PATCH",
                body: data
            }),
            invalidatesTags: ["Area"],
        }),

        // DELETE api/v1/provinces/{id}
        deleteProvince: builder.mutation<ApiResponse<void>, string | number>({
            query: id => ({
                url: `/provinces/${id}`,
                method: "DELETE"
            }),
            invalidatesTags: ["Area"],
        }),

        // ===================================================================
        // District
        // ===================================================================

        // POST api/v1/districts/add
        createDistrict: builder.mutation<ApiResponse<Area>, AreaDistrictCreateData>({
            query: data => ({
                url: "/districts/add",
                method: "POST",
                body: data,
            }),
            invalidatesTags: ["Area"],
        }),

        // PATCH api/v1/districts/{id}
        updateDistrict: builder.mutation<ApiResponse<Area>, { id: string; data: AreaDistrictUpdateData }>({
            query: ({ id, data }) => ({
                url: `/districts/${id}`,
                method: "PATCH",
                body: data
            }),
            invalidatesTags: ["Area"],
        }),

        // DELETE api/v1/districts/{id}
        deleteDistrict: builder.mutation<ApiResponse<void>, string | number>({
            query: id => ({
                url: `/districts/${id}`,
                method: "DELETE"
            }),
            invalidatesTags: ["Area"],
        }),

        // ===================================================================
        // File import
        // ===================================================================

        // POST {AREA_IMPORT_ENDPOINT} - multipart/form-data
        //
        // The path, the multipart field name and the GraphQL operation all come
        // from @/cms/utils/areaImportContract, which is the single place to fill
        // them in. While the path or the field name is empty,
        // isAreaImportConfigured() is false and the dialog refuses to upload rather
        // than POSTing to the bare base url.
        //
        // GraphQL: the mapping is store/api/graphql/areaImportQueries.ts
        // (registered in core/utils/gqlMapper.ts). It stays out of GQL_MAP until
        // the contract names are filled in, so an environment with
        // VITE_USE_GRAPHQL="true" reports the same "No GraphQL mapping found"
        // error any unmapped url produces instead of sending a malformed document.
        //
        // Summary counts: AREA_IMPORT_SUMMARY_FIELDS in @/cms/utils/areaImportResponse.
        importAreaFile: builder.mutation<ApiResponse<unknown>, AreaImportFilePayload>({
            query: ({ file }) => {
                if (!isAreaImportConfigured()) {
                    throw new Error("The area import endpoint is not configured.");
                }

                const formData = new FormData();
                // No Content-Type header on purpose: the browser sets the multipart
                // boundary itself, and setting the header by hand drops it.
                formData.append(AREA_IMPORT_FILE_FIELD, file);

                return {
                    url: AREA_IMPORT_ENDPOINT,
                    method: "POST",
                    body: formData,
                };
            },
            invalidatesTags: ["Area"],
        }),

        // ===================================================================
        // Org country tree
        // ===================================================================
        // Both of these sit under the /area/ REST path but resolve to the
        // AreaTemplate GraphQL root, not Area - see GQL_AREA in
        // store/api/graphql/areaQueries.ts. That is the BFF's shape, not a typo.

        // GET api/v1/area/countries/{id}/tree
        // The cached country -> provinces -> districts tree for this org, built
        // without DB joins. It is a *cache*: the country/province/district
        // mutations above do not refresh it, so call generateOrgCountryTree
        // after editing or this keeps serving the pre-edit shape.
        getOrgCountryTree: builder.query<ApiResponse<OrgCountryTree>, string | number>({
            query: id => ({
                url: `/area/countries/${id}/tree`,
            }),
            providesTags: ["Area"],
        }),

        // POST api/v1/area/countries/{id}/generate_tree
        // Regenerates the cache read by getOrgCountryTree. The explicit body is
        // required: buildGraphQLQuery returns null for a POST with no body, which
        // is a hard error wherever VITE_USE_GRAPHQL is true.
        generateOrgCountryTree: builder.mutation<ApiResponse<unknown>, string | number>({
            query: id => ({
                url: `/area/countries/${id}/generate_tree`,
                method: "POST",
                body: { id },
            }),
            invalidatesTags: ["Area"],
        }),

    }),
    // Vite HMR re-runs this module without a full page reload, which calls injectEndpoints a
    // second time. Without this, RTK Query keeps the definitions registered by the previous
    // run and an edit to a `query` silently has no effect until the page is reloaded.
    overrideExisting: import.meta.env.DEV,
});
export const {
    useGetAreaQuery,
    useGetCountriesQuery,
    useGetProvincesQuery,
    useGetDistrictsQuery,
    useGetCountryByIdQuery,
    useGetProvinceByIdQuery,
    useGetDistrictByIdQuery,
    useLazyGetCountryByIdQuery,
    useLazyGetProvinceByIdQuery,
    useLazyGetDistrictByIdQuery,
    useCreateCountryMutation,
    useUpdateCountryMutation,
    useDeleteCountryMutation,
    useCreateProvinceMutation,
    useUpdateProvinceMutation,
    useDeleteProvinceMutation,
    useCreateDistrictMutation,
    useUpdateDistrictMutation,
    useDeleteDistrictMutation,
    useGetOrgCountryTreeQuery,
    useLazyGetOrgCountryTreeQuery,
    useGenerateOrgCountryTreeMutation,
    useImportAreaFileMutation,
} = areaApi;


export const areaWelcomeApi = baseWelcomeCrmApi.injectEndpoints({
    endpoints: (builder) => ({

        getWelcomeArea: builder.query<ApiResponse<AreaResponse[]>, PaginationParams & { search?: string }>({
            query: (params) => ({
                url: "/area",
                params,
            }),
            providesTags: ["Area"],
        }),

        getWelcomeProvince: builder.query<ApiResponse<Province[]>, PaginationParams & { search: string }>({
            query: (params) => ({
                url: "/provinces",
                params,
            }),
            providesTags: ["Area"],
        }),

        getWelcomeDistricts: builder.query<ApiResponse<District[]>, PaginationParams & { search: string }>({
            query: (params) => ({
                url: "/districts",
                params,
            }),
            providesTags: ["Area"],
        }),

        getWelcomeSubDistricts: builder.query<ApiResponse<Subdistrict[]>, PaginationParams & { search: string }>({
            query: (params) => ({
                url: "/subdistricts",
                params,
            }),
            providesTags: ["Area"],
        }),







    }),
    // Vite HMR re-runs this module without a full page reload, which calls injectEndpoints a
    // second time. Without this, RTK Query keeps the definitions registered by the previous
    // run and an edit to a `query` silently has no effect until the page is reloaded.
    overrideExisting: import.meta.env.DEV,
});
export const {
    useGetWelcomeAreaQuery,
    useLazyGetWelcomeAreaQuery,
    useGetWelcomeDistrictsQuery,
    useGetWelcomeProvinceQuery,
    useGetWelcomeSubDistrictsQuery,
    useLazyGetWelcomeDistrictsQuery,
    useLazyGetWelcomeProvinceQuery,
    useLazyGetWelcomeSubDistrictsQuery
} = areaWelcomeApi;