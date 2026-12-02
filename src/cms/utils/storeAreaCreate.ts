// src/cms/utils/storeAreaCreate.ts
/**
 * The Area record the Store form can create inline: draft shape, validation and the request body.
 *
 * The Store form's district picker used to be able to do one thing when the search found nothing:
 * say so. The team asked for the missing record to be creatable from the form itself, and because
 * a district cannot exist without a province (and a province without a country), the same dialog
 * creates any of the three levels - otherwise "add the district" would dead-end on "the province
 * does not exist either".
 *
 * The three payload types are the ones Area Management already sends (`AreaDistrictCreateData` et
 * al.), so both screens write the same contract. Deliberately pure and React-free: the dialog
 * reads it, and the tests read it directly.
 *
 * What this module does NOT do: geometry. A record created here has no polygon, and the boundary
 * is drawn later in Area Management. That is a recorded decision, not an oversight - drawing a
 * polygon inside the Store form would pull a map SDK into a screen that has none.
 */
import type {
  AreaDistrictCreateData,
  AreaProvinceCreateData,
  CountryCreateData
} from "@/cms/types/area";
import { toCoordinatesPayload } from "@/cms/utils/areaGeometry";

/** The three Area levels, in hierarchy order. */
export type StoreAreaLevel = "country" | "province" | "district";

export const STORE_AREA_LEVELS: StoreAreaLevel[] = ["country", "province", "district"];

/** The keys a field can carry. `code` is the level's own business key (`countryId`/`provId`/`distId`). */
export type StoreAreaFieldKey = "countryId" | "provId" | "code" | "en" | "th";

export interface StoreAreaDraft {
  level: StoreAreaLevel;
  /** The selected country - unused (and not required) on the country level. */
  countryId: string;
  /** The selected province - only used by the district level. */
  provId: string;
  /** The new record's business code: `countryId`, `provId` or `distId` depending on `level`. */
  code: string;
  en: string;
  th: string;
  active: boolean;
}

/** The parent selection a dialog may open with, e.g. right after creating the province above it. */
export interface StoreAreaParents {
  countryId?: string;
  provId?: string;
}

export const emptyStoreAreaDraft = (
  level: StoreAreaLevel,
  parents: StoreAreaParents = {}
): StoreAreaDraft => ({
  level,
  countryId: parents.countryId ?? "",
  provId: parents.provId ?? "",
  code: "",
  en: "",
  th: "",
  active: true
});

/**
 * Switches the edited level, keeping the parent selection and clearing the record's own values.
 *
 * The parents are kept rather than reset: switching from District to Province to create a missing
 * province and then back to District must not lose the country and province the admin just chose,
 * which is the whole reason they were creating one.
 */
export const changeStoreAreaLevel = (
  draft: StoreAreaDraft,
  level: StoreAreaLevel
): StoreAreaDraft => ({
  ...draft,
  level,
  code: "",
  en: "",
  th: "",
  active: true
});

/**
 * The longest business code the BFF accepts, for every level.
 *
 * MEASURED against staging (2026-12-02), not guessed: a 14-character `distId`, `provId` and
 * `countryId` are each rejected with
 * `value too long for type character varying(10) (SQLSTATE 22001)` and the envelope's own
 * `msg` is a bare "Failure" - the only readable text is the raw database error in `desc`.
 * All three columns are `character varying(10)`, so one constant covers them.
 *
 * This is a database limit the UI has to know about: without it the admin types a plausible code,
 * presses Save, and is answered with a Postgres error.
 */
export const STORE_AREA_CODE_MAX_LENGTH = 10;

/** The code is longer than the column allows, so the write would fail server-side. */
export const isStoreAreaCodeTooLong = (draft: StoreAreaDraft): boolean =>
  draft.code.trim().length > STORE_AREA_CODE_MAX_LENGTH;

/**
 * The required keys that are still empty.
 *
 * The same five Area Management requires (`areaFormFields.ts` marks exactly these `required`):
 * the parents the level needs, the business code, and both names. `nameSpace` and geometry are
 * optional on every level, and `active` always has a value.
 *
 * Length is checked separately (`isStoreAreaCodeTooLong`) because it is not a presence problem:
 * the field is filled in, and the complaint has to say so rather than "required".
 */
export const validateStoreAreaDraft = (draft: StoreAreaDraft): StoreAreaFieldKey[] => {
  const missing: StoreAreaFieldKey[] = [];

  if (draft.level !== "country" && draft.countryId.trim() === "") {
    missing.push("countryId");
  }

  if (draft.level === "district" && draft.provId.trim() === "") {
    missing.push("provId");
  }

  if (draft.code.trim() === "") {
    missing.push("code");
  }

  if (draft.en.trim() === "") {
    missing.push("en");
  }

  if (draft.th.trim() === "") {
    missing.push("th");
  }

  return missing;
};

/** The request body, tagged with the level it creates so the caller picks the mutation by it. */
export type StoreAreaCreateRequest =
  | { level: "country"; data: CountryCreateData }
  | { level: "province"; data: AreaProvinceCreateData }
  | { level: "district"; data: AreaDistrictCreateData };

/**
 * Builds the create body for the draft's level.
 *
 * `nameSpace` travels as `""` because every `*CreateData` type declares it required while the
 * form has no field for it - Area Management sends the same empty string when an admin leaves it
 * blank. `coordinates` is `undefined` on purpose: `toCoordinatesPayload([], null)` documents that
 * "nothing entered and nothing to clear" is an omitted field, and a create has nothing to clear.
 */
export const toStoreAreaCreateRequest = (draft: StoreAreaDraft): StoreAreaCreateRequest => {
  const code = draft.code.trim();
  const en = draft.en.trim();
  const th = draft.th.trim();
  const nameSpace = "";
  const coordinates = toCoordinatesPayload([], null);

  if (draft.level === "country") {
    return {
      level: "country",
      data: { active: draft.active, countryId: code, en, nameSpace, th, coordinates }
    };
  }

  if (draft.level === "province") {
    return {
      level: "province",
      data: {
        active: draft.active,
        countryId: draft.countryId.trim(),
        en,
        nameSpace,
        provId: code,
        th,
        coordinates
      }
    };
  }

  return {
    level: "district",
    data: {
      active: draft.active,
      countryId: draft.countryId.trim(),
      distId: code,
      en,
      nameSpace,
      provId: draft.provId.trim(),
      th,
      coordinates
    }
  };
};
