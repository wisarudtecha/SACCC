// What the Loop Email result panel actually renders, driven by the payload the mock
// documents (2,492 rows, 121 unmatched districts, 2 listed issues).
//
// jsdom because this proves the RENDER; the parsing has its own suite in
// @/cms/utils/storeLoopEmailImportResponse.test.ts. Four ways the panel could mislead,
// each pinned below:
//
//   1. an absent count drawn as 0 (it must be a dash);
//   2. `notFound` collapsed into `failed` (they are fixed by different people);
//   3. a capped issue list that looks complete;
//   4. a simulation announced as a completed update.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StoreLoopEmailImportReport } from "@/cms/types/storeLoopEmailImport";
import LoopEmailImportResultPanel from "./LoopEmailImportResultPanel";

// The real catalog is not loaded here; the key plus its interpolated values keeps every
// assertion about WHICH sentence was chosen and with what numbers.
vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}[${Object.values(params).join(",")}]` : key,
    language: "en"
  })
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement | null = null;

const render = async (
  result: StoreLoopEmailImportReport | null,
  overrides: { message?: string; onStartNew?: () => void } = {}
) => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);

  await act(async () => {
    root?.render(
      <LoopEmailImportResultPanel
        result={result}
        message={overrides.message ?? "done"}
        onStartNew={overrides.onStartNew ?? (() => {})}
      />
    );
  });

  return container;
};

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  root = null;
  container = null;
});

const REAL_REPORT: StoreLoopEmailImportReport = {
  counts: { total: 2492, updated: 2371, notFound: 121, failed: 0 },
  issues: [
    {
      row: 2264,
      distId: "110035",
      status: "notFound",
      error: "no existing store with this District ID"
    },
    {
      row: 2271,
      distId: "110159",
      status: "notFound",
      error: "no existing store with this District ID"
    }
  ],
  dryRun: false
};

describe("LoopEmailImportResultPanel", () => {
  it("shows the four counters the server sent", async () => {
    const el = await render(REAL_REPORT);

    for (const field of ["total", "updated", "notFound", "failed"]) {
      expect(el.textContent).toContain(`crud.store.loopEmailImport.summary.${field}`);
    }

    const values = Array.from(el.querySelectorAll("dd")).map(node => node.textContent);
    expect(values).toEqual(["2,492", "2,371", "121", "0"]);
  });

  it("keeps notFound and failed as separate tiles", async () => {
    const el = await render(REAL_REPORT);
    const tiles = Array.from(el.querySelectorAll("dt")).map(node => node.textContent);

    expect(tiles).toEqual([
      "crud.store.loopEmailImport.summary.total",
      "crud.store.loopEmailImport.summary.updated",
      "crud.store.loopEmailImport.summary.notFound",
      "crud.store.loopEmailImport.summary.failed"
    ]);
  });

  it("colours a counter only when it is actually non-zero", async () => {
    const el = await render(REAL_REPORT);
    const classes = Array.from(el.querySelectorAll("dd")).map(node => node.className);

    // updated > 0 -> green, notFound > 0 -> amber, failed = 0 -> neutral (a red 0 reads
    // as a problem that is not there).
    expect(classes[1]).toContain("text-green-700");
    expect(classes[2]).toContain("text-amber-700");
    expect(classes[3]).toContain("text-gray-800");
  });

  it("renders a dash, never 0, for a counter the server did not send", async () => {
    const el = await render({ counts: { total: 7 }, issues: null, dryRun: null });

    const values = Array.from(el.querySelectorAll("dd")).map(node => node.textContent);
    expect(values).toEqual(["7", "—", "—", "—"]);

    const titles = Array.from(el.querySelectorAll("dd"))
      .map(node => node.getAttribute("title"))
      .filter(Boolean);
    expect(titles).toEqual(
      Array(3).fill("crud.store.loopEmailImport.report.not_reported")
    );
  });

  it("lists the refused rows with the server's own reason", async () => {
    const el = await render(REAL_REPORT);

    expect(el.textContent).toContain("crud.store.loopEmailImport.report.issues_title[2]");
    expect(el.textContent).toContain("crud.store.loopEmailImport.report.issue_row[2,264]");
    expect(el.textContent).toContain("110035");
    expect(el.textContent).toContain("no existing store with this District ID");
  });

  it("says the list is partial when it is shorter than the rows not applied", async () => {
    // The real response reported 121 unmatched districts and listed 2 - so the list must
    // never be presented as the complete set.
    const el = await render(REAL_REPORT);

    expect(el.textContent).toContain(
      "crud.store.loopEmailImport.report.issues_partial[2,121]"
    );
  });

  it("does not claim a partial list when the numbers agree", async () => {
    const el = await render({
      counts: { total: 2, updated: 1, notFound: 1, failed: 0 },
      issues: [{ row: 2, distId: "110035", status: "notFound", error: "no store" }],
      dryRun: false
    });

    expect(el.textContent).not.toContain("crud.store.loopEmailImport.report.issues_partial");
  });

  it("caps the list and says how many were not shown", async () => {
    const issues = Array.from({ length: 7 }, (_, index) => ({
      row: index + 1,
      distId: `11000${index}`,
      error: "no existing store with this District ID"
    }));

    const el = await render({
      counts: { total: 7, updated: 0, notFound: 7, failed: 0 },
      issues,
      dryRun: false
    });

    const rendered = el.querySelectorAll("li");
    expect(rendered).toHaveLength(5);
    expect(el.textContent).toContain("crud.store.loopEmailImport.report.issues_more[2]");
  });

  it("tells an empty issue list apart from no list at all", async () => {
    const empty = await render({
      counts: { total: 2, updated: 2, notFound: 0, failed: 0 },
      issues: [],
      dryRun: false
    });
    expect(empty.textContent).toContain("crud.store.loopEmailImport.report.issues_title[0]");
    expect(empty.textContent).toContain("crud.store.loopEmailImport.report.issues_empty");

    const silent = await render({ counts: { total: 2 }, issues: null, dryRun: null });
    expect(silent.textContent).not.toContain("crud.store.loopEmailImport.report.issues_title");
  });

  it("warns that nothing was saved when the server reports a dry run", async () => {
    const dry = await render({ ...REAL_REPORT, dryRun: true });
    expect(dry.textContent).toContain("crud.store.loopEmailImport.report.dry_run_title");

    const real = await render(REAL_REPORT);
    expect(real.textContent).not.toContain("crud.store.loopEmailImport.report.dry_run_title");
  });

  it("still renders a plain success when the response carried no counters", async () => {
    const el = await render(null, { message: "อัปโหลดและประมวลผลไฟล์เรียบร้อยแล้ว" });

    expect(el.textContent).toContain("common.file_import.success.title");
    expect(el.textContent).toContain("อัปโหลดและประมวลผลไฟล์เรียบร้อยแล้ว");
    expect(el.querySelectorAll("dd")).toHaveLength(0);
  });

  it("hands the reset action to the start-new button", async () => {
    const onStartNew = vi.fn();
    const el = await render(REAL_REPORT, { onStartNew });

    const button = Array.from(el.querySelectorAll("button")).find(node =>
      node.textContent?.includes("common.file_import.action.start_new")
    );
    expect(button).toBeDefined();

    await act(async () => {
      button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onStartNew).toHaveBeenCalledTimes(1);
  });
});
