// src/core/utils/emailPlaceholder.test.ts
//
// Pins the behaviours the Placeholder Selector depends on and cannot get from
// the schema: `ApiResponse.data` on `GlobalVariable.GetPlaceholders` is the
// generic `JSON` scalar, so the record shape is a reader contract, not a typed
// one. The tests therefore cover the two failure directions that matter:
//
//   1. a row that cannot be identified is DROPPED, never rendered half-empty;
//   2. a payload whose shape is not recognised becomes an EMPTY list, never a
//      fabricated row — the selector then shows its empty state.
import { describe, expect, it } from "vitest";
import {
  buildPlaceholderToken,
  filterEmailPlaceholders,
  groupEmailPlaceholders,
  resolveEmailPlaceholderLabel,
  toEmailPlaceholder,
  toEmailPlaceholderList
} from "./emailPlaceholder";
import type { EmailPlaceholder } from "@/core/types/emailPlaceholder";

const row = (overrides: Partial<Record<string, unknown>> = {}) => ({
  key: "caseId",
  label: "Case ID",
  labelTh: "รหัสเคส",
  category: "case",
  description: "The case's identifier",
  example: "CC-2026-0001",
  ...overrides
});

/**
 * `data` from a REAL `GlobalVariable.GetPlaceholders` response, captured
 * 2026-12-08 (all 18 variables it returned). Kept as-is: this fixture is what
 * stops the reader from drifting back to "an array of rows", a shape that parsed
 * to an empty list and left the selector offering nothing.
 */
const capturedPlaceholdersData = {
  system: {
    cms: {
      country: { label: "Country", labelTh: "ประเทศ", source: "area_countries" },
      createdBy: { label: "Created By", labelTh: "ผู้สร้างเคส", source: "um_users" },
      detail: { label: "Description", labelTh: "รายละเอียด", source: "tix_cases" },
      district: { label: "District", labelTh: "เขต/อำเภอ", source: "area_districts" },
      id: { label: "Case Number", labelTh: "เลขที่เคส", source: "tix_cases" },
      locationAddr: { label: "Location Address", labelTh: "ที่อยู่สถานที่เกิดเหตุ", source: "tix_cases" },
      locationDesc: { label: "Location Description", labelTh: "รายละเอียดสถานที่", source: "tix_cases" },
      openedAt: { label: "Date/Time Opened", labelTh: "วันที่รับเรื่อง", source: "tix_cases" },
      origin: { label: "Case Origin", labelTh: "ช่องทางรับเรื่อง", source: "tix_cases" },
      phone: { label: "Phone Number", labelTh: "หมายเลขโทรศัพท์", source: "tix_cases" },
      priority: { label: "Priority", labelTh: "ระดับความสำคัญ", source: "tix_cases" },
      province: { label: "Province", labelTh: "จังหวัด", source: "area_provinces" },
      resultDetail: { label: "Result Detail", labelTh: "รายละเอียดผลลัพธ์", source: "tix_cases" },
      sla: { label: "SLA Duration", labelTh: "ระยะเวลา SLA", source: "tix_cases" },
      startedAt: { label: "Date/Time Started", labelTh: "วันที่เริ่มดำเนินการ", source: "tix_cases" },
      status: { label: "Case Status", labelTh: "สถานะเคส", source: "case_status" },
      subTypeName: { label: "Case Sub Type", labelTh: "ประเภทย่อยเคส", source: "case_sub_types" },
      typeName: { label: "Case Type", labelTh: "ประเภทเคส", source: "case_types" }
    }
  }
};

describe("buildPlaceholderToken", () => {
  it("uses the documented {{variable}} convention", () => {
    expect(buildPlaceholderToken("caseId")).toBe("{{caseId}}");
  });
});

describe("toEmailPlaceholder", () => {
  it("maps a record and keeps the backend's own token verbatim", () => {
    expect(toEmailPlaceholder({ ...row(), token: "${caseId}" })).toEqual({
      key: "caseId",
      token: "${caseId}",
      label: "Case ID",
      labelTh: "รหัสเคส",
      category: "case",
      description: "The case's identifier",
      example: "CC-2026-0001"
    });
  });

  it("falls back to {{key}} when the payload carries no token field", () => {
    expect(toEmailPlaceholder(row())?.token).toBe("{{caseId}}");
  });

  it("falls back to the key when the payload carries no label", () => {
    expect(toEmailPlaceholder({ key: "customerName" })).toMatchObject({
      key: "customerName",
      label: "customerName",
      labelTh: "",
      category: "",
      description: "",
      example: ""
    });
  });

  it("accepts the alternate spellings of every attribute", () => {
    expect(toEmailPlaceholder({
      variableKey: "assigneeName",
      placeholder: "{{assigneeName}}",
      name: "Assignee",
      label_th: "ผู้รับผิดชอบ",
      group: "assignment",
      desc: "Who owns the case",
      exampleValue: "Somchai"
    })).toMatchObject({
      key: "assigneeName",
      token: "{{assigneeName}}",
      label: "Assignee",
      labelTh: "ผู้รับผิดชอบ",
      category: "assignment",
      description: "Who owns the case",
      example: "Somchai"
    });
  });

  it("drops a row with no readable key instead of inventing one", () => {
    expect(toEmailPlaceholder({ label: "Case ID" })).toBeNull();
    expect(toEmailPlaceholder({ key: "   " })).toBeNull();
  });

  it("drops non-records", () => {
    expect(toEmailPlaceholder(null)).toBeNull();
    expect(toEmailPlaceholder(undefined)).toBeNull();
    expect(toEmailPlaceholder("caseId")).toBeNull();
    expect(toEmailPlaceholder(["caseId"])).toBeNull();
  });

  it("drops a variable the backend explicitly marks inactive", () => {
    expect(toEmailPlaceholder(row({ active: false }))).toBeNull();
    expect(toEmailPlaceholder(row({ enabled: "false" }))).toBeNull();
  });

  it("keeps a variable whose active flag is absent or not a plain false", () => {
    // Whether GetPlaceholders already filters by `active` is unverified, so an
    // absent flag must not be read as "inactive".
    expect(toEmailPlaceholder(row())).not.toBeNull();
    expect(toEmailPlaceholder(row({ active: true }))).not.toBeNull();
    expect(toEmailPlaceholder(row({ active: "yes" }))).not.toBeNull();
  });
});

describe("toEmailPlaceholderList", () => {
  it("reads a bare array of rows", () => {
    const placeholders = toEmailPlaceholderList([row(), row({ key: "customerName" })]);

    expect(placeholders.map((placeholder) => placeholder.key)).toEqual(["caseId", "customerName"]);
  });

  it("reads rows wrapped in a known container field", () => {
    expect(toEmailPlaceholderList({ placeholders: [row()] })).toHaveLength(1);
    expect(toEmailPlaceholderList({ items: [row()] })).toHaveLength(1);
    expect(toEmailPlaceholderList({ list: [row()] })).toHaveLength(1);
    expect(toEmailPlaceholderList({ data: { placeholders: [row()] } })).toHaveLength(1);
  });

  it("reads a category -> rows mapping and applies the category when a row has none", () => {
    const placeholders = toEmailPlaceholderList({
      "case": [{ key: "caseId", label: "Case ID" }],
      "customer": [{ key: "customerName", label: "Customer Name", category: "own-category" }]
    });

    expect(placeholders).toMatchObject([
      { key: "caseId", category: "case" },
      { key: "customerName", category: "own-category" }
    ]);
  });

  it("collapses duplicate keys, keeping the first occurrence", () => {
    const placeholders = toEmailPlaceholderList([
      row({ label: "first" }),
      row({ label: "second" })
    ]);

    expect(placeholders).toHaveLength(1);
    expect(placeholders[0].label).toBe("first");
  });

  it("returns an empty list for a payload shape it does not recognise", () => {
    expect(toEmailPlaceholderList(null)).toEqual([]);
    expect(toEmailPlaceholderList(undefined)).toEqual([]);
    expect(toEmailPlaceholderList("caseId")).toEqual([]);
    expect(toEmailPlaceholderList({})).toEqual([]);
    expect(toEmailPlaceholderList({ status: "0", data: null })).toEqual([]);
  });

  // The live shape: `data.system.cms.<key> = { label, labelTh, source }`. Before
  // this was understood the reader returned [], and the selector showed its empty
  // state with a working search that could never match anything.
  describe("the captured GetPlaceholders response", () => {
    const placeholders = toEmailPlaceholderList(capturedPlaceholdersData);

    it("reads every variable out of the nested map", () => {
      expect(placeholders).toHaveLength(18);
      expect(placeholders.map((placeholder) => placeholder.key)).toEqual([
        "country",
        "createdBy",
        "detail",
        "district",
        "id",
        "locationAddr",
        "locationDesc",
        "openedAt",
        "origin",
        "phone",
        "priority",
        "province",
        "resultDetail",
        "sla",
        "startedAt",
        "status",
        "subTypeName",
        "typeName"
      ]);
    });

    it("maps the display fields and keeps the object key as the variable key", () => {
      expect(placeholders.find((placeholder) => placeholder.key === "createdBy")).toEqual({
        key: "createdBy",
        // No token field exists in this payload, so the documented fallback applies.
        token: "{{createdBy}}",
        label: "Created By",
        labelTh: "ผู้สร้างเคส",
        // The enclosing group (`cms`) is the only category the payload provides.
        category: "cms",
        description: "",
        example: ""
      });
    });

    it("produces a token for every row, with the {{key}} convention", () => {
      for (const placeholder of placeholders) {
        expect(placeholder.token).toBe(`{{${placeholder.key}}}`);
      }
    });

    it("groups into one category and finds rows through the selector's search", () => {
      const groups = groupEmailPlaceholders(placeholders);
      expect(groups.map((group) => group.category)).toEqual(["cms"]);
      expect(groups[0].placeholders).toHaveLength(18);

      // An admin searches by label or by Thai label.
      expect(filterEmailPlaceholders(placeholders, "province").map((p) => p.key)).toEqual(["province"]);
      expect(filterEmailPlaceholders(placeholders, "จังหวัด").map((p) => p.key)).toEqual(["province"]);
      expect(filterEmailPlaceholders(placeholders, "SLA").map((p) => p.key)).toEqual(["sla"]);
      // And the token itself is searchable, which is what people paste.
      expect(filterEmailPlaceholders(placeholders, "{{phone}}").map((p) => p.key)).toEqual(["phone"]);
    });

    it("resolves the Thai label in Thai and the English one otherwise", () => {
      const province = placeholders.find((placeholder) => placeholder.key === "province")!;
      expect(resolveEmailPlaceholderLabel(province, "th")).toBe("จังหวัด");
      expect(resolveEmailPlaceholderLabel(province, "en")).toBe("Province");
      expect(resolveEmailPlaceholderLabel(province, "cn")).toBe("Province");
    });

    it("still reads the envelope-wrapped form the component actually passes", () => {
      // `useEmailPlaceholders` hands over `data.data`, i.e. the map above; a
      // payload re-wrapped one level deeper must land on the same rows.
      expect(toEmailPlaceholderList({ data: capturedPlaceholdersData })).toHaveLength(18);
    });
  });
});

describe("groupEmailPlaceholders", () => {
  const placeholders: EmailPlaceholder[] = [
    { key: "caseId", token: "{{caseId}}", label: "Case ID", labelTh: "", category: "case", description: "", example: "" },
    { key: "customerName", token: "{{customerName}}", label: "Customer", labelTh: "", category: "customer", description: "", example: "" },
    { key: "caseStatus", token: "{{caseStatus}}", label: "Status", labelTh: "", category: "case", description: "", example: "" },
    { key: "misc", token: "{{misc}}", label: "Misc", labelTh: "", category: "", description: "", example: "" }
  ];

  it("groups by category in first-seen order, keeping backend order inside a group", () => {
    expect(groupEmailPlaceholders(placeholders).map((group) => ({
      category: group.category,
      keys: group.placeholders.map((placeholder) => placeholder.key)
    }))).toEqual([
      { category: "case", keys: ["caseId", "caseStatus"] },
      { category: "customer", keys: ["customerName"] },
      { category: "", keys: ["misc"] }
    ]);
  });

  it("returns no groups for no placeholders", () => {
    expect(groupEmailPlaceholders([])).toEqual([]);
  });
});

describe("filterEmailPlaceholders", () => {
  const placeholders: EmailPlaceholder[] = [
    { key: "caseId", token: "{{caseId}}", label: "Case ID", labelTh: "รหัสเคส", category: "case", description: "Case number", example: "" },
    { key: "customerName", token: "{{customerName}}", label: "Customer Name", labelTh: "ชื่อลูกค้า", category: "customer", description: "", example: "" }
  ];

  it("returns every placeholder for an empty term", () => {
    expect(filterEmailPlaceholders(placeholders, "")).toHaveLength(2);
    expect(filterEmailPlaceholders(placeholders, "   ")).toHaveLength(2);
  });

  it("matches the label, key, token, category and description case-insensitively", () => {
    expect(filterEmailPlaceholders(placeholders, "CASE ID").map((p) => p.key)).toEqual(["caseId"]);
    expect(filterEmailPlaceholders(placeholders, "customerName").map((p) => p.key)).toEqual(["customerName"]);
    expect(filterEmailPlaceholders(placeholders, "{{caseId}}").map((p) => p.key)).toEqual(["caseId"]);
    expect(filterEmailPlaceholders(placeholders, "customer").map((p) => p.key)).toEqual(["customerName"]);
    expect(filterEmailPlaceholders(placeholders, "number").map((p) => p.key)).toEqual(["caseId"]);
  });

  it("matches the Thai label", () => {
    expect(filterEmailPlaceholders(placeholders, "ชื่อลูกค้า").map((p) => p.key)).toEqual(["customerName"]);
  });

  it("returns nothing when no placeholder matches", () => {
    expect(filterEmailPlaceholders(placeholders, "not-a-variable")).toEqual([]);
  });
});

describe("resolveEmailPlaceholderLabel", () => {
  const placeholder: EmailPlaceholder = {
    key: "caseId",
    token: "{{caseId}}",
    label: "Case ID",
    labelTh: "รหัสเคส",
    category: "case",
    description: "",
    example: ""
  };

  it("uses the Thai label in Thai", () => {
    expect(resolveEmailPlaceholderLabel(placeholder, "th")).toBe("รหัสเคส");
  });

  it("uses the English label in English and Chinese (no Chinese label exists)", () => {
    expect(resolveEmailPlaceholderLabel(placeholder, "en")).toBe("Case ID");
    expect(resolveEmailPlaceholderLabel(placeholder, "cn")).toBe("Case ID");
  });

  it("falls back to the key when the backend provided no label", () => {
    expect(resolveEmailPlaceholderLabel({ ...placeholder, label: "", labelTh: "" }, "th")).toBe("caseId");
  });
});
