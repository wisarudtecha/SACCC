// src/cms/components/case/formFields/serviceCenterStorePreview.ts
/**
 * Pure model for the Service Center store live preview.
 *
 * - Only the fields the Case form preview actually displays are read from a Store.
 * - Every failure/empty/no-match path resolves to `hidden` (user decision 2026-12-24:
 *   no "not found" message, no empty preview block, no error UI).
 * - `GetListStore` is filtered by the Area triad + active; the client filters again to
 *   protect against an API that ignores a filter or returns a store from another area.
 */
import type { Area } from "@/cms/store/api/area";
import type { Store } from "@/cms/types/store";
import { readEnvelopeStatus } from "@/core/utils/apiResponseStatus";

export const SERVICE_CENTER_STORE_QUERY_LENGTH = 50;

export const STORE_PREVIEW_SFC_FIELDS = [
  "sfc",
  "sfcAssignment",
  "sfcTel",
  "sfcMail"
] as const;

export const STORE_PREVIEW_AGM_FIELDS = [
  "agmName",
  "agmNo",
  "agmZone",
  "agmMail"
] as const;

export type StorePreviewFieldKey =
  | "storeTel"
  | "tel2"
  | (typeof STORE_PREVIEW_SFC_FIELDS)[number]
  | (typeof STORE_PREVIEW_AGM_FIELDS)[number];

export const STORE_PREVIEW_FIELD_LABEL_KEYS: Record<StorePreviewFieldKey, string> = {
  storeTel: "case.display.service_center_store_preview.field.store_tel",
  tel2: "case.display.service_center_store_preview.field.tel2",
  sfc: "case.display.service_center_store_preview.field.sfc",
  sfcAssignment: "case.display.service_center_store_preview.field.sfc_assignment",
  sfcTel: "case.display.service_center_store_preview.field.sfc_tel",
  sfcMail: "case.display.service_center_store_preview.field.sfc_mail",
  agmName: "case.display.service_center_store_preview.field.agm_name",
  agmNo: "case.display.service_center_store_preview.field.agm_no",
  agmZone: "case.display.service_center_store_preview.field.agm_zone",
  agmMail: "case.display.service_center_store_preview.field.agm_mail"
};

export interface StorePreviewField {
  key: StorePreviewFieldKey;
  value: string;
}

export interface StorePreviewCard {
  id: string;
  name: string;
  phoneNumbers: StorePreviewField[];
  sfc: StorePreviewField[];
  agm: StorePreviewField[];
}

export interface ServiceCenterStoreQuery {
  start: 0;
  length: number;
  countryId: string;
  provId: string;
  distId: string;
  active: true;
}

export type StorePreviewResult =
  | { status: "hidden" }
  | { status: "ready"; cards: StorePreviewCard[] };

type AreaIds = Pick<Area, "countryId" | "provId" | "distId">;

const readText = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isHttpFailureStatus = (status: unknown): boolean => {
  if (typeof status === "number") {
    return status >= 400;
  }
  if (typeof status === "string" && status.trim() !== "") {
    const numeric = Number(status);
    return Number.isFinite(numeric) && numeric >= 400;
  }
  return false;
};

export function buildServiceCenterStoreQuery(
  area: AreaIds | null | undefined
): ServiceCenterStoreQuery | null {
  const countryId = readText(area?.countryId);
  const provId = readText(area?.provId);
  const distId = readText(area?.distId);
  if (!countryId || !provId || !distId) {
    return null;
  }
  return {
    start: 0,
    length: SERVICE_CENTER_STORE_QUERY_LENGTH,
    countryId,
    provId,
    distId,
    active: true
  };
}

function readRowsFromPayload(payload: unknown): unknown[] {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (!isRecord(payload)) {
    return [];
  }

  if (
    readEnvelopeStatus(payload.status) === "failure" ||
    isHttpFailureStatus(payload.status)
  ) {
    return [];
  }

  return Array.isArray(payload.data) ? payload.data : [];
}

function storeMatchesArea(store: Store, area: AreaIds): boolean {
  const countryId = readText(area.countryId);
  const provId = readText(area.provId);
  const distId = readText(area.distId);
  if (!countryId || !provId || !distId) {
    return false;
  }
  return (
    store.active === true &&
    readText(store.countryId) === countryId &&
    readText(store.provId) === provId &&
    readText(store.distId) === distId
  );
}

const readPreviewFields = (
  store: Store,
  keys: readonly StorePreviewFieldKey[]
): StorePreviewField[] => {
  const fields: StorePreviewField[] = [];
  for (const key of keys) {
    const value = readText(store[key]);
    if (value !== "") {
      fields.push({ key, value });
    }
  }
  return fields;
};

const readPhoneFields = (store: Store): StorePreviewField[] => {
  const fields: StorePreviewField[] = [];
  const seen = new Set<string>();
  for (const key of ["storeTel", "tel2"] as const) {
    const value = readText(store[key]);
    if (value !== "" && !seen.has(value)) {
      seen.add(value);
      fields.push({ key, value });
    }
  }
  return fields;
};

export function toStorePreviewCard(store: Store, language: string): StorePreviewCard {
  const en = readText(store.en);
  const th = readText(store.th);
  const localized = language === "th" ? th || en : en || th;
  return {
    id: readText(store.id) || readText(store.storeId),
    name: localized || readText(store.storeCode) || readText(store.distId) || readText(store.id),
    phoneNumbers: readPhoneFields(store),
    sfc: readPreviewFields(store, STORE_PREVIEW_SFC_FIELDS),
    agm: readPreviewFields(store, STORE_PREVIEW_AGM_FIELDS)
  };
}

export function resolveServiceCenterStorePreview(input: {
  area: AreaIds | null | undefined;
  payload: unknown;
  isError: boolean;
  error: unknown;
  language: string;
}): StorePreviewResult {
  const { area, payload, isError, language } = input;
  if (isError || !buildServiceCenterStoreQuery(area) || !area) {
    return { status: "hidden" };
  }

  const rows = readRowsFromPayload(payload);
  if (rows.length === 0) {
    return { status: "hidden" };
  }

  const matching = rows
    .filter(isRecord)
    .map(row => row as unknown as Store)
    .filter(store => storeMatchesArea(store, area));

  if (matching.length === 0) {
    return { status: "hidden" };
  }

  return {
    status: "ready",
    cards: matching.map(store => toStorePreviewCard(store, language))
  };
}
