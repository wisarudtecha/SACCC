// Wiring test for the assignment picker's capability gates.
//
// The pure rules live in `officerColumns.test.ts`; this file exists to prove the modal
// actually ASKS them - that the resolved column list drives the header and the rows, and
// that an unentitled tenant sees the single lock notice instead of an ETA/TTL column. A
// column list that is computed but not rendered would pass the pure tests and still ship
// the original bug.
//
// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Unit } from "@/cms/types/dispatch";

const entitlementState = vi.hoisted(() => ({ hasGis: false }));
// `.env` in this repo ships VITE_SHOW_ENTITLEMENT_UPSELL="false", so the real flag
// module resolves to false under vitest too. Both states matter here: the flag decides
// whether the missing column is ANNOUNCED, never whether it is missing.
const upsellState = vi.hoisted(() => ({ enabled: true }));
const settingsState = vi.hoisted(() => ({
  showWorkload: true,
  showAssignedCases: true,
  enableRecommendRanking: true,
  etaTtlInPicker: true,
}));

vi.mock("@/core/config/featureFlags", () => ({
  get ENTITLEMENT_UPSELL_ENABLED() {
    return upsellState.enabled;
  },
  CASE_IOT_ENABLED: true,
}));

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));

// `hasFeature` is the fail-closed read the modal is required to use.
vi.mock("@/core/hooks/useEntitlements", () => ({
  useEntitlements: () => ({
    hasFeature: () => entitlementState.hasGis,
    isLocked: () => !entitlementState.hasGis,
    isLoading: false,
    status: "ready",
  }),
}));

vi.mock(
  "@/cms/components/admin/system-configuration/settings/useOrgMapSettings",
  async () => {
    const { buildDefaultOrgMapSettings } = await import("@/cms/utils/orgMapSettings");
    const defaults = buildDefaultOrgMapSettings("org-1");
    return {
      useOrgMapSettings: () => ({
        loaded: {
          ...defaults,
          assignment: settingsState,
          staff: {
            ...defaults.staff,
            etaTtl: {
              ...defaults.staff.etaTtl,
              applyToAssignmentPicker: settingsState.etaTtlInPicker,
            },
          },
        },
        isLoading: false,
        isMock: false,
        isSaving: false,
        save: async () => ({ ok: true }),
      }),
    };
  }
);

// The roster query: one officer with a mappable position, so the only reason ETA/TTL
// could disappear is the entitlement gate.
const OFFICER = {
  unitId: "unit-1",
  unitName: "Officer One",
  username: "officer.one",
  deptId: "dept-1",
  sttId: "status-1",
  isLogin: true,
  locLat: "13.7563",
  locLon: "100.5018",
  locLastUpdateTime: new Date().toISOString(),
  skillLists: [],
} as unknown as Unit;

const slaState = vi.hoisted(() => ({
  pauseCalls: [] as unknown[],
  resumeCalls: [] as unknown[],
  pauseResult: { status: "0", msg: "success", data: null } as unknown,
  resumeResult: { status: "0", msg: "success", data: null } as unknown,
}));

vi.mock("@/cms/store/api/dispatch", () => ({
  useGetUnitQuery: () => ({
    data: { data: [OFFICER] },
    isLoading: false,
    error: undefined,
    refetch: () => {},
  }),
  // SLA pause / resume (the picker's own hook calls these).
  usePostPauseCaseSlaMutationMutation: () => [
    (input: unknown) => {
      slaState.pauseCalls.push(input);
      return { unwrap: () => Promise.resolve(slaState.pauseResult) };
    },
  ],
  usePostResumeCaseSlaMutationMutation: () => [
    (input: unknown) => {
      slaState.resumeCalls.push(input);
      return { unwrap: () => Promise.resolve(slaState.resumeResult) };
    },
  ],
}));

// The roster carries no person name, so the modal resolves each row's username
// through the user lookup. Mutable per test: the fallback path matters as much as
// the resolved one (a row must never render blank).
const usersState = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>> }));

vi.mock("@/core/store/api/userApi", () => ({
  useGetUsersQuery: () => ({
    data: { data: usersState.rows },
    isLoading: false,
    error: undefined,
  }),
}));

const KNOWN_USER = { username: "officer.one", firstName: "Somchai", lastName: "Jaidee", photo: "" };

// Plan 2 (2026-11-25): the modal reports the org's assignment-mode choice for the case's
// sub-type. Mutable per test, and it records the `enabled` it was called with - the
// modal is mounted (closed) on every case page, so fetching before it opens is a real
// cost a test can catch.
const assignmentModeState = vi.hoisted(() => ({
  choice: null as { target: string; mode: string } | null,
  lastEnabled: undefined as boolean | undefined,
}));

vi.mock("@/cms/components/admin/system-configuration/settings/useOrgAssignmentMode", () => ({
  useOrgAssignmentMode: (options?: { enabled?: boolean }) => {
    assignmentModeState.lastEnabled = options?.enabled;
    return {
      entries: [],
      resolve: () => assignmentModeState.choice,
      loadState: "ready",
      isLoading: false,
      isMock: false,
    };
  },
}));

import AssignOfficerModal from "./singleAssignOfficer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ETA_TTL_HEADER = "case.assign_officer_modal.eta_ttl";
const WORKLOAD_HEADER = "case.assign_officer_modal.workloads";
const LOCK_SUBTITLE = "entitlement.locked.subtitle";

let container: HTMLDivElement;
let root: Root;

function renderModal(overrides: Record<string, unknown> = {}): ReactNode {
  return (
    <AssignOfficerModal
      open
      onOpenChange={() => {}}
      caseId="case-1"
      onAssign={() => {}}
      caseData={{ caseLat: "13.75", caseLon: "100.52", caseSTypeId: "st-alarm" } as never}
      sopUnitLists={[]}
      {...overrides}
    />
  );
}

const mount = async (overrides: Record<string, unknown> = {}) => {
  await act(async () => {
    root.render(renderModal(overrides));
  });
};

/** Rendered text, header included - the lock block lives in a portal on document.body. */
const pageText = () => document.body.textContent ?? "";

beforeEach(() => {
  entitlementState.hasGis = false;
  upsellState.enabled = true;
  settingsState.showWorkload = true;
  settingsState.showAssignedCases = true;
  settingsState.enableRecommendRanking = true;
  settingsState.etaTtlInPicker = true;
  usersState.rows = [KNOWN_USER];
  assignmentModeState.choice = null;
  assignmentModeState.lastEnabled = undefined;
  localStorage.clear();
  slaState.pauseCalls.length = 0;
  slaState.resumeCalls.length = 0;
  slaState.pauseResult = { status: "0", msg: "success", data: null };
  slaState.resumeResult = { status: "0", msg: "success", data: null };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  document.body.innerHTML = "";
});

describe("AssignOfficerModal — GIS entitlement", () => {
  it("hides the ETA/TTL column and shows one lock notice for a tenant without GIS", async () => {
    await mount();

    expect(pageText()).not.toContain(ETA_TTL_HEADER);
    // Still an officer table: the non-GIS columns must survive.
    expect(pageText()).toContain(WORKLOAD_HEADER);
    // `entitlement.locked.subtitle` is the shared lock block copy, rendered exactly once.
    expect(pageText().split(LOCK_SUBTITLE)).toHaveLength(2);
  });

  it("renders the ETA/TTL column and no lock notice for an entitled tenant", async () => {
    entitlementState.hasGis = true;
    await mount();

    expect(pageText()).toContain(ETA_TTL_HEADER);
    expect(pageText()).not.toContain(LOCK_SUBTITLE);
  });

  it("still hides the column, with no notice, when the upsell flag is off", async () => {
    // The flag removes the announcement, not the gate: an unentitled tenant never gets
    // the column, whether or not the product is advertising the add-on.
    upsellState.enabled = false;
    entitlementState.hasGis = false;
    await mount();

    expect(pageText()).not.toContain(ETA_TTL_HEADER);
    expect(pageText()).not.toContain(LOCK_SUBTITLE);
  });

  it("drops the ETA/TTL column when the org turned it off for the picker, entitled or not", async () => {
    entitlementState.hasGis = true;
    settingsState.etaTtlInPicker = false;
    await mount();

    expect(pageText()).not.toContain(ETA_TTL_HEADER);
    // Entitled, so nothing to upsell - the column is simply not offered.
    expect(pageText()).not.toContain(LOCK_SUBTITLE);
  });

  it("honours the workload / assigned-cases / Recommend switches", async () => {
    settingsState.showWorkload = false;
    settingsState.showAssignedCases = false;
    settingsState.enableRecommendRanking = false;
    await mount();

    const text = pageText();
    expect(text).not.toContain(WORKLOAD_HEADER);
    expect(text).not.toContain("case.assign_officer_modal.assigned_cases");
    expect(text).not.toContain("case.assign_officer_modal.recommend_button");
  });
});

describe("AssignOfficerModal — one identity per officer", () => {
  it("labels a row with the person's name and the unit id, not the unit's own name", async () => {
    await mount();

    const text = pageText();
    // The same label the case detail renders - the two used to disagree, which is
    // what made the assignment table read as an ID.
    expect(text).toContain("Somchai Jaidee (unit-1)");
    expect(text).not.toContain(OFFICER.unitName);
  });

  it("falls back to the unit name when the lookup knows nothing about the officer", async () => {
    usersState.rows = [];
    await mount();

    expect(pageText()).toContain("Officer One (unit-1)");
  });
});

describe("AssignOfficerModal — the org's assignment mode (Plan 2)", () => {
  const NOTICE = "case.assign_officer_modal.assignment_mode.";

  it("asks for the org assignment mode only while the modal is open", async () => {
    await mount();

    expect(assignmentModeState.lastEnabled).toBe(true);
  });

  it("explains an automatic case-assignment sub-type without blocking the picker", async () => {
    assignmentModeState.choice = { target: "assignment", mode: "auto" };
    await mount();

    expect(pageText()).toContain(`${NOTICE}assignment_auto`);
    expect(pageText()).toContain(`${NOTICE}assignment_auto_override`);
    // Decision A2: the engine is not live, so the manual path must stay usable - the
    // notice annotates, it does not gate. The dialog renders in a PORTAL on
    // document.body (see the `pageText` note above), so this cannot query `container`.
    const checkboxes = Array.from(
      document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
    );
    expect(checkboxes.length).toBeGreaterThan(0);
    expect(checkboxes.some((checkbox) => !checkbox.disabled)).toBe(true);
  });

  it("says nothing for a sub-type the org never configured", async () => {
    assignmentModeState.choice = null;
    await mount();

    expect(pageText()).not.toContain(NOTICE);
  });
});

describe("AssignOfficerModal — SLA pause / resume on assigned rows", () => {
  const SLA_HEADER = "case.assign_officer_modal.sla";
  const PAUSED_UNIT_EVENT = {
    type: "pause",
    owner: "apiwat.jane",
    source: "pause-event",
    timestamp: 1_797_915_847,
    caseStatus: "S003",
    unitStatus: "S003",
    unitId: "unit-1",
  };

  const withPauses = (pauseResume: unknown[]) => ({
    caseLat: "13.75",
    caseLon: "100.52",
    caseSTypeId: "st-alarm",
    pauseResume,
  }) as never;

  it("shows no SLA header or button when the host does not allow it", async () => {
    await mount({ sopUnitLists: [{ unitId: "unit-1" }], caseData: withPauses([PAUSED_UNIT_EVENT]) });

    expect(pageText()).not.toContain(SLA_HEADER);
    expect(pageText()).not.toContain("case.sla.action.");
  });

  it("assigned row shows the paused badge + Resume for its own unit, and the header names the column", async () => {
    await mount({
      canManageSla: true,
      sopUnitLists: [{ unitId: "unit-1" }],
      caseData: withPauses([PAUSED_UNIT_EVENT]),
    });

    const text = pageText();
    expect(text).toContain(SLA_HEADER);
    // The paused-duration chip replaces the plain "SLA paused" badge.
    expect(text).not.toContain("case.sla.status.paused");
    expect(text).toContain("case.sla.action.resume");
    // This file's `t` mock echoes the key only (the interpolated copy is asserted
    // by the catalog coverage test and the Option D UI test).
    expect(text).toContain("case.sla.paused_duration");
  });

  it("a case-level pause and another unit's pause never mark this unit paused", async () => {
    await mount({
      canManageSla: true,
      sopUnitLists: [{ unitId: "unit-1" }],
      caseData: withPauses([
        { ...PAUSED_UNIT_EVENT, unitId: null },
        { ...PAUSED_UNIT_EVENT, unitId: "unit-2" },
      ]),
    });

    const text = pageText();
    expect(text).toContain(SLA_HEADER);
    expect(text).not.toContain("case.sla.status.paused");
    expect(text).toContain("case.sla.action.pause");
  });

  it("an unassigned row gets no SLA control (only assigned rows can toggle)", async () => {
    await mount({
      canManageSla: true,
      sopUnitLists: [],
      caseData: withPauses([PAUSED_UNIT_EVENT]),
    });

    expect(pageText()).toContain(SLA_HEADER);
    expect(pageText()).not.toContain("case.sla.action.");
    expect(pageText()).not.toContain("case.sla.status.paused");
  });

  it("confirming Pause SLA sends { caseId, unitId } and awaits the host refresh", async () => {
    const onSlaChanged = vi.fn(async () => {});
    await mount({
      canManageSla: true,
      sopUnitLists: [{ unitId: "unit-1" }],
      caseData: withPauses([]),
      onSlaChanged,
    });

    const trigger = Array.from(document.querySelectorAll<HTMLButtonElement>("button"))
      .find((button) => button.textContent === "case.sla.action.pause");
    expect(trigger).toBeTruthy();
    await act(async () => {
      trigger!.click();
    });
    expect(pageText()).toContain("case.sla.confirm.pause_title");
    expect(pageText()).toContain("case.sla.confirm.pause_detail");

    const confirm = Array.from(document.querySelectorAll<HTMLButtonElement>("button"))
      .filter((button) => button.textContent === "case.sla.action.pause")
      .pop();
    expect(confirm).toBeTruthy();
    await act(async () => {
      confirm!.click();
      await Promise.resolve();
    });

    expect(slaState.pauseCalls).toEqual([{ caseId: "case-1", unitId: "unit-1" }]);
    expect(onSlaChanged).toHaveBeenCalledTimes(1);
  });
});
