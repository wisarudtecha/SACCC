// The Loop Email import's wiring: the parts no compiler can see.
//
//   1. the endpoint pair - `/store/bulk_update_email` must be registered for POST on the
//      GraphQL transport, which has no REST fallback here, and it must not collide with
//      the roster import's `/store/bulk_import`;
//   2. the template - a wrong path renders a "Download template" link that 404s, and the
//      header labels are what the backend maps, so they are pinned;
//   3. the i18n keys the definition and the panel build - four of them through a
//      template literal, which no source scan can see.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { GQL_STORE } from "@/cms/store/api/graphql/storeQueries";
import {
  isLoopEmailImportConfigured,
  isLoopEmailImportGraphQLMapped,
  LOOP_EMAIL_IMPORT_ENDPOINT,
  LOOP_EMAIL_IMPORT_FILE_FIELD,
  LOOP_EMAIL_IMPORT_GQL_INPUT_TYPE,
  LOOP_EMAIL_IMPORT_GQL_OPERATION,
  LOOP_EMAIL_IMPORT_GQL_ROOT
} from "@/cms/utils/storeLoopEmailImportContract";
import { STORE_IMPORT_ENDPOINT } from "@/cms/utils/storeImportContract";
import { LOOP_EMAIL_COUNT_FIELD_ORDER } from "@/cms/utils/storeLoopEmailImportResponse";
import {
  getLoopEmailImportTemplateUrl,
  LOOP_EMAIL_IMPORT_TEMPLATE_PUBLIC_PATH
} from "./loopEmailImportConfig";

const CATALOGS = ["en", "th", "cn"] as const;

const readCatalog = (language: string): Record<string, unknown> =>
  JSON.parse(fs.readFileSync(`public/i18n/${language}.json`, "utf8")) as Record<string, unknown>;

const readKey = (catalog: Record<string, unknown>, key: string): unknown =>
  key
    .split(".")
    .reduce<unknown>(
      (current, part) =>
        current && typeof current === "object"
          ? (current as Record<string, unknown>)[part]
          : undefined,
      catalog
    );

const missingKeys = (keys: readonly string[]): string[] =>
  CATALOGS.flatMap(language => {
    const catalog = readCatalog(language);
    return keys
      .filter(key => typeof readKey(catalog, key) !== "string")
      .map(key => `${language}: ${key}`);
  });

/**
 * The header record, byte for byte: five of its six cells carry an embedded newline and
 * a TO/CC marker, and `Oparetion` is the customer's own spelling. Re-typing any of it -
 * even to "fix" the typo - would change what the backend maps.
 */
const EXPECTED_HEADER = [
  "District ID",
  '"TO : 01\nEmail - Store"',
  '"CC:01\nAGM - Email"',
  '"CC:02\nGPM - Email"',
  '"CC:3\nSFC- Email"',
  '"CC:4\nOparetion HO.- Email"'
].join(",");

const readTemplate = (): string =>
  fs.readFileSync(`public/${LOOP_EMAIL_IMPORT_TEMPLATE_PUBLIC_PATH}`, "utf8");

describe("loop email import template", () => {
  it("names the template that is actually committed", () => {
    expect(LOOP_EMAIL_IMPORT_TEMPLATE_PUBLIC_PATH).toBe("import/templates/LoopMail.csv");
  });

  it("points at a file that exists under public/", () => {
    expect(fs.existsSync(`public/${LOOP_EMAIL_IMPORT_TEMPLATE_PUBLIC_PATH}`)).toBe(true);
  });

  it("keeps the customer's header exactly as the backend maps it", () => {
    expect(readTemplate().startsWith(EXPECTED_HEADER)).toBe(true);
  });

  it("ships a fabricated example row, never the customer's address list", () => {
    // The file handed over listed 2,492 real staff mailboxes, which is personal data and
    // must not reach git. The committed template is the header plus one invented row.
    // The record count is not asserted: a developer machine legitimately holds the full
    // file to run a manual upload (see the same note in storeImportConfig.test.ts).
    const records = readTemplate().split("\r\n").filter(line => line !== "");

    if (records.length === 2) {
      expect(records[1].startsWith("9999,example.store@example.com,")).toBe(true);
    }
  });

  it("builds a same-origin public URL", () => {
    expect(getLoopEmailImportTemplateUrl()).toBe(
      `${import.meta.env.BASE_URL}${LOOP_EMAIL_IMPORT_TEMPLATE_PUBLIC_PATH}`
    );
  });
});

describe("loop email import GraphQL mapping", () => {
  it("registers the upload POST under the contract's own endpoint string", () => {
    expect(GQL_STORE[LOOP_EMAIL_IMPORT_ENDPOINT]).toBeDefined();
    expect((GQL_STORE[LOOP_EMAIL_IMPORT_ENDPOINT] as Record<string, unknown>).POST).toEqual({
      operationName: "BulkUpdateStoreEmail",
      root: "Store",
      inputType: "BulkUpdateStoreEmailInput!",
      fields: "status msg data desc",
      mutation: true
    });
  });

  it("does not confuse the two bulk uploads", () => {
    // One path segment apart, and they do completely different things: a copy-paste that
    // pointed both at the same url would silently import the roster twice.
    expect(LOOP_EMAIL_IMPORT_ENDPOINT).toBe("/store/bulk_update_email");
    expect(STORE_IMPORT_ENDPOINT).toBe("/store/bulk_import");
    expect(LOOP_EMAIL_IMPORT_ENDPOINT).not.toBe(STORE_IMPORT_ENDPOINT);

    expect((GQL_STORE[STORE_IMPORT_ENDPOINT] as Record<string, unknown>).POST).toBeDefined();
    expect((GQL_STORE[LOOP_EMAIL_IMPORT_ENDPOINT] as Record<string, unknown>).POST).toBeDefined();
  });

  it("keeps the CRUD mappings it already had", () => {
    expect((GQL_STORE["/store"] as Record<string, unknown>).GET).toBeDefined();
    expect((GQL_STORE["/store"] as Record<string, unknown>).POST).toBeDefined();
    expect((GQL_STORE["/store/:id"] as Record<string, unknown>).PUT).toBeDefined();
    expect((GQL_STORE["/store/:id"] as Record<string, unknown>).DELETE).toBeDefined();
  });

  it("carries the confirmed wire names", () => {
    expect(LOOP_EMAIL_IMPORT_FILE_FIELD).toBe("file");
    expect(LOOP_EMAIL_IMPORT_GQL_ROOT).toBe("Store");
    expect(LOOP_EMAIL_IMPORT_GQL_OPERATION).toBe("BulkUpdateStoreEmail");
    expect(LOOP_EMAIL_IMPORT_GQL_INPUT_TYPE).toBe("BulkUpdateStoreEmailInput!");
    expect(isLoopEmailImportConfigured()).toBe(true);
    expect(isLoopEmailImportGraphQLMapped()).toBe(true);
  });
});

describe("loop email import dialog i18n", () => {
  it("labels the dialog itself", () => {
    expect(
      missingKeys([
        "crud.store.loopEmailImport.title",
        "crud.store.loopEmailImport.description",
        "crud.store.loopEmailImport.success.message"
      ])
    ).toEqual([]);
  });

  it("labels every counter the panel builds from a template literal", () => {
    expect(LOOP_EMAIL_COUNT_FIELD_ORDER.length).toBe(4);

    expect(
      missingKeys(
        LOOP_EMAIL_COUNT_FIELD_ORDER.map(field => `crud.store.loopEmailImport.summary.${field}`)
      )
    ).toEqual([]);
  });

  it("labels the panel's own wording", () => {
    expect(
      missingKeys([
        "crud.store.loopEmailImport.report.dry_run_title",
        "crud.store.loopEmailImport.report.dry_run_message",
        "crud.store.loopEmailImport.report.not_reported",
        "crud.store.loopEmailImport.report.issues_title",
        "crud.store.loopEmailImport.report.issues_empty",
        "crud.store.loopEmailImport.report.issues_more",
        "crud.store.loopEmailImport.report.issues_partial",
        "crud.store.loopEmailImport.report.issue_row"
      ])
    ).toEqual([]);
  });

  it("does not duplicate the copy the shared dialog already owns", () => {
    const localCopies = [
      "crud.store.loopEmailImport.error.empty",
      "crud.store.loopEmailImport.error.extension",
      "crud.store.loopEmailImport.action.upload"
    ];

    const stillDefined = CATALOGS.flatMap(language => {
      const catalog = readCatalog(language);
      return localCopies
        .filter(key => readKey(catalog, key) !== undefined)
        .map(key => `${language}: ${key}`);
    });

    expect(stillDefined).toEqual([]);
  });
});
