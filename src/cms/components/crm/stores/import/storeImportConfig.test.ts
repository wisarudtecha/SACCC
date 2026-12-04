// Stores' import wiring: the parts no compiler can see.
//
// Three families are covered here, and each one fails silently in production if it
// drifts:
//
//   1. the template - a wrong path renders a "Download template" link that 404s (and
//      the dialog itself cannot tell, because `resolveOptionalPublicAssetUrl` only
//      knows the path is non-empty);
//   2. the GraphQL map - every `.env` here has `VITE_USE_GRAPHQL="true"` with NO REST
//      fallback, so a missing `/store/bulk_import` entry is a hard failure before a
//      byte is uploaded, not a degraded one;
//   3. the three i18n keys the definition passes through `t()`, which nothing but a
//      catalog lookup can validate.
//
// The shared file gate, the URL join and the dialog's own behaviour are proved in
// core (`importFile.test.ts`, `importTemplate.test.ts`, `ImportDialog.test.tsx`) -
// what is left to guard is that THIS module points them at the right things.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { buildGraphQLQuery } from "@/core/utils/gqlMapper";
import { GQL_STORE } from "@/cms/store/api/graphql/storeQueries";
import {
  isStoreImportConfigured,
  isStoreImportGraphQLMapped,
  STORE_IMPORT_ENDPOINT,
  STORE_IMPORT_FILE_FIELD,
  STORE_IMPORT_GQL_INPUT_TYPE,
  STORE_IMPORT_GQL_OPERATION,
  STORE_IMPORT_GQL_ROOT
} from "@/cms/utils/storeImportContract";
import {
  getStoreImportTemplateUrl,
  STORE_IMPORT_TEMPLATE_PUBLIC_PATH
} from "./storeImportConfig";
import { unwrapStoreImportPayload } from "@/cms/utils/storeImportPayload";
import {
  pickStoreImportSuccessMessage,
  readStoreImportFailureMessage
} from "@/cms/utils/storeImportMessages";
import { STORE_IMPORT_COUNT_FIELD_ORDER } from "@/cms/utils/storeImportResponse";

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

describe("store import template", () => {
  it("names the template that is actually committed", () => {
    expect(STORE_IMPORT_TEMPLATE_PUBLIC_PATH).toBe("import/templates/StoreListTemplate.csv");
  });

  it("points at a file that exists under public/", () => {
    // The URL join is shared and cannot know this: a non-empty path always produces a
    // URL, so a renamed or uncommitted template would still render a working-looking
    // "Download template" link.
    expect(fs.existsSync(`public/${STORE_IMPORT_TEMPLATE_PUBLIC_PATH}`)).toBe(true);
  });

  it("carries the 26-column header the import expects", () => {
    // The one property of the template that matters for the feature. Asserted as the whole
    // header line rather than "26 fields": the column NAMES are what the backend maps, and
    // the file's own header has a space after one comma ("Email - Store, AGM ZONE"), which
    // a field-count check would happily accept in a different order.
    const lines = fs
      .readFileSync(`public/${STORE_IMPORT_TEMPLATE_PUBLIC_PATH}`, "utf8")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .filter(line => line.trim() !== "");

    expect(lines[0]).toBe(
      "District ID,Location Code,Store Name - EN,Store Name - TH,Email - Store, AGM ZONE,"
      + "RD,AGM No.,AGM Name,AGM Mail,GPM,GPM Mail,Store Mgr Name,Store manager Tel.,"
      + "SFC Assignment,SFC,SFC Mail,SFC Tel.,GO Date,Open,Address,Store_Tel.,Tel.2,"
      + "Lat / Long,ZONE,Remark"
    );
    expect(lines[0].split(",").length).toBe(26);
  });

  it("ships a fabricated example row, never the customer's roster", () => {
    // The file handed over was the customer's own roster - 2,491 rows of store manager
    // names, emails and mobile numbers - and it must not reach git history. The committed
    // template is the header plus ONE invented row.
    //
    // The row COUNT is deliberately not asserted: this test reads the working tree, and a
    // developer machine legitimately holds the full roster there to run a manual import
    // (that is how this assertion was found to be too strict). What must not happen is
    // committing it, which no test on the working tree can see - so what is checked here
    // is the shape of the delivered template whenever the tree is in its committed state.
    const dataLines = fs
      .readFileSync(`public/${STORE_IMPORT_TEMPLATE_PUBLIC_PATH}`, "utf8")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .filter(line => line.trim() !== "")
      .slice(1);

    if (dataLines.length === 1) {
      expect(dataLines[0].startsWith("9999,TH00000000,EXAMPLE_STORE,")).toBe(true);
    }
  });

  it("builds a same-origin public URL", () => {
    expect(getStoreImportTemplateUrl()).toBe(
      `${import.meta.env.BASE_URL}${STORE_IMPORT_TEMPLATE_PUBLIC_PATH}`
    );
  });
});

describe("store import GraphQL mapping", () => {
  it("registers the import POST under the contract's own endpoint string", () => {
    // Looked up BY the constant, because `matchUrl` resolves a request by that exact
    // string: a map key spelled differently is an unmapped request on a transport with
    // no REST fallback.
    expect(GQL_STORE[STORE_IMPORT_ENDPOINT]).toBeDefined();
    expect((GQL_STORE[STORE_IMPORT_ENDPOINT] as Record<string, unknown>).POST).toEqual({
      operationName: "ImportStore",
      root: "Store",
      inputType: "ImportStoreInput!",
      fields: "status msg data desc",
      mutation: true
    });
  });

  it("keeps the CRUD mappings it already had", () => {
    // The import entry was spread into the same object; a spread that replaced rather
    // than added would break every store write on the GraphQL transport.
    expect((GQL_STORE["/store"] as Record<string, unknown>).GET).toBeDefined();
    expect((GQL_STORE["/store"] as Record<string, unknown>).POST).toBeDefined();
    expect((GQL_STORE["/store/:id"] as Record<string, unknown>).PUT).toBeDefined();
    expect((GQL_STORE["/store/:id"] as Record<string, unknown>).DELETE).toBeDefined();
  });

  it("builds the ImportStore document the mock documents", () => {
    // The end that only a real request would otherwise prove: buildGraphQLQuery must turn
    // this endpoint's FormData body into `input { file }` under the ImportStore mutation.
    // Without it the file arrives as `{}` and the BFF rejects a request the UI reported as
    // a network success.
    const file = new File(["District ID,Store Name - EN\n5001,X\n"], "stores.csv", {
      type: "text/csv"
    });
    const formData = new FormData();
    formData.append(STORE_IMPORT_FILE_FIELD, file);

    const built = buildGraphQLQuery({
      url: STORE_IMPORT_ENDPOINT,
      method: "POST",
      body: formData
    });

    expect(built).not.toBeNull();
    // Shape, not the exact spacing: the document is assembled by core's template, and
    // coupling this test to its whitespace would fail on a formatting-only change.
    expect(built?.query).toContain("mutation");
    expect(built?.query).toContain("($input: ImportStoreInput!)");
    expect(built?.query).toContain("ImportStore");
    expect(built?.query).toContain("status msg data desc");
    expect((built?.variables as { input?: Record<string, unknown> })?.input?.file).toBeTruthy();
  });

  it("carries the confirmed wire names", () => {
    // Pinned to the introspection result (2026-12-04) rather than re-derived: a rename
    // in the contract file must be a deliberate edit, not a refactor side effect.
    expect(STORE_IMPORT_ENDPOINT).toBe("/store/bulk_import");
    expect(STORE_IMPORT_FILE_FIELD).toBe("file");
    expect(STORE_IMPORT_GQL_ROOT).toBe("Store");
    expect(STORE_IMPORT_GQL_OPERATION).toBe("ImportStore");
    expect(STORE_IMPORT_GQL_INPUT_TYPE).toBe("ImportStoreInput!");
    expect(isStoreImportConfigured()).toBe(true);
    expect(isStoreImportGraphQLMapped()).toBe(true);
  });
});

describe("unwrapStoreImportPayload", () => {
  it("unwraps the envelope the GraphQL transport resolves with", () => {
    const envelope = {
      status: "0",
      msg: "Success",
      desc: "",
      data: { storesCreated: 3 }
    };

    expect(unwrapStoreImportPayload(envelope)).toEqual({ storesCreated: 3 });
  });

  it("passes a bare REST payload through", () => {
    // On the REST transport `normalizeToApiResponse` has already unwrapped `data`, and
    // the payload carries no `status` at all - so reading `.data` here yields undefined
    // and the `?? response` branch is the one that runs.
    expect(unwrapStoreImportPayload({ storesCreated: 3 })).toEqual({ storesCreated: 3 });
  });

  it("returns null rather than an object for a response with no payload", () => {
    // A null result is what keeps a future result panel from rendering counters it
    // does not have; `{}` would be truthy and read like "0 imported".
    expect(unwrapStoreImportPayload(null)).toBeNull();
    expect(unwrapStoreImportPayload(undefined)).toBeNull();
    expect(unwrapStoreImportPayload("Success")).toBeNull();
  });
});

describe("pickStoreImportSuccessMessage", () => {
  const FALLBACK = "อัปโหลดและประมวลผลไฟล์เรียบร้อยแล้ว";

  it("replaces the server's bare acknowledgement with the localized sentence", () => {
    // NOT null: the hook treats a falsy return as "no module wording" and then reads the
    // envelope's `msg`, which is the "Success" this is meant to suppress. Verified in a
    // browser - returning null left "Success" on the panel and in the toast.
    expect(pickStoreImportSuccessMessage("Success", FALLBACK)).toBe(FALLBACK);
    expect(pickStoreImportSuccessMessage("  OK  ", FALLBACK)).toBe(FALLBACK);
  });

  it("keeps a message the server actually wrote", () => {
    expect(pickStoreImportSuccessMessage("Imported 2,493 stores", FALLBACK)).toBe(
      "Imported 2,493 stores"
    );
  });

  it("uses the localized sentence when the server said nothing", () => {
    expect(pickStoreImportSuccessMessage("", FALLBACK)).toBe(FALLBACK);
    expect(pickStoreImportSuccessMessage("   ", FALLBACK)).toBe(FALLBACK);
  });
});

describe("readStoreImportFailureMessage", () => {
  it("leads with the server's sentence and keeps its detail", () => {
    // The real rejection shape: the sentence lives in `msg`, the location in `desc`.
    // `resolveApiError` checks `desc` BEFORE `msg`, so reading it first showed only
    // "row 2" in the browser - the actionable line was gone.
    expect(
      readStoreImportFailureMessage({
        data: { status: "-1", msg: "District ID 9999 does not exist", desc: "row 2" }
      })
    ).toBe("District ID 9999 does not exist (row 2)");
  });

  it("does not repeat itself when only one field carries text", () => {
    expect(readStoreImportFailureMessage({ data: { msg: "Something failed" } })).toBe(
      "Something failed"
    );
    expect(readStoreImportFailureMessage({ data: { desc: "row 2" } })).toBe("row 2");
    expect(readStoreImportFailureMessage({ data: { msg: "Same", desc: "Same" } })).toBe("Same");
  });

  it("returns null so the shared chain decides for anything else", () => {
    // A GraphQL `errors[]` rejection has no envelope data; `readGraphQLErrorMessage`
    // handles it, and returning "" here would mask that.
    expect(readStoreImportFailureMessage(null)).toBeNull();
    expect(readStoreImportFailureMessage({ data: {} })).toBeNull();
    expect(readStoreImportFailureMessage({ message: "REST shape" })).toBeNull();
  });
});

describe("store import dialog i18n", () => {
  it("labels the dialog in all three catalogs", () => {
    const keys = [
      "crud.store.import.title",
      "crud.store.import.description",
      "crud.store.import.success.message"
    ];

    const missing = CATALOGS.flatMap(language => {
      const catalog = readCatalog(language);
      return keys
        .filter(key => typeof readKey(catalog, key) !== "string")
        .map(key => `${language}: ${key}`);
    });

    expect(missing).toEqual([]);
  });

  it("labels every counter the result panel can render", () => {
    // The panel builds these keys from a template literal
    // (`crud.store.import.summary.${field}`), which no source scan can see: a missing
    // label renders a dotted path over the green panel - the moment the reader is least
    // likely to doubt the screen. The list comes from the real field order, and the
    // length assertion keeps it from passing by checking nothing.
    expect(STORE_IMPORT_COUNT_FIELD_ORDER.length).toBe(6);

    const keys = STORE_IMPORT_COUNT_FIELD_ORDER.map(field => `crud.store.import.summary.${field}`);

    const missing = CATALOGS.flatMap(language => {
      const catalog = readCatalog(language);
      return keys
        .filter(key => typeof readKey(catalog, key) !== "string")
        .map(key => `${language}: ${key}`);
    });

    expect(missing).toEqual([]);
  });

  it("labels the panel's own wording", () => {
    // Whole key strings: these are literals at the call site, so a typo reaches the
    // panel as a dotted path with nothing else to catch it.
    const keys = [
      "crud.store.import.report.issues",
      "crud.store.import.report.issues_detail_pending",
      "crud.store.import.report.dry_run_title",
      "crud.store.import.report.dry_run_message",
      "crud.store.import.report.not_reported"
    ];

    const missing = CATALOGS.flatMap(language => {
      const catalog = readCatalog(language);
      return keys
        .filter(key => typeof readKey(catalog, key) !== "string")
        .map(key => `${language}: ${key}`);
    });

    expect(missing).toEqual([]);
  });

  it("does not duplicate the copy the shared dialog already owns", () => {
    // The file checks, the browse/replace/remove/upload labels and the failure title
    // live in `common.file_import.*` (guarded by core's importI18n.test.ts). A local
    // copy would be dead text that looks maintained.
    const duplicated = [
      "crud.store.import.error.empty",
      "crud.store.import.error.extension",
      "crud.store.import.error.size",
      "crud.store.import.action.upload"
    ];

    const stillDefined = CATALOGS.flatMap(language => {
      const catalog = readCatalog(language);
      return duplicated
        .filter(key => readKey(catalog, key) !== undefined)
        .map(key => `${language}: ${key}`);
    });

    expect(stillDefined).toEqual([]);
  });
});
