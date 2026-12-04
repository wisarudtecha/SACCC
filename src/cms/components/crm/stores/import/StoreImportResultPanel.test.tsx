// What Stores' result panel actually renders, driven by the real ImportStore payload.
//
// jsdom rather than node because this file must prove the RENDER, not the parsing (the
// parser has its own suite in @/cms/utils/storeImportResponse.test.ts). Three things
// are pinned here, each of them a way the panel could lie:
//
//   1. an absent counter renders a dash, never 0;
//   2. a simulated run (dryRun: true) announces that nothing was saved;
//   3. "no issues array" and "an empty array" do not render the same line.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StoreImportReport } from "@/cms/types/storeImport";
import StoreImportResultPanel from "./StoreImportResultPanel";

// The real catalog is not loaded in this suite; returning the key keeps every assertion
// about WHICH sentence was chosen, and `count` is appended so the interpolated number is
// still observable.
vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params && "count" in params ? `${key}:${String(params.count)}` : key,
    language: "en"
  })
}));

// React 19 refuses to batch `act` work without this flag, which is why every jsdom
// suite in this repo sets it.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement | null = null;

const render = async (
  result: StoreImportReport | null,
  overrides: { message?: string; onStartNew?: () => void } = {}
) => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);

  await act(async () => {
    root?.render(
      <StoreImportResultPanel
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

/** The real response (2026-12-04): one row, updated, nothing created. */
const REAL_REPORT: StoreImportReport = {
  counts: { total: 1, created: 0, updated: 1, skipped: 0, failed: 0, areaMatched: 1 },
  issuesCount: 0,
  dryRun: false
};

describe("StoreImportResultPanel", () => {
  it("shows every counter the server sent, a 0 included", async () => {
    const el = await render(REAL_REPORT);

    for (const field of ["total", "created", "updated", "skipped", "failed", "areaMatched"]) {
      expect(el.textContent).toContain(`crud.store.import.summary.${field}`);
    }

    const values = Array.from(el.querySelectorAll("dd")).map(node => node.textContent);
    expect(values).toEqual(["1", "0", "1", "0", "0", "1"]);
  });

  it("renders a dash, never 0, for a counter the server did not send", async () => {
    const el = await render({ counts: { total: 5 }, issuesCount: null, dryRun: null });

    // Every tile is drawn in the confirmed order, so a partial response still produces
    // the full grid; the five the server did not send are dashes.
    const values = Array.from(el.querySelectorAll("dd")).map(node => node.textContent);
    expect(values).toEqual(["5", "—", "—", "—", "—", "—"]);
    expect(values).not.toContain("0");

    // The tooltip is what tells a screen reader (and a hovering user) why it is empty.
    const dashTitles = Array.from(el.querySelectorAll("dd"))
      .map(node => node.getAttribute("title"))
      .filter(Boolean);
    expect(dashTitles).toEqual(Array(5).fill("crud.store.import.report.not_reported"));
  });

  it("warns that nothing was saved when the server reports a dry run", async () => {
    const dry = await render({ counts: { total: 1 }, issuesCount: null, dryRun: true });
    expect(dry.textContent).toContain("crud.store.import.report.dry_run_title");

    const real = await render(REAL_REPORT);
    expect(real.textContent).not.toContain("crud.store.import.report.dry_run_title");
  });

  it("stays silent about the dry run when the server did not say", async () => {
    const unknown = await render({ counts: { total: 1 }, issuesCount: null, dryRun: null });
    expect(unknown.textContent).not.toContain("crud.store.import.report.dry_run_title");
  });

  it("tells an empty issues list apart from no list at all", async () => {
    const none = await render({ counts: { total: 1 }, issuesCount: 0, dryRun: false });
    // "0 issues" is the server's own measurement, so it is shown...
    expect(none.textContent).toContain("crud.store.import.report.issues:0");
    // ...but there is no detail to explain.
    expect(none.textContent).not.toContain("crud.store.import.report.issues_detail_pending");

    const silent = await render({ counts: { total: 1 }, issuesCount: null, dryRun: false });
    expect(silent.textContent).not.toContain("crud.store.import.report.issues");
  });

  it("says the issue detail is not displayed when the server listed some", async () => {
    const el = await render({ counts: { total: 3 }, issuesCount: 2, dryRun: false });

    expect(el.textContent).toContain("crud.store.import.report.issues:2");
    expect(el.textContent).toContain("crud.store.import.report.issues_detail_pending:2");
  });

  it("still renders a plain success when the response carried no counters", async () => {
    const el = await render(null, { message: "อัปโหลดและประมวลผลไฟล์เรียบร้อยแล้ว" });

    expect(el.textContent).toContain("common.file_import.success.title");
    expect(el.textContent).toContain("อัปโหลดและประมวลผลไฟล์เรียบร้อยแล้ว");
    expect(el.querySelectorAll("dd")).toHaveLength(0);
    expect(el.textContent).toContain("common.file_import.action.start_new");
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
