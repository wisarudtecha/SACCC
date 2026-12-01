// src/cms/hooks/useStoreLookups.ts
/**
 * Façade over the store-attribute lookup lists used by the CRM Store form.
 *
 * Today the lists are static placeholder data generated from Lotus's reference
 * roster (`scripts/generate-store-lookups.mjs` -> `@/cms/mocks/storeLookups`).
 * When the backend serves them, replace the body of this hook with an RTK
 * Query call and keep the `StoreLookups` shape - every call site reads the
 * lists through this hook precisely so that swap touches this file only.
 *
 * The result object is module-level on purpose: it never changes, so call sites
 * may safely use it in effect dependencies without re-running every render.
 */
import {
  AGM_PERSONS,
  AGM_ZONES,
  GPM_PERSONS,
  RD_PERSONS,
  SFC_PERSONS,
  STORE_FORMATS,
  STORE_ZONES,
  type LookupOption,
  type PersonLookupOption,
} from "@/cms/mocks/storeLookups";

export interface StoreLookups {
  storeFormats: LookupOption[];
  storeZones: LookupOption[];
  agmZones: LookupOption[];
  rdPersons: PersonLookupOption[];
  agmPersons: PersonLookupOption[];
  gpmPersons: PersonLookupOption[];
  sfcPersons: PersonLookupOption[];
  isLoading: boolean;
}

const STATIC_STORE_LOOKUPS: StoreLookups = {
  storeFormats: STORE_FORMATS,
  storeZones: STORE_ZONES,
  agmZones: AGM_ZONES,
  rdPersons: RD_PERSONS,
  agmPersons: AGM_PERSONS,
  gpmPersons: GPM_PERSONS,
  sfcPersons: SFC_PERSONS,
  // Static data is available synchronously - there is nothing to wait for.
  isLoading: false,
};

export const useStoreLookups = (): StoreLookups => STATIC_STORE_LOOKUPS;
