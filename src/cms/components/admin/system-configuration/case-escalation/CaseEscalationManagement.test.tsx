// @vitest-environment jsdom
//
// The screen's WIRING, driven the way an admin drives it: the list opens on EVERY
// configuration, the filters narrow it, Create/Edit/View are dialogs, and a save only
// happens after a confirmation.
//
// The pure helpers are covered separately; this file is about the parts unit tests cannot
// reach - the hook's draft state, the sweep, the pair pickers inside the dialog, the
// single-open accordion, and the payload shape.
//
// No network: the API hooks (escalation list/detail, case types, templates,
// placeholders) are mocked, so nothing here can touch a backend.
//
// ONE THING IT CANNOT PROVE: that the catalog carries these keys. `t` echoes the key here
// on purpose (see the anti-regression note on key-echoing mocks); the keys are verified
// against `public/i18n/{en,th,cn}.json` by machine instead.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import CaseEscalationManagement from "./CaseEscalationManagement";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------- API boundaries
vi.mock("@/cms/store/api/serviceApi", () => ({
  useGetCaseTypesSubTypesQuery: () => ({
    data: {
      data: [
        {
          typeId: "type-1", th: "เหตุขัดข้อง", en: "Incident",
          sTypeId: "sub-1", sTypeCode: "INC-01", subTypeTh: "เน็ตล่ม", subTypeEn: "Network Outage"
        },
        {
          typeId: "type-1", th: "เหตุขัดข้อง", en: "Incident",
          sTypeId: "sub-2", sTypeCode: "INC-02", subTypeTh: "ไฟดับ", subTypeEn: "Power Outage"
        },
        {
          typeId: "type-2", th: "คำขอบริการ", en: "Service Request",
          sTypeId: "sub-3", sTypeCode: "SRV-01", subTypeTh: "ติดตั้งใหม่", subTypeEn: "New Installation"
        }
      ]
    },
    isLoading: false,
    isError: false
  })
}));

let templateTotal = 1;
let templateRequests: number[] = [];

vi.mock("@/core/store/api/messageTemplateApi", () => ({
  useGetMessageTemplatesQuery: (arg: { length: number }) => {
    templateRequests.push(arg?.length ?? 0);
    return {
      data: {
        data: [
          {
            msgId: "template-1",
            name: "Escalation template",
            type: "email",
            body: "<p>Hello about {{case.id}}</p>",
            active: true
          }
        ],
        totalRecords: templateTotal
      },
      isLoading: false,
      isError: false
    };
  }
}));

vi.mock("@/core/components/email-placeholder/useEmailPlaceholders", () => ({
  useEmailPlaceholders: () => ({
    placeholders: [
      {
        key: "case.id",
        token: "{{case.id}}",
        label: "Case number",
        labelTh: "เลขที่เคส",
        category: "cms",
        description: "",
        example: ""
      }
    ],
    isLoading: false,
    isError: false,
    refetch: () => {}
  })
}));

// The stored group: level 0 assign (inactive) with a token in its subject, level 1
// escalate. Both are valid as stored, so saving them exercises the real path.
const STORED_GROUP_ROWS = [
  {
    id: 19,
    groupId: "group-1",
    typeId: "type-1",
    sTypeId: "sub-1",
    level: 0,
    type: "assign",
    subject: "{{case.id}} requires attention",
    to: ["a@example.com"],
    cc: [],
    bcc: [],
    sla: 30,
    msgId: "template-1",
    active: false,
    updatedAt: "2026-12-14T08:37:05Z",
    updatedBy: "wisarud.tec"
  },
  {
    id: 20,
    groupId: "group-1",
    typeId: "type-1",
    sTypeId: "sub-1",
    level: 1,
    type: "escalate",
    subject: "Follow up",
    to: ["b@example.com"],
    cc: [],
    bcc: [],
    sla: 40,
    msgId: "template-1",
    active: true,
    updatedAt: "2026-12-14T08:37:05Z",
    updatedBy: "wisarud.tec"
  }
];

const saveMutation = vi.fn(async () => ({ unwrap: async () => ({ status: "0", msg: "Success" }) }));
const deleteMutation = vi.fn(async () => ({ unwrap: async () => ({ status: "0", msg: "Success" }) }));

let listRows: unknown[] = [];
let listRequests: { start: number; length: number }[] = [];
let listFailure: unknown = null;
let storedRows: unknown[] = [];

/**
 * Stands in for `useLazyGetCaseEscalationRulesQuery` and honours PAGING.
 *
 * The shape matters: RTK Query's trigger is called as `trigger(arg).unwrap()`, i.e. the
 * RETURNED PROMISE carries `unwrap`.
 */
type ListTriggerResult = Promise<unknown> & { unwrap: () => Promise<unknown> };

const triggerList = vi.fn((arg: { start: number; length: number }): ListTriggerResult => {
  listRequests.push({ start: arg.start, length: arg.length });
  const settled = listFailure
    ? Promise.reject(listFailure)
    : Promise.resolve({
        status: "0",
        totalRecords: listRows.length,
        data: listRows.slice(arg.start, arg.start + arg.length)
      });

  const withUnwrap = settled as ListTriggerResult;
  withUnwrap.unwrap = () => settled;
  return withUnwrap;
});

vi.mock("@/cms/store/api/caseEscalationApi", () => ({
  useLazyGetCaseEscalationRulesQuery: () => [triggerList],
  useGetCaseEscalationRulesByGroupIdQuery: () => ({
    currentData: storedRows.length > 0 ? { status: "0", data: storedRows } : undefined,
    isLoading: false,
    isError: false,
    refetch: async () => ({ data: { status: "0", data: storedRows } })
  }),
  useSaveCaseEscalationRuleMutation: () => [saveMutation, { isLoading: false }],
  useDeleteCaseEscalationRuleMutation: () => [deleteMutation, { isLoading: false }]
}));

// --------------------------------------------------------------------- harness
const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => {},
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  isLoading: false,
  t: (key: string, params?: Record<string, string | number>) => {
    if (!params) {
      return key;
    }
    return Object.entries(params).reduce(
      (text, [name, value]) => text.split(`{{${name}}}`).join(String(value)),
      key
    );
  }
};

let container: HTMLDivElement;
let root: Root;

const settle = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
  });
};

const renderScreen = async (): Promise<void> => {
  await act(async () => {
    root.render(
      <LanguageContext.Provider value={languageValue}>
        <CaseEscalationManagement />
      </LanguageContext.Provider> as ReactNode
    );
  });
  await settle();
};

const screenText = (): string => container.textContent ?? "";

const query = <T extends Element>(selector: string): T => {
  const element = container.querySelector<T>(selector);
  if (!element) {
    throw new Error(`not rendered: ${selector}`);
  }
  return element;
};

const queryAll = <T extends Element>(selector: string): T[] => [
  ...container.querySelectorAll<T>(selector)
];

/** The visible label of a button, with the leading icon glyph (if any) removed. */
const buttonText = (button: HTMLButtonElement): string =>
  (button.textContent ?? "").replace(/^\+/, "").trim();

const buttonsByText = (text: string): HTMLButtonElement[] =>
  queryAll<HTMLButtonElement>("button").filter(button => buttonText(button) === text);

const clickButton = async (text: string, index = 0): Promise<void> => {
  const buttons = buttonsByText(text);
  if (!buttons[index]) {
    throw new Error(`no button "${text}" (found ${buttons.length})`);
  }
  await act(async () => {
    buttons[index].click();
  });
  await settle();
};

const toggleFilters = async (): Promise<void> => {
  const toggle = query<HTMLButtonElement>("#case-escalation-filter-toggle");
  await act(async () => {
    toggle.click();
  });
  await settle();
};

/**
 * Choose an option in one of the SEARCHABLE pickers: a `role="combobox"` trigger carrying
 * the id, opening a `role="listbox"` of `role="option"` elements.
 */
const chooseFromPicker = async (pickerId: string, optionLabel: string): Promise<void> => {
  const trigger = query<HTMLElement>(`#${pickerId}`);
  await act(async () => {
    trigger.click();
  });
  await settle();

  const listbox = query<HTMLElement>(`#${pickerId}-listbox`);
  const option = [...listbox.querySelectorAll<HTMLElement>('[role="option"]')].find(
    candidate => (candidate.textContent ?? "").trim() === optionLabel
  );
  if (!option) {
    throw new Error(
      `picker ${pickerId} has no option "${optionLabel}" (has: ${[
        ...listbox.querySelectorAll('[role="option"]')
      ]
        .map(node => node.textContent)
        .join(", ")})`
    );
  }

  await act(async () => {
    option.click();
  });
  await settle();
};

const chooseTypeRadio = async (levelIndex: number, type: string): Promise<void> => {
  const radio = query<HTMLInputElement>(`#case-escalation-level-${levelIndex}-type-${type}`);
  await act(async () => {
    radio.click();
  });
  await settle();
};

const checkedTypeRadio = (levelIndex: number): string => {
  const radios = queryAll<HTMLInputElement>(
    `input[type="radio"][name="case-escalation-level-${levelIndex}-type"]`
  );
  return radios.find(radio => radio.checked)?.value ?? "";
};

const toggleLevel = async (index: number): Promise<void> => {
  const header = query<HTMLButtonElement>(`#case-escalation-level-${index}-header`);
  await act(async () => {
    header.click();
  });
  await settle();
};

const enterRecipient = async (inputId: string, email: string): Promise<void> => {
  const input = query<HTMLTextAreaElement>(`#${inputId}`);
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setter?.call(input, email);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
  await act(async () => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
    );
  });
  await settle();
};

const openEdit = async (): Promise<void> => {
  await clickButton("crud.case_escalation.action.edit");
  await settle();
};

beforeEach(() => {
  listRows = [];
  storedRows = [];
  listRequests = [];
  listFailure = null;
  templateTotal = 1;
  templateRequests = [];
  saveMutation.mockClear();
  deleteMutation.mockClear();
  triggerList.mockClear();

  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

// ----------------------------------------------------------------------- tests
describe("the list needs no scope", () => {
  it("reads the organisation's configurations on mount, in one unfiltered request", async () => {
    listRows = [STORED_GROUP_ROWS[0]];

    await renderScreen();

    expect(triggerList).toHaveBeenCalledTimes(1);
    // No typeId / sTypeId in the argument: the filters are applied in the view.
    expect(listRequests[0]).toEqual({ start: 0, length: 100 });
    expect(screenText()).toContain("Incident");
    expect(screenText()).toContain("Network Outage");
  });

  it("shows the Type name, the Sub-Type name and the template, and no record id", async () => {
    listRows = [STORED_GROUP_ROWS[0]];

    await renderScreen();

    const text = screenText();
    expect(text).toContain("Incident");
    expect(text).toContain("Network Outage");
    expect(text).toContain("Escalation template");
    // The group id is never displayed: the pair names the configuration.
    expect(text).not.toContain("group-1");
    // The updater username is not shown in Last Updated.
    expect(text).not.toContain("wisarud.tec");
  });

  it("uses createdAt when updatedAt is absent and never shows fix-script", async () => {
    listRows = [
      {
        ...STORED_GROUP_ROWS[0],
        updatedAt: null,
        updatedBy: "fix-script",
        createdAt: "2026-12-10T08:00:00Z"
      }
    ];

    await renderScreen();

    const text = screenText();
    expect(text).not.toContain("fix-script");
    expect(text).not.toContain("crud.case_escalation.list.never_updated");
  });

  it("filters by Type in the view, without another request", async () => {
    listRows = [
      STORED_GROUP_ROWS[0],
      { ...STORED_GROUP_ROWS[0], id: 30, groupId: "group-2", typeId: "type-2", sTypeId: "sub-3" }
    ];

    await renderScreen();
    expect(buttonsByText("crud.case_escalation.action.edit")).toHaveLength(2);

    await toggleFilters();
    await chooseFromPicker("case-escalation-filter-type", "Service Request");

    expect(buttonsByText("crud.case_escalation.action.edit")).toHaveLength(1);
    expect(screenText()).toContain("New Installation");
    // The filters narrow what is already loaded.
    expect(triggerList).toHaveBeenCalledTimes(1);
  });

  it("fills the Type in when a Sub-Type is filtered first", async () => {
    listRows = [
      STORED_GROUP_ROWS[0],
      { ...STORED_GROUP_ROWS[0], id: 30, groupId: "group-2", typeId: "type-2", sTypeId: "sub-3" }
    ];

    await renderScreen();
    await toggleFilters();
    await chooseFromPicker("case-escalation-filter-sub-type", "New Installation");

    // Picking the child set its parent, which is why only that row remains.
    expect(buttonsByText("crud.case_escalation.action.edit")).toHaveLength(1);
    expect(query<HTMLElement>("#case-escalation-filter-type").textContent).toContain(
      "Service Request"
    );
  });

  it("hides the filter pickers until the Filter button is pressed", async () => {
    await renderScreen();

    expect(container.querySelector("#case-escalation-filter-type")).toBeNull();
    expect(container.querySelector("#case-escalation-filter-sub-type")).toBeNull();

    await toggleFilters();

    expect(container.querySelector("#case-escalation-filter-type")).not.toBeNull();
    expect(container.querySelector("#case-escalation-filter-sub-type")).not.toBeNull();
    expect(
      query<HTMLButtonElement>("#case-escalation-filter-toggle").getAttribute("aria-expanded")
    ).toBe("true");
    // The filter fields sit next to each other in one flex row, not a grid.
    const filters = query<HTMLElement>("#case-escalation-filters");
    expect(filters.className).toContain("flex");
    expect(filters.className).not.toContain("grid");
  });

  it("keeps the chosen filter when hidden and shown again", async () => {
    listRows = [
      STORED_GROUP_ROWS[0],
      { ...STORED_GROUP_ROWS[0], id: 30, groupId: "group-2", typeId: "type-2", sTypeId: "sub-3" }
    ];

    await renderScreen();
    await toggleFilters();
    await chooseFromPicker("case-escalation-filter-type", "Service Request");

    await clickButton("crud.case_escalation.filter.hide");
    expect(container.querySelector("#case-escalation-filter-type")).toBeNull();

    await clickButton("crud.case_escalation.filter.toggle");
    expect(query<HTMLElement>("#case-escalation-filter-type").textContent).toContain(
      "Service Request"
    );
  });

  it("reports a failed page as an error, never as an empty list", async () => {
    listFailure = new Error("boom");

    await renderScreen();

    expect(screenText()).toContain("crud.case_escalation.list.error");
    expect(screenText()).not.toContain("crud.case_escalation.list.empty.title");
  });

  it("sweeps further pages while one comes back full", async () => {
    listRows = Array.from({ length: 150 }, (_, index) => ({
      ...STORED_GROUP_ROWS[0],
      id: 1000 + index,
      groupId: `group-${index}`
    }));

    await renderScreen();

    expect(listRequests.map(request => request.start)).toEqual([0, 100]);
  });
});

describe("template list paging", () => {
  it("offers load-more only while the server reports more templates", async () => {
    templateTotal = 120;
    listRows = [STORED_GROUP_ROWS[0]];

    await renderScreen();
    await openEdit();

    expect(buttonsByText("crud.case_escalation.field.template.load_more")).toHaveLength(1);
    expect(templateRequests.at(-1)).toBe(50);

    await clickButton("crud.case_escalation.field.template.load_more");
    expect(templateRequests.at(-1)).toBe(100);
  });
});

describe("create", () => {
  it("shows the setup guide, starts with no levels and hides validation until Save", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");

    expect(screenText()).toContain("crud.case_escalation.form.create_title");
    expect(screenText()).toContain("crud.case_escalation.form.guide.title");
    expect(screenText()).toContain("crud.case_escalation.form.guide.step_scope");
    expect(screenText()).toContain("crud.case_escalation.form.guide.step_add");
    expect(screenText()).toContain("crud.case_escalation.form.guide.step_fill");
    expect(screenText()).toContain("crud.case_escalation.form.guide.step_save");
    // Both pickers exist inside the dialog, but a new draft has no levels.
    expect(container.querySelector("#case-escalation-draft-type")).not.toBeNull();
    expect(container.querySelector("#case-escalation-draft-sub-type")).not.toBeNull();
    expect(container.querySelector("#case-escalation-level-0-header")).toBeNull();
    expect(screenText()).not.toContain("crud.case_escalation.validation.no_levels");
    expect(screenText()).not.toContain("crud.case_escalation.validation.empty_subject");

    // No pair yet, so Save is unreachable - and the tooltip says why.
    const save = buttonsByText("crud.case_escalation.action.save")[0];
    expect(save.disabled).toBe(true);
    expect(save.title).toBe("crud.case_escalation.form.scope_required");
  });

  it("can collapse and expand the setup guide", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");

    expect(screenText()).toContain("crud.case_escalation.form.guide.step_scope");
    await act(async () => {
      query<HTMLButtonElement>("#case-escalation-guide-toggle").click();
    });
    await settle();
    expect(screenText()).not.toContain("crud.case_escalation.form.guide.step_scope");
    expect(
      query<HTMLButtonElement>("#case-escalation-guide-toggle").getAttribute("aria-expanded")
    ).toBe("false");

    await act(async () => {
      query<HTMLButtonElement>("#case-escalation-guide-toggle").click();
    });
    await settle();
    expect(screenText()).toContain("crud.case_escalation.form.guide.step_scope");
  });

  it("reveals validation only after Save is pressed", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");

    expect(screenText()).not.toContain("crud.case_escalation.validation.no_levels");

    await clickButton("crud.case_escalation.action.save");

    expect(screenText()).toContain("crud.case_escalation.validation.no_levels");
    expect(screenText()).toContain("crud.case_escalation.validation.missing_assign");
    expect(screenText()).not.toContain("crud.case_escalation.dialog.save.title");
    expect(saveMutation).not.toHaveBeenCalled();
  });

  it("shows level field errors only after Save once a level exists", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");

    expect(screenText()).not.toContain("crud.case_escalation.validation.empty_subject");
    expect(screenText()).not.toContain("crud.case_escalation.validation.empty_to");
    expect(screenText()).not.toContain("crud.case_escalation.validation.empty_msgId");
    expect(
      query<HTMLTextAreaElement>("#case-escalation-level-0-to-input").parentElement?.className
    ).not.toContain("border-error-500");

    await clickButton("crud.case_escalation.action.save");

    expect(screenText()).toContain("crud.case_escalation.validation.empty_subject");
    expect(screenText()).toContain("crud.case_escalation.validation.empty_to");
    expect(screenText()).toContain("crud.case_escalation.validation.empty_msgId");
    expect(
      query<HTMLTextAreaElement>("#case-escalation-level-0-to-input").parentElement?.className
    ).toContain("border-error-500");
  });

  it("fills the Type in when the Sub-Type is chosen first, inside the dialog", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");

    await chooseFromPicker("case-escalation-draft-sub-type", "New Installation");

    expect(query<HTMLElement>("#case-escalation-draft-type").textContent).toContain(
      "Service Request"
    );
  });

  it("clears the Sub-Type when the Type moves to one it does not belong to", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");

    await chooseFromPicker("case-escalation-draft-type", "Service Request");

    // The pair would not exist, so the child is dropped: the draft is back to "no pair",
    // which is what the Save tooltip reports.
    expect(buttonsByText("crud.case_escalation.action.save")[0].title).toBe(
      "crud.case_escalation.form.scope_required"
    );
  });

  it("starts a new level as Assign, opened, with a blank SLA", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");

    expect(checkedTypeRadio(0)).toBe("assign");
    expect(container.querySelector("#case-escalation-level-0-panel")).not.toBeNull();
    expect(query<HTMLInputElement>("#case-escalation-level-0-sla").value).toBe("");
  });

  it("defaults the next added level to Escalation and blocks a second Assign", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");
    await clickButton("crud.case_escalation.action.add_level");

    expect(checkedTypeRadio(1)).toBe("escalate");
    expect(
      query<HTMLInputElement>("#case-escalation-level-1-type-assign").disabled
    ).toBe(true);
    expect(screenText()).toContain("crud.case_escalation.field.type.assign_taken_hint");

    await toggleLevel(0);
    await chooseTypeRadio(0, "escalate");
    await toggleLevel(1);

    expect(
      query<HTMLInputElement>("#case-escalation-level-1-type-assign").disabled
    ).toBe(false);
    await chooseTypeRadio(1, "assign");
    expect(checkedTypeRadio(1)).toBe("assign");
  });

  it("defaults a newly added level to Assign when no Assign exists yet", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");
    await chooseTypeRadio(0, "escalate");
    await clickButton("crud.case_escalation.action.add_level");

    expect(checkedTypeRadio(1)).toBe("assign");
  });

  it("removes the level number heading and level-prefixed field labels", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");

    const text = screenText();
    expect(text).not.toContain("crud.case_escalation.field.level.label");
    expect(text).toContain("crud.case_escalation.field.subject.label");
    expect(text).toContain("crud.case_escalation.field.recipients.to.label");
    expect(text).not.toContain("crud.case_escalation.level — ");
  });

  it("hides meta badges in the expanded level and shows them only when collapsed", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");

    const header = query<HTMLButtonElement>("#case-escalation-level-0-header");
    const panel = query<HTMLElement>("#case-escalation-level-0-panel");
    expect(header.textContent).toContain("crud.case_escalation.header.assign");
    expect(header.textContent).not.toContain("crud.case_escalation.status.active");
    expect(panel.textContent).not.toContain("crud.case_escalation.status.active");

    await toggleLevel(0);

    const collapsedHeader = query<HTMLButtonElement>("#case-escalation-level-0-header");
    expect(collapsedHeader.textContent).toContain("crud.case_escalation.status.active");
  });

  it("uses the Escalation Level header for an escalate rule", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");

    await chooseTypeRadio(0, "escalate");

    expect(query<HTMLButtonElement>("#case-escalation-level-0-header").textContent).toContain(
      "crud.case_escalation.header.escalation"
    );
  });

  it("keeps the Case Type after choosing it without a Sub-Type", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");

    await chooseFromPicker("case-escalation-draft-type", "Incident");

    expect(query<HTMLElement>("#case-escalation-draft-type").textContent).toContain("Incident");
    const save = buttonsByText("crud.case_escalation.action.save")[0];
    expect(save.disabled).toBe(true);
    expect(save.title).toBe("crud.case_escalation.form.scope_required");
  });

  it("keeps the Case Type when the same Type is chosen again", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");

    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-type", "Incident");

    expect(query<HTMLElement>("#case-escalation-draft-type").textContent).toContain("Incident");
  });

  it("clears the Sub-Type without losing the Type", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");

    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await chooseFromPicker("case-escalation-draft-type", "Service Request");

    expect(query<HTMLElement>("#case-escalation-draft-type").textContent).toContain(
      "Service Request"
    );
    expect(query<HTMLElement>("#case-escalation-draft-sub-type").textContent).not.toContain(
      "Network Outage"
    );
    expect(buttonsByText("crud.case_escalation.action.save")[0].title).toBe(
      "crud.case_escalation.form.scope_required"
    );
  });
});

describe("edit", () => {
  beforeEach(() => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;
  });

  it("locks the pair, because Save identifies the group by it", async () => {
    await renderScreen();
    await openEdit();

    expect(screenText()).toContain("crud.case_escalation.form.pair_locked");
    const typePicker = query<HTMLElement>("#case-escalation-draft-type");
    expect(typePicker.getAttribute("aria-disabled")).toBe("true");
  });

  it("opens in Edit with every level collapsed", async () => {
    await renderScreen();
    await openEdit();

    expect(container.querySelector("#case-escalation-level-0-panel")).toBeNull();
    expect(container.querySelector("#case-escalation-level-1-panel")).toBeNull();

    await toggleLevel(0);
    expect(container.querySelector("#case-escalation-level-0-panel")).not.toBeNull();
  });

  it("shows the stored token as its label, not as the raw key", async () => {
    await renderScreen();
    await openEdit();
    await toggleLevel(0);

    const badge = container.querySelector(".rc-token");
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute("data-label")).toBe("Case number");
  });

  it("does not call the API when Save is pressed: it asks for confirmation first", async () => {
    await renderScreen();
    await openEdit();

    await clickButton("crud.case_escalation.action.save");
    expect(saveMutation).not.toHaveBeenCalled();
    expect(screenText()).toContain("crud.case_escalation.dialog.save.title");

    await clickButton("crud.case_escalation.dialog.save.confirm");
    expect(saveMutation).toHaveBeenCalledTimes(1);
  });

  it("keeps the editor and the draft when the confirmation is cancelled", async () => {
    await renderScreen();
    await openEdit();
    await clickButton("crud.case_escalation.action.save");
    await clickButton("crud.case_escalation.dialog.cancel");

    expect(saveMutation).not.toHaveBeenCalled();
    expect(container.querySelector("#case-escalation-level-0-header")).not.toBeNull();
  });

  it("saves the whole group with the pair, a numeric SLA and no ids", async () => {
    await renderScreen();
    await openEdit();

    await clickButton("crud.case_escalation.action.save");
    await clickButton("crud.case_escalation.dialog.save.confirm");
    await settle();

    const payload = saveMutation.mock.calls[0][0] as unknown as {
      typeId: string;
      sTypeId: string;
      levels: Record<string, unknown>[];
    };

    expect(payload.typeId).toBe("type-1");
    expect(payload.sTypeId).toBe("sub-1");
    expect(payload).not.toHaveProperty("groupId");
    expect(payload.levels).toHaveLength(2);
    for (const level of payload.levels) {
      expect(Object.keys(level).sort()).toEqual(
        ["active", "bcc", "cc", "level", "msgId", "sla", "subject", "to", "type"].sort()
      );
      expect(typeof level.sla).toBe("number");
    }
    // The token keeps its wire form on the way out.
    expect(payload.levels[0].subject).toBe("{{case.id}} requires attention");
  });

  it("warns, but does not block, when the only Assign rule is inactive", async () => {
    await renderScreen();
    await openEdit();

    expect(screenText()).not.toContain("crud.case_escalation.validation.no_active_assign");

    await clickButton("crud.case_escalation.action.save");

    expect(screenText()).toContain("crud.case_escalation.dialog.save.title");
    expect(screenText()).toContain("crud.case_escalation.validation.no_active_assign");
    expect(buttonsByText("crud.case_escalation.action.save")[0].disabled).toBe(false);
  });

  it("asks before throwing a dirty draft away", async () => {
    await renderScreen();
    await openEdit();

    await toggleLevel(0);
    await chooseTypeRadio(0, "escalate");
    expect(screenText()).toContain("crud.case_escalation.form.unsaved");
    // The unsaved badge sits beside the dialog title on the left, not at the far right.
    const unsavedBadge = [...container.querySelectorAll<HTMLElement>("span")].find(
      span => (span.textContent ?? "").trim() === "crud.case_escalation.form.unsaved"
    );
    const titleRow = unsavedBadge?.parentElement;
    expect(titleRow?.textContent).toContain("crud.case_escalation.form.edit_title");
    expect(titleRow?.className).not.toContain("justify-between");

    await clickButton("crud.case_escalation.action.cancel");
    expect(screenText()).toContain("crud.case_escalation.dialog.discard.title");

    await clickButton("crud.case_escalation.dialog.keep_editing");
    expect(screenText()).toContain("crud.case_escalation.form.unsaved");
  });

  it("removes a level locally and never calls the delete API", async () => {
    await renderScreen();
    await openEdit();
    await clickButton("crud.case_escalation.action.remove_level");

    expect(deleteMutation).not.toHaveBeenCalled();
    // The removed level is simply absent, which is what Save's replace-all acts on.
    expect(container.querySelector("#case-escalation-level-1-header")).toBeNull();
  });

  it("keeps Cc and Bcc collapsed until their header is clicked", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");

    expect(container.querySelector("#case-escalation-level-0-cc-input")).toBeNull();
    expect(container.querySelector("#case-escalation-level-0-bcc-input")).toBeNull();

    const ccToggle = query<HTMLButtonElement>("#case-escalation-level-0-cc-toggle");
    await act(async () => {
      ccToggle.click();
    });
    await settle();

    expect(container.querySelector("#case-escalation-level-0-cc-input")).not.toBeNull();
    expect(
      query<HTMLButtonElement>("#case-escalation-level-0-cc-toggle").getAttribute("aria-expanded")
    ).toBe("true");
    // The section header names the field, so the inner input label is omitted.
    expect(
      container.querySelector('label[for="case-escalation-level-0-cc-input"]')
    ).toBeNull();
    expect(
      query<HTMLTextAreaElement>("#case-escalation-level-0-cc-input").getAttribute("aria-label")
    ).toBe("crud.case_escalation.field.recipients.cc.label");

    const ccToggleAgain = query<HTMLButtonElement>("#case-escalation-level-0-cc-toggle");
    await act(async () => {
      ccToggleAgain.click();
    });
    await settle();
    expect(container.querySelector("#case-escalation-level-0-cc-input")).toBeNull();
  });

  it("refuses an email already entered in another recipient field", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");

    await enterRecipient("case-escalation-level-0-to-input", "shared@example.com");
    await act(async () => {
      query<HTMLButtonElement>("#case-escalation-level-0-cc-toggle").click();
    });
    await settle();
    await enterRecipient("case-escalation-level-0-cc-input", "shared@example.com");

    expect(screenText()).toContain("crud.case_escalation.recipient.duplicate_in");
    expect(
      query<HTMLTextAreaElement>("#case-escalation-level-0-cc-input").value
    ).toBe("shared@example.com");
  });

  it("accepts a semicolon-separated recipient batch and trims each address", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");

    await enterRecipient(
      "case-escalation-level-0-to-input",
      " first@example.com ; second@example.com "
    );

    expect(screenText()).toContain("first@example.com");
    expect(screenText()).toContain("second@example.com");
    expect(screenText()).not.toContain("crud.case_escalation.recipient.invalid");
    expect(
      queryAll<HTMLButtonElement>('button[aria-label="crud.case_escalation.recipient.remove"]')
    ).toHaveLength(2);
  });

  it("opens an optional recipient section when Submit finds an error there", async () => {
    const invalidCc = { ...STORED_GROUP_ROWS[0], cc: ["not-an-email"] };
    listRows = [invalidCc];
    storedRows = [invalidCc];

    await renderScreen();
    await openEdit();
    await toggleLevel(0);

    expect(container.querySelector("#case-escalation-level-0-cc-input")).toBeNull();
    await clickButton("crud.case_escalation.action.save");

    expect(container.querySelector("#case-escalation-level-0-cc-input")).not.toBeNull();
    expect(screenText()).toContain("crud.case_escalation.validation.invalid_recipient");
  });

  it("places SLA last and marks it optional", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");

    const text = screenText();
    expect(text).toContain("crud.case_escalation.field.sla.optional");
    expect(text.indexOf("crud.case_escalation.field.sla.label")).toBeGreaterThan(
      text.indexOf("crud.case_escalation.field.template.label")
    );
    expect(text.indexOf("crud.case_escalation.field.sla.label")).toBeGreaterThan(
      text.indexOf("crud.case_escalation.field.active.label")
    );
    expect(
      query<HTMLInputElement>("#case-escalation-level-0-sla").closest("div.flex.flex-col.gap-1")
        ?.className
    ).not.toContain("lg:col-span-2");
  });

  it("sends 0 for a blank SLA", async () => {
    await renderScreen();
    await openEdit();
    await toggleLevel(0);

    const slaInput = query<HTMLInputElement>("#case-escalation-level-0-sla");
    expect(slaInput.value).toBe("30");
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set;
      setter?.call(slaInput, "");
      slaInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();

    await clickButton("crud.case_escalation.action.save");
    await clickButton("crud.case_escalation.dialog.save.confirm");
    await settle();

    expect(saveMutation).toHaveBeenCalledTimes(1);
    const payload = saveMutation.mock.calls[0][0] as unknown as {
      levels: { sla: number }[];
    };
    expect(payload.levels[0].sla).toBe(0);
  });

  it("shows the template preview inline with Hide Preview and no Preview button", async () => {
    await renderScreen();
    await openEdit();
    await toggleLevel(0);

    const dialogCount = container.querySelectorAll('[role="dialog"]').length;
    expect(container.querySelector("#case-escalation-level-0-preview")).not.toBeNull();
    expect(container.querySelector("#case-escalation-level-0-preview-content")).not.toBeNull();
    expect(screenText()).toContain("crud.case_escalation.preview.body");
    expect(buttonsByText("crud.case_escalation.action.preview")).toHaveLength(0);
    expect(container.querySelectorAll('[role="dialog"]').length).toBe(dialogCount);

    await clickButton("common.hide_preview");
    expect(container.querySelector("#case-escalation-level-0-preview-content")).toBeNull();
    expect(container.querySelector("#case-escalation-level-0-preview")).not.toBeNull();

    await clickButton("common.show_preview");
    expect(container.querySelector("#case-escalation-level-0-preview-content")).not.toBeNull();
  });

  it("shows the template review only after a Message Template is selected", async () => {
    await renderScreen();
    await clickButton("crud.case_escalation.action.create");
    await chooseFromPicker("case-escalation-draft-type", "Incident");
    await chooseFromPicker("case-escalation-draft-sub-type", "Network Outage");
    await clickButton("crud.case_escalation.action.add_level");

    expect(container.querySelector("#case-escalation-level-0-preview")).toBeNull();
    expect(screenText()).not.toContain("crud.case_escalation.preview.body");

    await chooseFromPicker("case-escalation-level-0-template", "Escalation template");
    expect(container.querySelector("#case-escalation-level-0-preview")).not.toBeNull();
    expect(screenText()).toContain("crud.case_escalation.preview.body");

    const clearButton = query<HTMLElement>("#case-escalation-level-0-template")
      .parentElement?.querySelector<HTMLButtonElement>('button[aria-label="Clear selection"]');
    expect(clearButton).not.toBeNull();
    await act(async () => {
      clearButton?.click();
    });
    await settle();
    expect(container.querySelector("#case-escalation-level-0-preview")).toBeNull();
  });

  it("shows the selected template in the single inline preview", async () => {
    await renderScreen();
    await openEdit();
    await toggleLevel(0);

    await chooseFromPicker("case-escalation-level-0-template", "Escalation template");

    const text = screenText();
    expect(text).not.toContain("common.preview");
    expect((text.match(/Hello about CC-2026-0001/g) ?? []).length).toBe(1);
    expect(text).toContain("common.hide_preview");
  });
});

describe("view", () => {
  it("opens a read-only dialog showing every level, with the template preview", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await clickButton("crud.case_escalation.action.view");
    await settle();

    const text = screenText();
    expect(text).toContain("crud.case_escalation.view.title");
    // Both levels, and the body preview of the chosen template.
    expect(text).toContain("Escalation template");
    expect(text).toContain("crud.case_escalation.preview.body");
    // A preview substitutes the demo value; the raw key is never printed.
    expect(text).not.toContain("{{case.id}}");
  });

  it("collapses and expands a level in the view dialog", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await clickButton("crud.case_escalation.action.view");
    await settle();

    expect(container.querySelector("#case-escalation-view-level-0-panel")).not.toBeNull();
    expect(container.querySelector("#case-escalation-view-level-1-panel")).not.toBeNull();

    // Expanded view headers use the Create/Edit header: type heading only, no meta.
    const expandedLevel0 = query<HTMLButtonElement>("#case-escalation-view-level-0-header");
    const expandedLevel1 = query<HTMLButtonElement>("#case-escalation-view-level-1-header");
    expect(expandedLevel0.textContent).toContain("crud.case_escalation.header.assign");
    expect(expandedLevel0.textContent).not.toContain("crud.case_escalation.status.inactive");
    expect(expandedLevel1.textContent).toContain("crud.case_escalation.header.escalation");
    expect(expandedLevel1.textContent).not.toContain("crud.case_escalation.status.active");

    const header = expandedLevel1;
    await act(async () => {
      header.click();
    });
    await settle();

    expect(container.querySelector("#case-escalation-view-level-1-panel")).toBeNull();
    expect(container.querySelector("#case-escalation-view-level-0-panel")).not.toBeNull();
    expect(
      query<HTMLButtonElement>("#case-escalation-view-level-1-header").getAttribute(
        "aria-expanded"
      )
    ).toBe("false");
    expect(
      query<HTMLButtonElement>("#case-escalation-view-level-1-header").textContent
    ).toContain("crud.case_escalation.status.active");

    await act(async () => {
      query<HTMLButtonElement>("#case-escalation-view-level-1-header").click();
    });
    await settle();
    expect(container.querySelector("#case-escalation-view-level-1-panel")).not.toBeNull();
    expect(
      query<HTMLButtonElement>("#case-escalation-view-level-1-header").textContent
    ).not.toContain("crud.case_escalation.status.active");
  });

  it("returns to the view dialog when delete is cancelled", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await clickButton("crud.case_escalation.action.view");
    await settle();
    await act(async () => {
      query<HTMLButtonElement>(
        'button[aria-label="crud.case_escalation.action.delete_view_label"]'
      ).click();
    });
    await settle();
    expect(screenText()).toContain("crud.case_escalation.dialog.delete.title");

    await clickButton("crud.case_escalation.dialog.cancel");
    await settle();

    expect(deleteMutation).not.toHaveBeenCalled();
    expect(screenText()).not.toContain("crud.case_escalation.dialog.delete.title");
    expect(screenText()).toContain("crud.case_escalation.view.title");
    expect(container.querySelector("#case-escalation-view-level-0-panel")).not.toBeNull();
  });

  it("sends delete from the view dialog through the confirmation", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await clickButton("crud.case_escalation.action.view");
    await settle();

    const deleteButton = query<HTMLButtonElement>(
      'button[aria-label="crud.case_escalation.action.delete_view_label"]'
    );
    await act(async () => {
      deleteButton.click();
    });
    await settle();

    expect(screenText()).toContain("crud.case_escalation.dialog.delete.title");
    expect(deleteMutation).not.toHaveBeenCalled();

    await clickButton("crud.case_escalation.dialog.delete.confirm");
    await settle();

    expect(deleteMutation).toHaveBeenCalledTimes(1);
    expect(deleteMutation.mock.calls[0][0]).toBe("group-1");
  });

  it("has no bottom separator on the last level", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await clickButton("crud.case_escalation.action.view");
    await settle();

    const lastHeader = query<HTMLButtonElement>("#case-escalation-view-level-1-header");
    expect(lastHeader.closest("li")?.className).toContain("last:border-b-0");

    const closeButton = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
      button => (button.textContent ?? "").trim() === "crud.case_escalation.action.close"
    );
    expect(closeButton?.parentElement?.className).not.toContain("border-t");
  });
});

describe("delete", () => {
  it("cancels a delete started from the list without opening another modal", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await clickButton("crud.case_escalation.action.delete");
    expect(screenText()).toContain("crud.case_escalation.dialog.delete.title");

    await clickButton("crud.case_escalation.dialog.cancel");
    await settle();

    expect(deleteMutation).not.toHaveBeenCalled();
    expect(screenText()).not.toContain("crud.case_escalation.dialog.delete.title");
    expect(screenText()).not.toContain("crud.case_escalation.view.title");
  });

  it("returns to the edit dialog with its draft when delete is cancelled", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await openEdit();
    await toggleLevel(0);
    await chooseTypeRadio(0, "escalate");
    expect(screenText()).toContain("crud.case_escalation.form.unsaved");

    await clickButton("crud.case_escalation.action.delete_configuration");
    expect(screenText()).toContain("crud.case_escalation.dialog.delete.title");

    await clickButton("crud.case_escalation.dialog.cancel");
    await settle();

    expect(deleteMutation).not.toHaveBeenCalled();
    expect(screenText()).not.toContain("crud.case_escalation.dialog.delete.title");
    expect(screenText()).toContain("crud.case_escalation.form.edit_title");
    expect(screenText()).toContain("crud.case_escalation.form.unsaved");
    // The returned editor starts with cards collapsed; open level 0 to see the draft.
    expect(container.querySelector("#case-escalation-level-0-panel")).toBeNull();
    await toggleLevel(0);
    expect(checkedTypeRadio(0)).toBe("escalate");
  });

  it("deletes the group by groupId only through a confirmation", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await clickButton("crud.case_escalation.action.delete");

    expect(deleteMutation).not.toHaveBeenCalled();
    expect(screenText()).toContain("crud.case_escalation.dialog.delete.title");

    await clickButton("crud.case_escalation.dialog.delete.confirm");
    await settle();

    expect(deleteMutation).toHaveBeenCalledTimes(1);
    expect(deleteMutation.mock.calls[0][0]).toBe("group-1");
  });
});
