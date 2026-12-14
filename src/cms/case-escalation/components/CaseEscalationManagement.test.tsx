// @vitest-environment jsdom
//
// The screen's WIRING, driven the way an admin drives it: pick a scope in the two
// searchable pickers, add a configuration, fill a level (radio for the kind, searchable
// picker for the template), confirm the save, edit, page the list.
//
// The pure helpers are covered separately; this file is about the parts unit tests
// cannot reach - the hook's draft state, the sweep, the modal + confirmation gating, and
// that the payload leaves with the right shape.
//
// No network: the API hooks (escalation list/detail, case types, templates,
// placeholders) are mocked, so nothing here can touch a backend.
//
// ONE THING IT CANNOT PROVE: that the catalog carries these keys. `t` echoes the key
// here on purpose (see the anti-regression note on key-echoing mocks); the keys are
// verified against `public/i18n/{en,th,cn}.json` by machine instead.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import CaseEscalationManagement from "@/cms/case-escalation/components/CaseEscalationManagement";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------- API boundaries
const CASE_TYPE_ROWS = [
  {
    typeId: "type-1",
    th: "ประเภท 1",
    en: "Type One",
    sTypeId: "sub-1",
    sTypeCode: "S1",
    subTypeTh: "ย่อย 1",
    subTypeEn: "Sub One"
  },
  {
    typeId: "type-1",
    th: "ประเภท 1",
    en: "Type One",
    sTypeId: "sub-2",
    sTypeCode: "S2",
    subTypeTh: "ย่อย 2",
    subTypeEn: "Sub Two"
  }
];

const activeTemplate = {
  msgId: "template-1",
  name: "Escalation template",
  type: "email",
  body: "",
  active: true
};

vi.mock("@/cms/store/api/serviceApi", () => ({
  useGetCaseTypesSubTypesQuery: () => ({
    data: { data: CASE_TYPE_ROWS },
    isLoading: false,
    isError: false
  })
}));

let templateTotal = 1;
/** Every `length` the screen has asked the template list for, in order. */
let templateRequests: number[] = [];

vi.mock("@/core/store/api/messageTemplateApi", () => ({
  useGetMessageTemplatesQuery: (arg: { length: number }) => {
    templateRequests.push(arg?.length ?? 0);
    return {
      data: { data: [activeTemplate], totalRecords: templateTotal },
      isLoading: false,
      isError: false
    };
  }
}));

vi.mock("@/core/components/email-placeholder/useEmailPlaceholders", () => ({
  useEmailPlaceholders: () => ({
    placeholders: [],
    isLoading: false,
    isError: false,
    refetch: () => {}
  })
}));

// The stored group: level 0 assign (inactive), level 1 escalate. Both carry the
// required subject, To recipient and template, so it is valid as stored.
const STORED_GROUP_ROWS = [
  {
    id: 19,
    groupId: "group-1",
    typeId: "type-1",
    sTypeId: "sub-1",
    level: 0,
    type: "assign",
    subject: "first",
    to: ["a@example.com"],
    cc: [],
    bcc: [],
    sla: 30,
    msgId: "template-1",
    active: false
  },
  {
    id: 20,
    groupId: "group-1",
    typeId: "type-1",
    sTypeId: "sub-1",
    level: 1,
    type: "escalate",
    subject: "second",
    to: ["b@example.com"],
    cc: [],
    bcc: [],
    sla: 40,
    msgId: "template-1",
    active: true
  }
];

const saveMutation = vi.fn(async () => ({ unwrap: async () => ({ status: "0", msg: "Success" }) }));
const deleteMutation = vi.fn(async () => ({ unwrap: async () => ({ status: "0", msg: "Success" }) }));

/** Rows the fake LIST endpoint serves, and how many requests the sweep made. */
let listRows: unknown[] = [];
let listRequests: { start: number; length: number }[] = [];
let listFailure: unknown = null;
let storedRows: unknown[] = [];

/**
 * Stands in for `useLazyGetCaseEscalationRulesQuery` and honours PAGING.
 *
 * The shape matters: RTK Query's trigger is called as `trigger(arg).unwrap()`, i.e. the
 * RETURNED PROMISE carries `unwrap`. Returning an object with an async `unwrap` makes
 * the hook throw on the call itself, which looks exactly like a failed page.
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

/**
 * Choose an option in one of the SEARCHABLE pickers.
 *
 * Those are the shared `CustomizableSelect`: a `role="combobox"` trigger (carrying the
 * id the label points at) that opens a `role="listbox"` whose options are
 * `role="option"` elements. Typing is not needed for a two-item fixture; the option is
 * clicked directly, which is also the mouse path a user takes.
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

const chooseScope = async (): Promise<void> => {
  await chooseFromPicker("case-escalation-type", "Type One");
  await chooseFromPicker("case-escalation-sub-type", "Sub One");
};

/** Type into a controlled input (the native setter is required for React to notice). */
const typeInto = async (selector: string, value: string): Promise<void> => {
  const input = query<HTMLInputElement>(selector);
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  await act(async () => {
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
};

const pressKey = async (selector: string, key: string): Promise<void> => {
  const input = query<HTMLInputElement>(selector);
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
  await settle();
};

/** Pick a Rule Type by its radio, which is how the kind is chosen now. */
const chooseTypeRadio = async (levelIndex: number, type: string): Promise<void> => {
  const radio = query<HTMLInputElement>(
    `#case-escalation-level-${levelIndex}-type-${type}`
  );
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

/** Fill the three required fields of one level, using its own ids. */
const fillLevel = async (index: number, subject: string, email: string): Promise<void> => {
  await typeInto(`#case-escalation-level-${index}-subject`, subject);
  await typeInto(`#case-escalation-level-${index}-to-input`, email);
  await pressKey(`#case-escalation-level-${index}-to-input`, "Enter");
  await chooseFromPicker(`case-escalation-level-${index}-template`, "Escalation template");
};

/** Click the editor's Save, then confirm - the API is only called on the confirmation. */
const saveThroughConfirmation = async (): Promise<void> => {
  await clickButton("crud.case_escalation.action.save");
  await clickButton("crud.case_escalation.dialog.save.confirm");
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
describe("scope", () => {
  it("asks for a scope before showing any configuration", async () => {
    await renderScreen();
    expect(screenText()).toContain("crud.case_escalation.scope.required");
  });

  it("does not call the list API until a scope is chosen", async () => {
    await renderScreen();
    expect(triggerList).not.toHaveBeenCalled();
  });

  it("offers only the sub-types of the chosen case type", async () => {
    await renderScreen();
    await chooseFromPicker("case-escalation-type", "Type One");

    const trigger = query<HTMLElement>("#case-escalation-sub-type");
    await act(async () => {
      trigger.click();
    });
    await settle();

    const listbox = query<HTMLElement>("#case-escalation-sub-type-listbox");
    const labels = [...listbox.querySelectorAll('[role="option"]')].map(node =>
      (node.textContent ?? "").trim()
    );
    expect(labels).toEqual(["Sub One", "Sub Two"]);
  });

  it("shows the empty state when the scope has no configuration", async () => {
    await renderScreen();
    await chooseScope();

    expect(screenText()).toContain("crud.case_escalation.list.empty");
  });
});

describe("group list paging", () => {
  it("sweeps further pages while one comes back full", async () => {
    // More rows than one page: a full first page must not be mistaken for the end.
    listRows = Array.from({ length: 150 }, (_, index) => ({
      ...STORED_GROUP_ROWS[0],
      id: 1000 + index,
      groupId: `group-${index}`,
      level: 0
    }));

    await renderScreen();
    await chooseScope();

    expect(listRequests.map(request => request.start)).toEqual([0, 100]);
    // One configuration per row, so the table caps at the page size and paginates.
    expect(queryAll("[data-testid='none']")).toHaveLength(0);
    expect(screenText()).toContain("crud.case_escalation.action.edit");
  });

  it("stops after one page when the page comes back short", async () => {
    listRows = [STORED_GROUP_ROWS[0]];

    await renderScreen();
    await chooseScope();

    expect(listRequests.map(request => request.start)).toEqual([0]);
  });

  it("reports a failed page as an error, never as an empty list", async () => {
    listFailure = new Error("boom");

    await renderScreen();
    await chooseScope();

    expect(screenText()).toContain("crud.case_escalation.list.error");
    expect(screenText()).not.toContain("crud.case_escalation.list.empty");
  });
});

describe("template list paging", () => {
  it("offers load-more only when the server reports more templates than were fetched", async () => {
    templateTotal = 120;

    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.create");

    expect(buttonsByText("crud.case_escalation.field.template.load_more")).toHaveLength(1);
    expect(templateRequests.at(-1)).toBe(50);
  });

  it("asks for a larger page when load-more is pressed", async () => {
    templateTotal = 120;

    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.create");
    await clickButton("crud.case_escalation.field.template.load_more");

    expect(templateRequests.at(-1)).toBe(100);
  });
});

describe("the editor is a modal that cannot save by accident", () => {
  it("opens in a dialog, not inline", async () => {
    await renderScreen();
    await chooseScope();

    // Nothing to edit before the dialog is opened.
    expect(container.querySelector("#case-escalation-level-0-header")).toBeNull();

    await clickButton("crud.case_escalation.action.create");

    expect(screenText()).toContain("crud.case_escalation.form.create_title");
    expect(container.querySelector("#case-escalation-level-0-header")).not.toBeNull();
  });

  it("starts with exactly one Assign rule at level 0", async () => {
    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.create");

    expect(checkedTypeRadio(0)).toBe("assign");
    expect(container.querySelector("#case-escalation-level-1-header")).toBeNull();
  });

  it("does NOT call the API when Save is pressed: it asks for confirmation first", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.edit");

    await clickButton("crud.case_escalation.action.save");

    expect(saveMutation).not.toHaveBeenCalled();
    expect(screenText()).toContain("crud.case_escalation.dialog.save.title");

    await clickButton("crud.case_escalation.dialog.save.confirm");

    expect(saveMutation).toHaveBeenCalledTimes(1);
  });

  it("keeps the editor and the draft when the confirmation is cancelled", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.edit");
    await clickButton("crud.case_escalation.action.save");
    await clickButton("crud.case_escalation.dialog.cancel");

    expect(saveMutation).not.toHaveBeenCalled();
    expect(container.querySelector("#case-escalation-level-0-header")).not.toBeNull();
  });

  it("refuses to save a rule until its three required fields are filled", async () => {
    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.create");

    expect(screenText()).toContain("crud.case_escalation.validation.empty_subject");
    expect(screenText()).toContain("crud.case_escalation.validation.empty_to");
    expect(screenText()).toContain("crud.case_escalation.validation.empty_msgId");
    expect(buttonsByText("crud.case_escalation.action.save")[0].disabled).toBe(true);

    await typeInto("#case-escalation-level-0-subject", "Case needs attention");
    expect(screenText()).not.toContain("crud.case_escalation.validation.empty_subject");
    expect(buttonsByText("crud.case_escalation.action.save")[0].disabled).toBe(true);

    await typeInto("#case-escalation-level-0-to-input", "ops@example.com");
    await pressKey("#case-escalation-level-0-to-input", "Enter");
    expect(screenText()).not.toContain("crud.case_escalation.validation.empty_to");

    await chooseFromPicker("case-escalation-level-0-template", "Escalation template");
    expect(screenText()).not.toContain("crud.case_escalation.validation.empty_msgId");
    expect(buttonsByText("crud.case_escalation.action.save")[0].disabled).toBe(false);
  });

  it("treats a whitespace-only subject as empty", async () => {
    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.create");

    await typeInto("#case-escalation-level-0-subject", "   ");
    expect(screenText()).toContain("crud.case_escalation.validation.empty_subject");
  });
});

describe("rule type is a radio group", () => {
  it("offers both kinds and lets a level other than 0 be the Assign rule", async () => {
    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.create");

    // Both kinds are rendered as radios, so neither is hidden behind a dropdown.
    expect(container.querySelector("#case-escalation-level-0-type-assign")).not.toBeNull();
    expect(container.querySelector("#case-escalation-level-0-type-escalate")).not.toBeNull();

    await chooseTypeRadio(0, "escalate");
    expect(checkedTypeRadio(0)).toBe("escalate");
    expect(screenText()).toContain("crud.case_escalation.validation.missing_assign");
  });

  it("appends a new level as escalate and numbers it next", async () => {
    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.create");
    await fillLevel(0, "first rule", "ops@example.com");

    await clickButton("crud.case_escalation.action.add_level");

    expect(container.querySelector("#case-escalation-level-1-header")).not.toBeNull();
    await toggleLevel(1);
    expect(checkedTypeRadio(0)).toBe("assign");
    expect(checkedTypeRadio(1)).toBe("escalate");
  });
});

describe("removing a level", () => {
  it("renumbers the survivors and keeps their kinds", async () => {
    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.create");
    await fillLevel(0, "first rule", "ops@example.com");
    await clickButton("crud.case_escalation.action.add_level");
    await clickButton("crud.case_escalation.action.add_level");

    // 0 assign, 1 escalate, 2 escalate -> remove level 0.
    await clickButton("crud.case_escalation.action.remove_level");

    expect(container.querySelector("#case-escalation-level-2-header")).toBeNull();
    await toggleLevel(0);
    await toggleLevel(1);

    expect(checkedTypeRadio(0)).toBe("escalate");
    expect(checkedTypeRadio(1)).toBe("escalate");
    // The new level 0 was NOT forced back to assign, so there is no Assign rule left.
    expect(screenText()).toContain("crud.case_escalation.validation.missing_assign");
  });

  it("never calls the delete API to remove a level", async () => {
    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.create");
    await fillLevel(0, "first rule", "ops@example.com");
    await clickButton("crud.case_escalation.action.add_level");
    await clickButton("crud.case_escalation.action.remove_level");

    expect(deleteMutation).not.toHaveBeenCalled();
  });
});

describe("an existing configuration", () => {
  it("renders one row per configuration, and Edit opens that group", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await chooseScope();

    // One configuration is one row, even though it holds two levels.
    expect(buttonsByText("crud.case_escalation.action.edit")).toHaveLength(1);

    await clickButton("crud.case_escalation.action.edit");

    expect(screenText()).toContain("crud.case_escalation.form.edit_title");
    await toggleLevel(1);
    expect(checkedTypeRadio(0)).toBe("assign");
    expect(checkedTypeRadio(1)).toBe("escalate");
  });

  it("warns, but does not block, when the only Assign rule is inactive", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.edit");

    expect(screenText()).toContain("crud.case_escalation.validation.no_active_assign");
    expect(buttonsByText("crud.case_escalation.action.save")[0].disabled).toBe(false);
    expect(screenText()).not.toContain("crud.case_escalation.validation.missing_assign");
  });

  it("does not treat an untouched stored group as having unsaved changes", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.edit");

    expect(screenText()).not.toContain("crud.case_escalation.form.unsaved");
  });

  it("marks the draft unsaved once a level is edited, and asks before discarding", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.edit");

    await toggleLevel(1);
    await chooseTypeRadio(1, "assign");
    expect(screenText()).toContain("crud.case_escalation.form.unsaved");

    // Closing asks first; keeping on editing leaves the draft alone.
    await clickButton("crud.case_escalation.action.cancel");
    expect(screenText()).toContain("crud.case_escalation.dialog.discard.title");

    await clickButton("crud.case_escalation.dialog.keep_editing");
    expect(screenText()).toContain("crud.case_escalation.form.unsaved");
  });

  it("saves the whole group by typeId + sTypeId, never a groupId or a level id", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await chooseScope();
    await clickButton("crud.case_escalation.action.edit");

    await saveThroughConfirmation();

    expect(saveMutation).toHaveBeenCalledTimes(1);
    const payload = saveMutation.mock.calls[0][0] as unknown as {
      typeId: string;
      sTypeId: string;
      levels: Record<string, unknown>[];
    };

    expect(payload.typeId).toBe("type-1");
    expect(payload.sTypeId).toBe("sub-1");
    expect(payload).not.toHaveProperty("groupId");
    expect(payload.levels).toHaveLength(2);
    expect(payload.levels.map(level => level.level)).toEqual([0, 1]);
    for (const level of payload.levels) {
      expect(Object.keys(level).sort()).toEqual(
        ["active", "bcc", "cc", "level", "msgId", "sla", "subject", "to", "type"].sort()
      );
    }
  });

  it("deletes the group by groupId only through a confirmation", async () => {
    listRows = STORED_GROUP_ROWS;
    storedRows = STORED_GROUP_ROWS;

    await renderScreen();
    await chooseScope();

    await clickButton("crud.case_escalation.action.delete");

    expect(deleteMutation).not.toHaveBeenCalled();
    expect(screenText()).toContain("crud.case_escalation.dialog.delete.title");

    await clickButton("crud.case_escalation.dialog.delete.confirm");

    expect(deleteMutation).toHaveBeenCalledTimes(1);
    expect(deleteMutation.mock.calls[0][0]).toBe("group-1");
  });
});
