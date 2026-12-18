import { describe, expect, it } from "vitest";
import type { EscalationPreviewItem } from "@/cms/types/caseEscalationSend";
import {
  canSendPreviewItem,
  createPreviewDrafts,
  createPreviewStatuses,
  draftFromPreviewEmail,
  isDraftDirty,
  resetPreviewDraft,
  setPreviewStatus,
  updatePreviewDraft
} from "./previewDraftState";

/**
 * The rule this file exists to protect: the preview response is a READ-ONLY original, and every
 * edit belongs to exactly one item. A reader can open Email 2, change it, open Email 3, change that,
 * come back to Email 2 and find their words — and no edit can ever appear in Email 3, in the
 * original, or in the request that was already built for another item.
 */
const items = (): EscalationPreviewItem[] => [
  {
    clientId: "preview-1",
    index: 1,
    email: { to: ["one@x.com"], cc: [], bcc: [], subject: "one", body: "<p>one</p>" }
  },
  {
    clientId: "preview-2",
    index: 2,
    email: { to: ["two@x.com"], cc: ["cc@x.com"], bcc: [], subject: "two", body: "<p>two</p>" }
  },
  {
    clientId: "preview-3",
    index: 3,
    email: { to: ["three@x.com"], cc: [], bcc: ["bcc@x.com"], subject: "three", body: "<p>three</p>" }
  }
];

const snapshot = (value: unknown): string => JSON.stringify(value);

describe("createPreviewDrafts", () => {
  it("seeds one draft per item, keyed by the client id", () => {
    const drafts = createPreviewDrafts(items());
    expect(Object.keys(drafts).sort()).toEqual(["preview-1", "preview-2", "preview-3"]);
    expect(drafts["preview-2"].subject).toBe("two");
  });

  it("copies recipient arrays instead of sharing them with the response", () => {
    const source = items();
    const drafts = createPreviewDrafts(source);
    expect(drafts["preview-1"].to).toEqual(["one@x.com"]);
    expect(drafts["preview-1"].to).not.toBe(source[0].email.to);
  });
});

describe("updatePreviewDraft", () => {
  it("edits only the addressed draft and leaves every other draft identical", () => {
    const drafts = createPreviewDrafts(items());
    const next = updatePreviewDraft(drafts, "preview-2", {
      subject: "Edited two",
      body: "<p>Edited</p>"
    });

    expect(next["preview-2"].subject).toBe("Edited two");
    expect(next["preview-1"]).toBe(drafts["preview-1"]);
    expect(next["preview-3"]).toBe(drafts["preview-3"]);
    expect(next["preview-1"].subject).toBe("one");
    expect(next["preview-3"].body).toBe("<p>three</p>");
  });

  it("never mutates the original preview response", () => {
    const source = items();
    const before = snapshot(source);

    const drafts = createPreviewDrafts(source);
    updatePreviewDraft(drafts, "preview-1", { subject: "changed", to: ["other@x.com"] });
    updatePreviewDraft(drafts, "preview-3", { body: "<p>changed</p>" });

    expect(snapshot(source)).toBe(before);
    expect(source[0].email.subject).toBe("one");
    expect(source[2].email.body).toBe("<p>three</p>");
  });

  it("keeps an edited draft across selection changes, because selection is not part of the map", () => {
    // Selecting another item is a component concern; the store never clears a draft on its own.
    const drafts = createPreviewDrafts(items());
    const edited = updatePreviewDraft(drafts, "preview-1", { body: "<p>kept</p>" });
    const afterVisitingItemThree = updatePreviewDraft(edited, "preview-3", { subject: "three edited" });

    expect(afterVisitingItemThree["preview-1"].body).toBe("<p>kept</p>");
    expect(afterVisitingItemThree["preview-3"].subject).toBe("three edited");
  });

  it("ignores an unknown client id instead of adding an item", () => {
    const drafts = createPreviewDrafts(items());
    expect(updatePreviewDraft(drafts, "preview-9", { subject: "ghost" })).toBe(drafts);
    expect(Object.keys(drafts)).toHaveLength(3);
  });

  it("replaces a whole recipient array when one is patched", () => {
    const drafts = updatePreviewDraft(createPreviewDrafts(items()), "preview-2", { to: ["new@x.com"] });
    expect(drafts["preview-2"].to).toEqual(["new@x.com"]);
    expect(drafts["preview-2"].cc).toEqual(["cc@x.com"]);
  });
});

describe("dirtiness and reset", () => {
  it("reports a fresh draft as clean and an edited one as dirty", () => {
    const source = items();
    const drafts = createPreviewDrafts(source);

    expect(isDraftDirty(drafts["preview-1"], source[0])).toBe(false);
    const edited = updatePreviewDraft(drafts, "preview-1", { subject: "mine" });
    expect(isDraftDirty(edited["preview-1"], source[0])).toBe(true);
    // A reordered recipient list is still a change.
    const reordered = updatePreviewDraft(drafts, "preview-1", { to: ["one@x.com", "two@x.com"] });
    expect(isDraftDirty(reordered["preview-1"], source[0])).toBe(true);
  });

  it("restores the backend's values on request, and only that item", () => {
    const source = items();
    const drafts = updatePreviewDraft(createPreviewDrafts(source), "preview-1", {
      subject: "discard me",
      body: "<p>discard me</p>",
      to: ["gone@x.com"]
    });
    const otherEdited = updatePreviewDraft(drafts, "preview-2", { subject: "keep me" });

    const reset = resetPreviewDraft(otherEdited, source[0]);

    expect(reset["preview-1"]).toEqual(draftFromPreviewEmail(source[0].email));
    expect(isDraftDirty(reset["preview-1"], source[0])).toBe(false);
    expect(reset["preview-2"].subject).toBe("keep me");
  });

  it("makes reset a no-op for a client id that does not exist", () => {
    const drafts = createPreviewDrafts(items());
    expect(resetPreviewDraft(drafts, { clientId: "preview-9", index: 9, email: draftFromPreviewEmail(items()[0].email) }))
      .toBe(drafts);
  });
});

describe("send status", () => {
  it("starts every item as ready", () => {
    const statuses = createPreviewStatuses(items());
    expect(statuses).toEqual({ "preview-1": "ready", "preview-2": "ready", "preview-3": "ready" });
  });

  it("moves one item without touching the others", () => {
    const statuses = setPreviewStatus(createPreviewStatuses(items()), "preview-2", "sent");
    expect(statuses["preview-2"]).toBe("sent");
    expect(statuses["preview-1"]).toBe("ready");
    expect(statuses["preview-3"]).toBe("ready");
  });

  it("ignores an unknown client id", () => {
    const statuses = createPreviewStatuses(items());
    expect(setPreviewStatus(statuses, "preview-9", "sent")).toBe(statuses);
  });

  it("allows a retry after a failure but never after a confirmed send", () => {
    expect(canSendPreviewItem("ready")).toBe(true);
    expect(canSendPreviewItem("failed")).toBe(true);
    expect(canSendPreviewItem("sending")).toBe(false);
    expect(canSendPreviewItem("sent")).toBe(false);
  });
});
