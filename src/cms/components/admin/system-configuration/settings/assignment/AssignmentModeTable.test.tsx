// The table that replaced two independent stage columns (2026-11-25, decision T1).
//
// A row is now a two-step answer: pick the assignment TARGET (PIC or CASE ASSIGNMENT),
// then its STATUS (Not set / Auto / Manual). Five behaviours are pinned here, all of
// which are silent when wrong:
//   1. the status control is inert until a target is chosen - otherwise it would write
//      an entry under a target the admin never picked;
//   2. a target with no status yet is UI state only (no entry in the document) - that
//      is decision T3, and it is what makes "Not set" expressible at all;
//   3. changing the target MOVES the sub-type and carries the status along, instead of
//      duplicating the row into two targets;
//   4. Not set removes the entry entirely, never `caseSubTypes: []`;
//   5. a sub-type never ends up under two targets.
//
// @vitest-environment jsdom
import { useState } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AssignmentModeEntry, AssignmentModeTarget } from "@/core/types/organization";
import { AssignmentModeTable } from "./AssignmentModeTable";

vi.mock("@/core/hooks/useTranslation", () => ({
  // Returning the key makes every label/aria-label assertable without a catalog.
  useTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));

vi.mock("@/cms/store/api/serviceApi", () => ({
  useGetCaseTypesSubTypesQuery: () => ({
    data: {
      data: [
        {
          typeId: "type-fire",
          en: "Fire",
          th: "ไฟ",
          sTypeId: "st-alarm",
          sTypeCode: "101",
          subTypeEn: "Alarm",
          subTypeTh: "แจ้งเหตุ",
        },
        {
          typeId: "type-fire",
          en: "Fire",
          th: "ไฟ",
          sTypeId: "st-smoke",
          sTypeCode: "102",
          subTypeEn: "Smoke",
          subTypeTh: "ควัน",
        },
        {
          typeId: "type-flood",
          en: "Flood",
          th: "น้ำท่วม",
          sTypeId: "st-water",
          sTypeCode: "201",
          subTypeEn: "Water",
          subTypeTh: "น้ำ",
        },
      ],
    },
    isLoading: false,
  }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TARGET_PIC = "settings.assignment.mode_table.column_pic";
const TARGET_ASSIGNMENT = "settings.assignment.mode_table.column_assignment";
const COL_TARGET = "settings.assignment.mode_table.column_target";
const COL_STATUS = "settings.assignment.mode_table.column_status";
const OPTION_NONE = "settings.assignment.mode_table.option_none";
const OPTION_AUTO = "settings.assignment.mode_table.option_auto";
const OPTION_MANUAL = "settings.assignment.mode_table.option_manual";

let latest: AssignmentModeEntry[] = [];
let latestPending: Record<string, AssignmentModeTarget> = {};

function Harness({ initial }: { initial: AssignmentModeEntry[] }) {
  const [entries, setEntries] = useState<AssignmentModeEntry[]>(initial);
  const [pendingTargets, setPendingTargets] = useState<Record<string, AssignmentModeTarget>>({});
  latest = entries;
  latestPending = pendingTargets;
  return (
    <AssignmentModeTable
      entries={entries}
      onChange={setEntries}
      pendingTargets={pendingTargets}
      onPendingTargetChange={(subTypeId, target) =>
        setPendingTargets((previous) => {
          const next = { ...previous };
          if (target === null) {
            delete next[subTypeId];
          } else {
            next[subTypeId] = target;
          }
          return next;
        })
      }
    />
  );
}

let container: HTMLDivElement;
let root: Root;

const mount = async (initial: AssignmentModeEntry[] = []) => {
  latest = initial;
  latestPending = {};
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<Harness initial={initial} />);
  });
};

/** The leaf row for a sub-type (group headers use `scope="colgroup"`). */
const rowFor = (label: string): HTMLTableRowElement | null =>
  Array.from(container.querySelectorAll<HTMLTableRowElement>("tbody tr")).find(
    (row) => (row.querySelector('th[scope="row"]')?.textContent ?? "").trim() === label
  ) ?? null;

const radiosIn = (group: HTMLElement | null): HTMLButtonElement[] =>
  Array.from(group?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? []);

const targetGroupOf = (row: HTMLTableRowElement | null): HTMLElement | null =>
  row?.querySelector<HTMLElement>(`[role="radiogroup"][aria-label$="${COL_TARGET}"]`) ?? null;

const statusGroupOf = (row: HTMLTableRowElement | null): HTMLElement | null =>
  row?.querySelector<HTMLElement>(`[role="radiogroup"][aria-label$="${COL_STATUS}"]`) ?? null;

const radioByLabel = (
  group: HTMLElement | null,
  labelKey: string
): HTMLButtonElement | null =>
  radiosIn(group).find((radio) => (radio.textContent ?? "").trim() === labelKey) ?? null;

const click = async (element: HTMLElement | null) => {
  await act(async () => {
    element?.click();
  });
};

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  latest = [];
  latestPending = {};
});

describe("AssignmentModeTable hierarchy", () => {
  it("groups the sub-types under their case type", async () => {
    await mount();

    const text = container.textContent ?? "";
    expect(text).toContain("Fire");
    expect(text).toContain("Flood");
    expect(text).toContain("101-Alarm");
    expect(text).toContain("201-Water");
  });

  it("collapses a group without touching the stored entries", async () => {
    const initial: AssignmentModeEntry[] = [
      { type: "pic", mode: "auto", caseSubTypes: ["st-alarm"] },
    ];
    await mount(initial);

    const fireToggle = Array.from(
      container.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")
    ).find((button) => (button.textContent ?? "").includes("Fire"));
    expect(fireToggle?.getAttribute("aria-expanded")).toBe("true");

    await click(fireToggle ?? null);

    expect(fireToggle?.getAttribute("aria-expanded")).toBe("false");
    expect(container.textContent).not.toContain("101-Alarm");
    expect(latest).toEqual(initial);
  });

  it("keeps a stored sub-type the catalogue no longer returns", async () => {
    await mount([{ type: "pic", mode: "auto", caseSubTypes: ["st-gone"] }]);

    expect(container.textContent).toContain("settings.assignment.mode_table.unknown_group");
    const orphanStatus = statusGroupOf(rowFor("settings.assignment.mode_table.unknown_sub_type: st-gone"));
    expect(radioByLabel(orphanStatus, OPTION_AUTO)?.getAttribute("aria-checked")).toBe("true");
  });
});

describe("AssignmentModeTable two-step editing", () => {
  it("keeps the status control disabled until a target is chosen", async () => {
    await mount();

    const row = rowFor("101-Alarm");
    const targetRadios = radiosIn(targetGroupOf(row));
    expect(targetRadios.length).toBe(2);
    expect(targetRadios.every((radio) => radio.getAttribute("aria-checked") === "false")).toBe(
      true
    );

    const statusRadios = radiosIn(statusGroupOf(row));
    expect(statusRadios.length).toBe(3);
    expect(statusRadios.every((radio) => radio.disabled)).toBe(true);
  });

  it("records a chosen target as pending without writing an entry", async () => {
    await mount();

    await click(radioByLabel(targetGroupOf(rowFor("101-Alarm")), TARGET_PIC));

    expect(latest).toEqual([]);
    expect(latestPending).toEqual({ "st-alarm": "pic" });
    // The status control becomes usable on the strength of the pending choice alone.
    expect(radiosIn(statusGroupOf(rowFor("101-Alarm"))).some((radio) => !radio.disabled)).toBe(
      true
    );
  });

  it("writes one entry once a status is chosen", async () => {
    await mount();

    await click(radioByLabel(targetGroupOf(rowFor("101-Alarm")), TARGET_PIC));
    await click(radioByLabel(statusGroupOf(rowFor("101-Alarm")), OPTION_AUTO));

    expect(latest).toEqual([{ type: "pic", mode: "auto", caseSubTypes: ["st-alarm"] }]);
    expect(latestPending).toEqual({});
  });

  it("moves the sub-type to the other target and carries its status along", async () => {
    await mount([{ type: "pic", mode: "auto", caseSubTypes: ["st-alarm"] }]);

    await click(radioByLabel(targetGroupOf(rowFor("101-Alarm")), TARGET_ASSIGNMENT));

    expect(latest).toEqual([
      { type: "assignment", mode: "auto", caseSubTypes: ["st-alarm"] },
    ]);
    expect(latestPending).toEqual({});
  });

  it("clears the entry when the status goes back to not set", async () => {
    await mount([{ type: "pic", mode: "auto", caseSubTypes: ["st-alarm"] }]);

    await click(radioByLabel(statusGroupOf(rowFor("101-Alarm")), OPTION_NONE));

    expect(latest).toEqual([]);
    expect(latestPending).toEqual({});
  });

  it("writes a manual status under the target that was chosen", async () => {
    await mount();

    await click(radioByLabel(targetGroupOf(rowFor("101-Alarm")), TARGET_ASSIGNMENT));
    await click(radioByLabel(statusGroupOf(rowFor("101-Alarm")), OPTION_MANUAL));

    expect(latest).toEqual([
      { type: "assignment", mode: "manual", caseSubTypes: ["st-alarm"] },
    ]);
  });

  it("moves the selection with the arrow keys in the target control", async () => {
    await mount();

    const group = targetGroupOf(rowFor("101-Alarm"));
    await act(async () => {
      group?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });

    // No selection yet -> the first option (PIC) becomes pending.
    expect(latestPending).toEqual({ "st-alarm": "pic" });
  });

  it("never puts one sub-type under two targets", async () => {
    await mount();

    await click(radioByLabel(targetGroupOf(rowFor("101-Alarm")), TARGET_PIC));
    await click(radioByLabel(statusGroupOf(rowFor("101-Alarm")), OPTION_AUTO));
    await click(radioByLabel(targetGroupOf(rowFor("101-Alarm")), TARGET_ASSIGNMENT));
    await click(radioByLabel(statusGroupOf(rowFor("101-Alarm")), OPTION_MANUAL));

    const owners = latest.filter((entry) => entry.caseSubTypes.includes("st-alarm"));
    expect(owners.length).toBe(1);
    expect(owners[0]).toEqual({
      type: "assignment",
      mode: "manual",
      caseSubTypes: ["st-alarm"],
    });
  });

  it("leaves other rows untouched when one row is edited", async () => {
    await mount([{ type: "pic", mode: "manual", caseSubTypes: ["st-water"] }]);

    await click(radioByLabel(targetGroupOf(rowFor("101-Alarm")), TARGET_PIC));
    await click(radioByLabel(statusGroupOf(rowFor("101-Alarm")), OPTION_AUTO));

    expect(latest).toEqual([
      { type: "pic", mode: "auto", caseSubTypes: ["st-alarm"] },
      { type: "pic", mode: "manual", caseSubTypes: ["st-water"] },
    ]);
  });
});
