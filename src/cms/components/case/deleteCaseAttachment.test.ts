// The delete body is what tells the BFF WHICH storage object to remove, so a wrong `path` asks it
// to delete a key that does not exist (or, worse, one that belongs to a different attachment).
// See `src/cms/store/api/graphql/attachmentQueries.ts` for the mapping these fields feed.
import { describe, expect, test } from "vitest";
import { buildAttachmentDeleteBody } from "./deleteCaseAttachment";
import type { Attachment } from "@/cms/types/case";

const attachment = (overrides: Partial<Attachment> = {}): Attachment => ({
  id: 1,
  orgId: "ORG-1",
  caseId: "C-1",
  type: "case",
  attId: "ATT-1",
  attName: "damage.jpg",
  attUrl: "https://storage/case/ATT-1/damage.jpg",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  createdBy: "tester",
  updatedBy: "tester",
  ...overrides,
});

describe("buildAttachmentDeleteBody", () => {
  test("maps an attachment to the DeleteFileCMSInput shape", () => {
    expect(buildAttachmentDeleteBody(attachment(), "C-1")).toEqual({
      attId: "ATT-1",
      filename: "damage.jpg",
      caseId: "C-1",
      path: "case",
    });
  });

  // Regression: the handler used to hardcode path "case" for every attachment, but the
  // close/cancel result picker uploads under path "close". Removing one of those files asked the
  // BFF to delete it from the wrong folder.
  test("takes the storage folder from the attachment, not from the caller", () => {
    const body = buildAttachmentDeleteBody(attachment({ type: "close" }), "C-1");

    expect(body.path).toBe("close");
  });

  test("falls back to the case folder only when the attachment carries no type", () => {
    expect(buildAttachmentDeleteBody(attachment({ type: "" }), "C-1").path).toBe("case");
  });

  test("passes an empty caseId through, because the BFF declares it optional", () => {
    expect(buildAttachmentDeleteBody(attachment(), "").caseId).toBe("");
  });

  test("uses attId and attName - not the numeric id or the url - for the wire fields", () => {
    const body = buildAttachmentDeleteBody(attachment(), "C-1");

    expect(body.attId).toBe("ATT-1");
    expect(body.filename).toBe("damage.jpg");
    expect(body).not.toHaveProperty("id");
    expect(body).not.toHaveProperty("attUrl");
  });
});
