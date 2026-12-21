// Regression tests for the Organization Settings page shell.
//
// These supersede `map/MapSettingsSection.test.tsx`: the loading gate and the Save
// button moved from the section into this shell when the page was collapsed onto ONE
// form (the backend stores map + assignment as a single JSON document, so a save
// replaces the whole value). Three contracts are pinned here:
//
//   1. THE PLACEHOLDER IS TRANSIENT AND FIRST-LOAD ONLY. It once was a hardcoded
//      `isLoading: true`, leaving the page on its skeleton forever; and a later
//      refetch (every save invalidates the tag) must not unmount the form, because
//      unmounting discards the admin's edits, the validation errors and the open
//      disclosures.
//   2. ONE SAVE, ONE DOCUMENT. Clicking Save must hand BOTH sections to the hook -
//      a section-only body would erase the other half on the server.
//   3. A DOCUMENT THAT COULD NOT BE READ IS NOT SAVEABLE. `loaded` falls back to
//      schema defaults on a failed read, so an enabled Save would overwrite the
//      stored settings with defaults.
//
// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrgConfigPropertiesDoc } from "@/core/types/organization";
import { API_CONFIG } from "@/core/config/api";
import {
  getMapRuntimeConfig,
  resetMapRuntimeConfig,
} from "@/cms/components/case/createCase/map/mapRuntimeConfig";
import OrganizationSettingsManagement from "./OrganizationSettingsManagement";

const state = vi.hoisted(() => ({
  loadState: "loading" as "loading" | "ready" | "empty" | "error",
  loadError: "",
  savedDoc: null as unknown,
  /** The document the mocked hook returns - tests may edit it before rendering. */
  loaded: null as unknown,
}));

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));

vi.mock("@/core/hooks/useToast", () => ({
  useToast: () => ({ toasts: [], addToast: () => "toast-1", removeToast: () => {} }),
}));

// Entitlements live in a context provider this test does not mount; the gate's own
// behaviour is covered elsewhere, so it is reduced to a passthrough here.
vi.mock("@/core/components/entitlements/EntitlementGate", () => ({
  EntitlementGate: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

// The shell reads `hasFeature` to decide which sections are editable and which tabs
// exist (settingsSectionAccess.ts). Default: the tenant holds everything; one case
// below takes `entitlement.cad` away to prove a locked section cannot block a Save.
const entitlementState = vi.hoisted(() => ({ locked: [] as string[] }));

vi.mock("@/core/hooks/useEntitlements", () => ({
  useEntitlements: () => ({
    hasFeature: (feature: string) => !entitlementState.locked.includes(feature),
  }),
}));

// The Layers section quotes how many Places one page holds (D9/D17), which is an
// RTK Query read and therefore needs a store this test does not mount. Its
// behaviour is covered where the Places data is actually consumed; here it only has
// to answer.
vi.mock("@/cms/store/api/placesApi", () => ({
  useGetPlacesQuery: () => ({ data: { data: [] }, isLoading: false, isError: false }),
}));

// `SmartRoutingSettings` reads the case types that feed its sub-type list, and the
// assignment-mode table groups its rows by the same catalogue. RTK's `useQuery` needs a
// store this test does not mount, so it answers with ONE sub-type (enough for the
// two-step cases below to have a row to click).
vi.mock("@/cms/store/api/serviceApi", () => ({
  useGetCaseTypesSubTypesQuery: () => ({
    data: {
      data: [
        {
          typeId: "type-1",
          en: "Fire",
          th: "ไฟ",
          sTypeId: "s-type-1",
          sTypeCode: "101",
          subTypeEn: "Alarm",
          subTypeTh: "แจ้งเหตุ",
        },
      ],
    },
  }),
}));

vi.mock("./useOrgConfigProperties", async () => {
  const { buildDefaultOrgConfigProperties } = await import("@/cms/utils/orgConfigProperties");
  // Built ONCE: the shell re-seeds its form from `loaded`, so a fresh object per
  // render would loop forever through the `[loaded]` effect.
  const loaded = buildDefaultOrgConfigProperties("org-1");
  state.loaded = loaded;
  return {
    useOrgConfigProperties: () => ({
      loaded,
      rawDocument: {},
      savedMeta: {},
      loadState: state.loadState,
      loadError: state.loadError,
      isLoading: state.loadState === "loading",
      isFetching: false,
      isMock: false,
      isSaving: false,
      save: async (doc: OrgConfigPropertiesDoc) => {
        state.savedDoc = doc;
        return { ok: true };
      },
      reload: () => {},
    }),
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SAVE_LABEL = "settings.actions.save";

let container: HTMLDivElement;
let root: Root;

const render = async () => {
  await act(async () => {
    root.render(<OrganizationSettingsManagement />);
  });
};

const mount = () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
};

const isPlaceholderShowing = () => container.querySelector(".animate-pulse") !== null;
const hasForm = () => (container.textContent ?? "").includes(SAVE_LABEL);

const findButton = (label: string): HTMLButtonElement | null =>
  Array.from(container.querySelectorAll("button")).find(
    (button) => (button.textContent ?? "").trim() === label
  ) ?? null;

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  state.loadState = "loading";
  state.loadError = "";
  state.savedDoc = null;
  entitlementState.locked = [];
  // The document is shared across cases in this file: put the assignment half back.
  const doc = state.loaded as OrgConfigPropertiesDoc | null;
  if (doc) {
    doc.assignmentRules.routingModes.skillBased = false;
    // Also reset: one case turns it on to prove "auto is saveable once a criterion
    // exists", and a later case would otherwise inherit a criterion it never selected.
    doc.assignmentRules.routingModes.unitProperty = false;
    doc.assignmentMode = [];
    doc.mapSettings.general.mapProvider = null;
  }
  resetMapRuntimeConfig();
});

describe("OrganizationSettingsManagement loading gate", () => {
  it("shows the placeholder only while the first load is in flight", async () => {
    mount();

    await render();
    expect(isPlaceholderShowing()).toBe(true);
    expect(hasForm()).toBe(false);

    // The request settles (a missing key settles as well - that is the point).
    state.loadState = "ready";
    await render();

    expect(isPlaceholderShowing()).toBe(false);
    expect(hasForm()).toBe(true);
  });

  it("keeps the form mounted while a later refetch is in flight", async () => {
    mount();

    state.loadState = "ready";
    await render();
    expect(hasForm()).toBe(true);

    // Every save invalidates the "OrgSettings" tag, so this is the real post-save
    // state: the form must survive it.
    state.loadState = "loading";
    await render();

    expect(isPlaceholderShowing()).toBe(false);
    expect(hasForm()).toBe(true);
  });
});

describe("OrganizationSettingsManagement save contract", () => {
  it("saves both sections as one document", async () => {
    mount();

    state.loadState = "ready";
    await render();

    const saveButton = findButton(SAVE_LABEL);
    expect(saveButton).not.toBeNull();

    await act(async () => {
      saveButton?.click();
    });

    const saved = state.savedDoc as OrgConfigPropertiesDoc | null;
    expect(saved).not.toBeNull();
    // The whole point of the single form: a save carries the other half too.
    expect(saved?.mapSettings).toBeDefined();
    expect(saved?.assignmentRules).toBeDefined();
    expect(saved?.assignmentRules.routingModes.areaBased).toBe(false);
  });

  it("disables Save when the stored document could not be read", async () => {
    mount();

    state.loadState = "error";
    state.loadError = "gateway exploded";
    await render();

    const saveButton = findButton(SAVE_LABEL);
    expect(saveButton).not.toBeNull();
    expect(saveButton?.disabled).toBe(true);
    // The reason has to be visible, not implied by a greyed-out button.
    expect(container.textContent).toContain("settings.shell.load_error.title");
    expect(container.textContent).toContain("gateway exploded");
  });

  it("tells the admin when nothing has been stored yet", async () => {
    mount();

    state.loadState = "empty";
    await render();

    expect(container.textContent).toContain("settings.shell.not_saved_yet.title");
    expect(findButton(SAVE_LABEL)?.disabled).toBe(false);
  });
});

describe("OrganizationSettingsManagement staff modes (Phase C2)", () => {
  it("shows Staff Routing's Automatic option as unavailable, with the reason", async () => {
    mount();

    state.loadState = "ready";
    await render();

    // Three Auto/Manual selects, in MODE_LABEL_KEYS order: routing, etaTtl, tracking.
    const autoOptions = Array.from(
      container.querySelectorAll<HTMLOptionElement>('option[value="auto"]')
    );
    expect(autoOptions).toHaveLength(3);
    // D2/D8: routing has no engine, so Automatic is unpickable - but the field
    // stays visible and a saved `auto` value still displays.
    expect(autoOptions[0].disabled).toBe(true);
    expect(autoOptions[1].disabled).toBe(false);
    expect(autoOptions[2].disabled).toBe(false);
    expect(container.textContent).toContain(
      "settings.map.field.staff_routing.auto_unavailable"
    );
  });
});

describe("OrganizationSettingsManagement assignment section (2026-11-19 contract)", () => {
  it("saves with no routing criterion selected - the org-wide mode rule is gone", async () => {
    // The old rule ("Automatic with no criterion is an error") anchored on
    // `assignmentRules.mode`, which the 2026-11-19 contract removed. Blocking Save
    // here now would make a fresh organisation unable to save at all; the equivalent
    // check belongs to `assignmentMode[]`, which is not part of this sub-document.
    mount();
    const doc = state.loaded as OrgConfigPropertiesDoc;
    doc.assignmentRules.routingModes.skillBased = false;

    state.loadState = "ready";
    await render();

    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(state.savedDoc).not.toBeNull();
  });

  it("still states that the routing engine is not live", async () => {
    // Decision D18 survives the contract change: the copy promises automatic routing
    // and nothing consumes these values yet, so the note moved with it from the
    // removed mode switch to the criteria card.
    mount();

    state.loadState = "ready";
    await render();

    await act(async () => {
      findButton("settings.section.assignment_rules")?.click();
    });

    expect(container.textContent).toContain(
      "settings.assignment.field.mode.engine_unavailable"
    );
  });

  it("blocks Save when a sub-type is staged auto with no routing criterion", async () => {
    // The rule that replaced the retired `assignmentRules.mode` check: "auto" with no
    // criterion claims the system will route and defines no way to.
    mount();
    const doc = state.loaded as OrgConfigPropertiesDoc;
    doc.assignmentMode = [{ type: "pic", mode: "auto", caseSubTypes: ["s-type-1"] }];
    doc.assignmentRules.routingModes.skillBased = false;

    state.loadState = "ready";
    await render();

    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(state.savedDoc).toBeNull();
    // Brought to the front, with the reason visible.
    expect(container.textContent).toContain("settings.assignment.mode_table.title");
    expect(container.textContent).toContain(
      "settings.assignment.validation.no_criteria_selected"
    );
  });

  it("saves once a criterion exists for the auto staging", async () => {
    mount();
    const doc = state.loaded as OrgConfigPropertiesDoc;
    doc.assignmentMode = [{ type: "assignment", mode: "auto", caseSubTypes: ["s-type-1"] }];
    doc.assignmentRules.routingModes.unitProperty = true;

    state.loadState = "ready";
    await render();

    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(state.savedDoc).not.toBeNull();
    expect((state.savedDoc as OrgConfigPropertiesDoc).assignmentMode).toEqual([
      { type: "assignment", mode: "auto", caseSubTypes: ["s-type-1"] },
    ]);
  });
});

describe("OrganizationSettingsManagement entitlement-gated sections", () => {
  // The trap this pins: once a section's form is gated, its validation errors are ones
  // the admin can neither see nor fix. Running them anyway leaves Save inert with no
  // visible reason - the same bug the map section would have had when it was gated.
  it("a locked section's validation cannot block the Save", async () => {
    entitlementState.locked = ["entitlement.cad"];
    mount();
    const doc = state.loaded as OrgConfigPropertiesDoc;
    doc.assignmentMode = [{ type: "pic", mode: "auto", caseSubTypes: ["s-type-1"] }];
    doc.assignmentRules.routingModes.skillBased = false;

    state.loadState = "ready";
    await render();

    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(state.savedDoc).not.toBeNull();
    expect(container.textContent).not.toContain(
      "settings.assignment.validation.no_criteria_selected"
    );
  });

  it("the same document is refused while the tenant holds the feature", async () => {
    // The control case: identical document, nothing locked. If this saved too, the
    // previous assertion would prove nothing about gating.
    mount();
    const doc = state.loaded as OrgConfigPropertiesDoc;
    doc.assignmentMode = [{ type: "pic", mode: "auto", caseSubTypes: ["s-type-1"] }];
    doc.assignmentRules.routingModes.skillBased = false;

    state.loadState = "ready";
    await render();

    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(state.savedDoc).toBeNull();
  });

  it("drops the Assignment Rules tab when the section is locked and upsells are off", async () => {
    // This repo's `.env` sets VITE_SHOW_ENTITLEMENT_UPSELL="false", so a locked section
    // must not keep a tab: its pane would be empty, which reads as a broken page rather
    // than as a hidden feature. With the flag on, the tab stays and shows the lock panel
    // (settingsSectionAccess.test.ts covers that branch).
    entitlementState.locked = ["entitlement.cad"];
    mount();

    state.loadState = "ready";
    await render();

    expect(findButton("settings.section.assignment_rules")).toBeNull();
    // The ungated section is still reachable.
    expect(findButton("settings.section.subscription")).not.toBeNull();
  });

  it("restores the tab as soon as the tenant holds the feature", async () => {
    mount();

    state.loadState = "ready";
    await render();

    expect(findButton("settings.section.assignment_rules")).not.toBeNull();
  });
});

describe("OrganizationSettingsManagement applies the saved provider (no reload)", () => {
  it("puts the provider the admin just saved into force for this session", async () => {
    // The real env has no Longdo key in tests, which would make the store fall back
    // and the assertion meaningless.
    (API_CONFIG as unknown as { LONGDO_API_KEY: string }).LONGDO_API_KEY = "test-key";
    mount();
    const doc = state.loaded as OrgConfigPropertiesDoc;
    doc.mapSettings.general.mapProvider = "longdo";

    state.loadState = "ready";
    await render();

    expect(getMapRuntimeConfig().provider).toBe("arcgis");

    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    // Most settings refresh themselves through the invalidated RTK tag; the provider
    // lives in a resolve-once store, so the shell has to apply it explicitly.
    // Otherwise the admin would have to reload the page to see what they chose.
    expect(getMapRuntimeConfig().provider).toBe("longdo");
    expect(getMapRuntimeConfig().requestedProvider).toBe("longdo");
  });
});

// Decision T1/T3: the assignment target is chosen before its status, and a target with
// no status has no document representation. It still has to survive a tab switch and
// reach the dirty flag, or the admin loses it without a warning - and it must NOT be
// written, because "target chosen, status not set" is not a stored state.
describe("OrganizationSettingsManagement assignment target step (2026-11-25)", () => {
  const TARGET_GROUP = "settings.assignment.mode_table.column_target";
  const TARGET_PIC = "settings.assignment.mode_table.column_pic";

  const targetGroup = (): HTMLElement | null =>
    container.querySelector<HTMLElement>(`[role="radiogroup"][aria-label$="${TARGET_GROUP}"]`);

  const picRadio = (): HTMLButtonElement | null =>
    Array.from(targetGroup()?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? []).find(
      (radio) => (radio.textContent ?? "").trim() === TARGET_PIC
    ) ?? null;

  const openAssignmentTab = async () => {
    await act(async () => {
      findButton("settings.section.assignment_rules")?.click();
    });
  };

  it("counts a chosen-but-unset target as unsaved work", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openAssignmentTab();

    expect(picRadio()).not.toBeNull();

    await act(async () => {
      picRadio()?.click();
    });

    expect(container.textContent).toContain("settings.shell.dirty");
    expect(findButton(SAVE_LABEL)?.disabled).toBe(false);
  });

  it("keeps the pending target while the admin switches tabs and comes back", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openAssignmentTab();

    await act(async () => {
      picRadio()?.click();
    });
    // Switch away and back: the section unmounts, so only the shell can remember.
    await act(async () => {
      findButton("settings.section.map")?.click();
    });
    await openAssignmentTab();

    const checked = Array.from(
      targetGroup()?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? []
    ).find((radio) => radio.getAttribute("aria-checked") === "true");
    expect((checked?.textContent ?? "").trim()).toBe(TARGET_PIC);
  });

  it("does not send a target-only choice in the saved document", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openAssignmentTab();

    await act(async () => {
      picRadio()?.click();
    });
    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(state.savedDoc).not.toBeNull();
    expect((state.savedDoc as OrgConfigPropertiesDoc).assignmentMode).toEqual([]);
  });

  it("drops the pending target once the document is saved", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openAssignmentTab();

    await act(async () => {
      picRadio()?.click();
    });
    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(container.textContent).not.toContain("settings.shell.dirty");
  });
});

// Decision T7 (2026-11-25): the per-row "choose an assignment mode" line used to be
// permanent, on every one of 67 rows. It is now a WARNING raised by the Save attempt
// only - and it does not block, because a tenant with nothing configured must still be
// able to save (the rule that already lets "manual only" through).
describe("OrganizationSettingsManagement target warning (2026-11-25)", () => {
  const TARGET_REQUIRED = "settings.assignment.mode_table.target_required";

  const openAssignmentTab = async () => {
    await act(async () => {
      findButton("settings.section.assignment_rules")?.click();
    });
  };

  it("shows no warning before a Save is attempted", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openAssignmentTab();

    expect(container.textContent).not.toContain(TARGET_REQUIRED);
  });

  it("warns about the unset row after Save, and still saves", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openAssignmentTab();

    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(container.textContent).toContain(TARGET_REQUIRED);
    // Warn-only: the document still went to the server.
    expect(state.savedDoc).not.toBeNull();
  });

  it("clears the warning when the edit is cancelled", async () => {
    mount();
    const doc = state.loaded as OrgConfigPropertiesDoc;
    // An "auto" staging with no routing criterion blocks the Save (the older rule), so
    // the form stays dirty and Cancel stays available. The id is not in the mocked
    // catalogue, which leaves the catalogue's own row with no target - so this case has
    // BOTH kinds of message on screen at once, which is the interaction worth pinning.
    doc.assignmentMode = [{ type: "pic", mode: "auto", caseSubTypes: ["s-type-gone"] }];
    // No criterion may be ticked, or the "auto" staging no longer blocks the Save.
    doc.assignmentRules.routingModes.skillBased = false;
    doc.assignmentRules.routingModes.unitProperty = false;
    state.loadState = "ready";
    await render();
    await openAssignmentTab();

    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(state.savedDoc).toBeNull();
    expect(container.textContent).toContain(
      "settings.assignment.validation.no_criteria_selected"
    );
    expect(container.textContent).toContain(TARGET_REQUIRED);

    // Make the form dirty without answering the catalogue row: move the orphan entry to
    // the other target. Cancel is only offered while there is something to discard.
    const orphanTargetGroup = Array.from(
      container.querySelectorAll<HTMLElement>('[role="radiogroup"]')
    ).find((group) =>
      (group.getAttribute("aria-label") ?? "").startsWith(
        "settings.assignment.mode_table.unknown_sub_type:"
      )
    );
    const assignmentRadio = Array.from(
      orphanTargetGroup?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? []
    ).find(
      (radio) =>
        (radio.textContent ?? "").trim() ===
        "settings.assignment.mode_table.column_assignment"
    );
    await act(async () => {
      assignmentRadio?.click();
    });

    await act(async () => {
      findButton("settings.actions.cancel")?.click();
    });

    expect(container.textContent).not.toContain(TARGET_REQUIRED);
    expect(container.textContent).not.toContain(
      "settings.assignment.validation.no_criteria_selected"
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Email (SMTP) integration tab — 2026-12-15
//
// The mail integration lives at its OWN endpoint (`/organization/integrations/email`), not inside
// the `org.config.properties` document this page saves. Two consequences are pinned here:
//
//   1. The tab is `editable: false`, so the page-level Save bar must NOT render — the section owns
//      its Save. Exactly one Save control may exist on screen, never two.
//   2. Tabs unmount, so the section's draft is held by the shell. Typing a host and switching to
//      another tab must not silently discard it (the same class of bug the pending-target state
//      already exists to prevent).
//
// A test that renders only the map tab proves nothing about this one: the branch switch itself is
// asserted.
// ─────────────────────────────────────────────────────────────────────────────────────────────

const emailState = vi.hoisted(() => ({
  data: { status: "0", msg: "Success", data: null } as unknown,
  queryLoading: false,
  isError: false,
  error: undefined as unknown,
  lastMutationArg: undefined as unknown,
  mutationResponse: { status: "0", msg: "Success", data: null } as unknown,
}));

vi.mock("@/core/hooks/useAuth", () => ({
  useAuth: () => ({ state: { user: { orgId: "org-1" } } }),
}));

vi.mock("@/core/store/api/emailIntegrationApi", () => ({
  useGetEmailIntegrationQuery: () => ({
    currentData: emailState.data,
    isLoading: emailState.queryLoading,
    isFetching: false,
    isError: emailState.isError,
    error: emailState.error,
    refetch: () => undefined,
  }),
  useSetEmailIntegrationMutation: () => [
    (arg: unknown) => {
      emailState.lastMutationArg = arg;
      return { unwrap: async () => emailState.mutationResponse };
    },
    { isLoading: false },
  ],
  useTestEmailIntegrationMutation: () => [
    () => ({
      unwrap: async () => ({
        status: "0",
        msg: "Success",
        data: { smtp: { ok: true, latencyMs: 1 } },
        desc: "",
      }),
    }),
    { isLoading: false },
  ],
}));

const EMAIL_TAB = "settings.section.email";
const MAP_TAB = "settings.section.map";

const openEmailTab = async () => {
  await act(async () => {
    findButton(EMAIL_TAB)?.click();
  });
};

const typeIntoEmailHost = async (value: string) => {
  const host = container.querySelector<HTMLInputElement>("#email-host");
  if (!host) {
    throw new Error("the Email tab did not render the host field");
  }
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setter?.call(host, value);
    host.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

describe("OrganizationSettingsManagement email integration tab (2026-12-15)", () => {
  afterEach(() => {
    emailState.data = { status: "0", msg: "Success", data: null };
    emailState.queryLoading = false;
    emailState.isError = false;
    emailState.error = undefined;
    emailState.lastMutationArg = undefined;
  });

  it("renders the SMTP form on the Email tab", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openEmailTab();

    expect(container.querySelector("#email-host")).not.toBeNull();
    expect(container.querySelector("#email-from-email")).not.toBeNull();
    expect(container.textContent).toContain("settings.email.group.title");
  });

  it("keeps an email draft when the admin switches tabs and comes back", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openEmailTab();

    await typeIntoEmailHost("smtp.draft.test");

    await act(async () => {
      findButton(MAP_TAB)?.click();
    });
    await openEmailTab();

    expect(container.querySelector<HTMLInputElement>("#email-host")?.value).toBe("smtp.draft.test");
  });

  it("counts the draft as unsaved work for the page", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openEmailTab();
    await typeIntoEmailHost("smtp.draft.test");

    // The dirty indicator lives in the document sections' footer, so it is read from there.
    await act(async () => {
      findButton(MAP_TAB)?.click();
    });

    expect(container.textContent).toContain("settings.shell.dirty");
  });

  it("offers exactly one Save on the Email tab", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openEmailTab();

    const saveButtons = Array.from(container.querySelectorAll("button")).filter(
      (button) => (button.textContent ?? "").trim() === SAVE_LABEL
    );
    expect(saveButtons).toHaveLength(1);
  });

  it("blocks the email Save when the stored settings could not be read", async () => {
    mount();
    state.loadState = "ready";
    emailState.data = {
      status: "401",
      msg: "Unauthorized",
      data: null,
      desc: "Missing Authorization header",
    };
    await render();
    await openEmailTab();

    expect(container.textContent).toContain("settings.email.banner.load_failed.title");
    expect(container.textContent).toContain("Missing Authorization header");
    expect(findButton(SAVE_LABEL)?.disabled).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Escalation tab — 2026-12-17
//
// The escalation settings live under their OWN config-property key
// (`org.escalation.email.external`), so like the Email tab this section is `editable: false` and
// owns its Save. What is pinned here:
//
//   1. The tab renders, and the branch really switched (its own controls are on screen).
//   2. Exactly one Save exists on it - the page-level Save belongs to `org.config.properties`.
//   3. Tabs unmount, so the shell holds the draft: switching away and back keeps it.
//   4. The first save CREATES the key; once a row exists the same click SETS it.
//   5. A maxLimit the form cannot accept is refused BEFORE any request goes out.
//   6. A read that failed keeps the section's Save disabled.
//
// A test that renders only the map tab proves nothing about this one.
// ─────────────────────────────────────────────────────────────────────────────────────────────

const ESCALATION_TAB = "settings.section.escalation";

const escalationState = vi.hoisted(() => ({
  data: undefined as unknown,
  isError: false,
  error: undefined as unknown,
  createdArg: undefined as unknown,
  setArg: undefined as unknown,
}));

/** What `GetConfigPropertyByKey` answers for a key that was never saved. */
const ESCALATION_NOT_STORED = {
  status: "-1",
  msg: "Failure",
  data: null,
  desc: "Config property not found",
};

/** The captured unauthenticated answer (staging, 2026-12-15). */
const ESCALATION_UNAUTHORIZED = {
  status: "401",
  msg: "Unauthorized",
  data: null,
  desc: "Missing Authorization header",
};

const escalationStoredRow = (propVal: Record<string, unknown>) => ({
  status: "0",
  msg: "Success",
  data: { propKey: "org.escalation.email.external", propVal },
});

vi.mock("@/core/store/api/configPropertyApi", () => ({
  useGetConfigPropertyByKeyQuery: () => ({
    currentData: escalationState.data,
    isLoading: false,
    isFetching: false,
    isError: escalationState.isError,
    error: escalationState.error,
    refetch: () => undefined,
  }),
  useCreateConfigPropertyMutation: () => [
    (arg: unknown) => {
      escalationState.createdArg = arg;
      return { unwrap: async () => escalationStoredRow({ assign: { mode: "auto" }, maxLimit: 4 }) };
    },
    { isLoading: false },
  ],
  useSetConfigPropertyByKeyMutation: () => [
    (arg: unknown) => {
      escalationState.setArg = arg;
      return { unwrap: async () => escalationStoredRow({ assign: { mode: "auto" }, maxLimit: 4 }) };
    },
    { isLoading: false },
  ],
}));

const openEscalationTab = async () => {
  await act(async () => {
    findButton(ESCALATION_TAB)?.click();
  });
};

/** Drive a controlled native input the way a keystroke does (React listens on `input`). */
const setInputValue = async (selector: string, value: string) => {
  const input = container.querySelector<HTMLInputElement>(selector);
  if (!input) {
    throw new Error(`the Escalation tab did not render ${selector}`);
  }
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

/** Drive the mode `<select>` the way a choice does (React listens on `change`). */
const selectMode = async (value: string) => {
  const select = container.querySelector<HTMLSelectElement>("#escalation-assign-mode");
  if (!select) {
    throw new Error("the Escalation tab did not render the assignment mode control");
  }
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
  await act(async () => {
    setter?.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
};

describe("OrganizationSettingsManagement escalation tab (2026-12-17)", () => {
  afterEach(() => {
    escalationState.data = undefined;
    escalationState.isError = false;
    escalationState.error = undefined;
    escalationState.createdArg = undefined;
    escalationState.setArg = undefined;
  });

  it("renders the escalation form on the Escalation tab", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openEscalationTab();

    expect(container.querySelector("#escalation-assign-mode")).not.toBeNull();
    expect(container.querySelector("#escalation-max-limit")).not.toBeNull();
    expect(container.textContent).toContain("settings.escalation.email_external.title");
  });

  it("offers exactly one Save on the Escalation tab", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openEscalationTab();

    // The branch must really have switched. Without this the assertion below passes on the Map
    // tab, whose footer also holds exactly one Save - a test that proves nothing.
    expect(container.querySelector("#escalation-max-limit")).not.toBeNull();

    const saveButtons = Array.from(container.querySelectorAll("button")).filter(
      (button) => (button.textContent ?? "").trim() === SAVE_LABEL
    );
    expect(saveButtons).toHaveLength(1);
  });

  it("keeps the escalation draft when the admin switches tabs and comes back", async () => {
    mount();
    state.loadState = "ready";
    await render();
    await openEscalationTab();

    await setInputValue("#escalation-max-limit", "5");
    await selectMode("manual");

    await act(async () => {
      findButton(MAP_TAB)?.click();
    });
    await openEscalationTab();

    expect(container.querySelector<HTMLInputElement>("#escalation-max-limit")?.value).toBe("5");
    expect(container.querySelector<HTMLSelectElement>("#escalation-assign-mode")?.value).toBe(
      "manual"
    );
  });

  it("CREATES the key on the first save when nothing is stored", async () => {
    mount();
    state.loadState = "ready";
    escalationState.isError = true;
    escalationState.error = { data: ESCALATION_NOT_STORED };
    await render();
    await openEscalationTab();

    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(escalationState.createdArg).toEqual({
      propKey: "org.escalation.email.external",
      propVal: { assign: { mode: "auto" }, maxLimit: 3 },
    });
    expect(escalationState.setArg).toBeUndefined();
  });

  it("SETS the key once a row exists", async () => {
    mount();
    state.loadState = "ready";
    escalationState.data = escalationStoredRow({ assign: { mode: "auto" }, maxLimit: 3 });
    await render();
    await openEscalationTab();

    await setInputValue("#escalation-max-limit", "4");
    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(escalationState.setArg).toEqual({
      propKey: "org.escalation.email.external",
      propVal: { assign: { mode: "auto" }, maxLimit: 4 },
    });
    expect(escalationState.createdArg).toBeUndefined();
  });

  it("refuses an out-of-range maxLimit without sending a request", async () => {
    mount();
    state.loadState = "ready";
    escalationState.isError = true;
    escalationState.error = { data: ESCALATION_NOT_STORED };
    await render();
    await openEscalationTab();

    await setInputValue("#escalation-max-limit", "11");
    await act(async () => {
      findButton(SAVE_LABEL)?.click();
    });

    expect(container.textContent).toContain(
      "settings.escalation.email_external.field.max_limit.error"
    );
    expect(escalationState.createdArg).toBeUndefined();
    expect(escalationState.setArg).toBeUndefined();
  });

  it("blocks the escalation Save when the read failed", async () => {
    mount();
    state.loadState = "ready";
    escalationState.data = ESCALATION_UNAUTHORIZED;
    await render();
    await openEscalationTab();

    expect(container.textContent).toContain(
      "settings.escalation.email_external.banner.load_failed.title"
    );
    expect(container.textContent).toContain("Missing Authorization header");
    expect(findButton(SAVE_LABEL)?.disabled).toBe(true);
  });
});
