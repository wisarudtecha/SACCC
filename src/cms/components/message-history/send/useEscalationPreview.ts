// src/cms/components/message-history/send/useEscalationPreview.ts
//
// The one read of the backend-prepared preview, plus the draft/status state that goes with it.
//
// THREE DECISIONS THAT DECIDE WHETHER THIS SCREEN LIES
// ---------------------------------------------------
// 1. ONLY THE PREVIEW MOUNT USES THIS HOOK. Manual compose is independent of the preview (§6), so
//    the compose panel renders without this hook at all - opening it must not cost a preview
//    request for a case whose levels the reader may never look at.
// 2. `currentData`, NEVER `data`. The query's argument is the case id, and RTK Query's `data` keeps
//    serving the previous argument's payload until the new one SUCCEEDS. A failed read never
//    succeeds, so `data` would show the previous case's emails under one that has none.
// 3. A FAILED READ IS NOT AN EMPTY PREVIEW. `readCaseEscalationPreview` returns `null` for a
//    rejection (including the BFF's HTTP-style `status: "401"` envelope, which the shared classifier
//    calls "unknown"), and only a real empty array produces the empty state.
//
// The drafts are re-seeded only when the RESPONSE OBJECT changes. RTK Query applies structural
// sharing, so a refetch of unchanged data hands back the same reference and cannot wipe an edit in
// progress; a genuinely new preview result does re-seed, which is what "a refreshed preview is a new
// result" means (§5.4).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGetCaseEscalationPreviewQuery } from "@/cms/store/api/caseEscalationSendApi";
import {
  readCaseEscalationPreview,
  readCaseEscalationPreviewFailureMessage
} from "@/cms/utils/caseEscalationPreview";
import type { EscalationPreviewItem } from "@/cms/types/caseEscalationSend";
import {
  createPreviewDrafts,
  createPreviewStatuses,
  resetPreviewDraft,
  setPreviewStatus,
  updatePreviewDraft,
  type PreviewDraftMap,
  type PreviewSendStatus,
  type PreviewStatusMap,
  type SendEmailDraft
} from "./previewDraftState";

export type EscalationPreviewState = "loading" | "ready" | "empty" | "error";

export interface UseEscalationPreviewResult {
  state: EscalationPreviewState;
  /** The backend's rows, in its order. Never mutated. */
  items: EscalationPreviewItem[];
  drafts: PreviewDraftMap;
  statuses: PreviewStatusMap;
  selectedId: string | null;
  selectedItem: EscalationPreviewItem | null;
  selectedDraft: SendEmailDraft | null;
  /** The server's own wording for a failed read; `""` when it said nothing. */
  errorMessage: string;
  select: (clientId: string) => void;
  patchDraft: (clientId: string, patch: Partial<SendEmailDraft>) => void;
  resetDraft: (clientId: string) => void;
  markStatus: (clientId: string, status: PreviewSendStatus) => void;
  retry: () => void;
}

export const useEscalationPreview = (caseId: string): UseEscalationPreviewResult => {
  const query = useGetCaseEscalationPreviewQuery(caseId, { skip: caseId.trim() === "" });

  const envelope = query.currentData as unknown;
  // "loading" (no response yet), "invalid" (a rejected or unreadable envelope) and a real list are
  // three different things, and collapsing the first two into `null` is how a screen ends up showing
  // an empty state over a failed read.
  const read = useMemo<
    { kind: "loading" } | { kind: "invalid" } | { kind: "list"; items: EscalationPreviewItem[] }
  >(() => {
    if (envelope === undefined) {
      return { kind: "loading" };
    }
    const list = readCaseEscalationPreview(envelope);
    return list === null ? { kind: "invalid" } : { kind: "list", items: list };
  }, [envelope]);

  const items = read.kind === "list" ? read.items : null;

  const [drafts, setDrafts] = useState<PreviewDraftMap>({});
  const [statuses, setStatuses] = useState<PreviewStatusMap>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // The response object whose rows are currently seeded. Identity, not content: RTK Query returns
  // the same reference for an unchanged payload, so a refetch cannot discard an edit in progress.
  const seededRef = useRef<EscalationPreviewItem[] | null>(null);
  useEffect(() => {
    if (!items) {
      return;
    }
    if (seededRef.current === items) {
      return;
    }
    seededRef.current = items;
    setDrafts(createPreviewDrafts(items));
    setStatuses(createPreviewStatuses(items));
    setSelectedId((previous) =>
      items.some((item) => item.clientId === previous) ? previous : (items[0]?.clientId ?? null)
    );
  }, [items]);

  const state: EscalationPreviewState = (() => {
    if (query.isError || read.kind === "invalid") {
      return "error";
    }
    if (read.kind === "loading") {
      return "loading";
    }
    return read.items.length === 0 ? "empty" : "ready";
  })();

  const errorMessage = useMemo(() => {
    if (query.isError) {
      return "";
    }
    return read.kind === "invalid" ? readCaseEscalationPreviewFailureMessage(envelope) : "";
  }, [envelope, query.isError, read.kind]);

  const select = useCallback((clientId: string) => {
    setSelectedId(clientId);
  }, []);

  const patchDraft = useCallback((clientId: string, patch: Partial<SendEmailDraft>) => {
    setDrafts((previous) => updatePreviewDraft(previous, clientId, patch));
  }, []);

  const resetDraft = useCallback(
    (clientId: string) => {
      const item = items?.find((candidate) => candidate.clientId === clientId);
      if (!item) {
        return;
      }
      setDrafts((previous) => resetPreviewDraft(previous, item));
    },
    [items]
  );

  const markStatus = useCallback((clientId: string, status: PreviewSendStatus) => {
    setStatuses((previous) => setPreviewStatus(previous, clientId, status));
  }, []);

  const retry = useCallback(() => {
    void query.refetch();
  }, [query]);

  const selectedItem = useMemo(
    () => items?.find((item) => item.clientId === selectedId) ?? null,
    [items, selectedId]
  );

  return {
    state,
    items: items ?? [],
    drafts,
    statuses,
    selectedId,
    selectedItem,
    selectedDraft: selectedId ? drafts[selectedId] ?? null : null,
    errorMessage,
    select,
    patchDraft,
    resetDraft,
    markStatus,
    retry
  };
};
