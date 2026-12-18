// src/cms/pages/Case/MessageHistory.tsx
//
// The global Message History page, mounted at /cms/message-history.
//
// The page owns the URL; the workspace owns the data. The position (folder, page, page size, open
// message) lives in the query string, which is what makes Back work: clicking a case id pushes a
// new entry, and the entry before it already describes everything the reader was looking at. It is
// also why the sidebar/topbar entries RESET the screen — they link to the bare path, so no
// parameters survive.
//
// `caseId` is different: it is the route's own scope, not the reader's position, so it is read from
// the query string as a prop and preserved when the position is written back. The id comes from the
// URL only — never from a message subject or body.
//
// Writes use `replace: true` on purpose: paging is not a navigation the reader should have to press
// Back through, and a single Back from a case detail must return here rather than to page 1.
//
// Permission (`case.view_history`) is enforced by the route in src/cms/App.tsx.
import React, { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import MessageHistoryWorkspace from "@/cms/components/message-history/MessageHistoryWorkspace";
import {
  readMessageHistoryParams,
  writeMessageHistoryParams
} from "@/cms/components/message-history/messageHistoryUrl";
import type { MessageHistoryUrlState } from "@/cms/components/message-history/messageHistoryUrl";

const MessageHistoryPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const caseId = (searchParams.get("caseId") ?? "").trim();

  // Read once, at mount, by the workspace (its initial state). Recomputing on a later navigation
  // is harmless because the workspace ignores initials after mount.
  const initialState = useMemo(() => readMessageHistoryParams(searchParams), [searchParams]);

  const handleStateChange = useCallback(
    (state: MessageHistoryUrlState) => {
      setSearchParams(
        previous => {
          const next = writeMessageHistoryParams(state);
          const caseScope = previous.get("caseId");
          if (caseScope !== null && caseScope !== "") {
            next.set("caseId", caseScope);
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  return (
    <div className="p-4 sm:p-6">
      <MessageHistoryWorkspace
        caseId={caseId}
        layout="page"
        initialState={initialState}
        onStateChange={handleStateChange}
      />
    </div>
  );
};

export default MessageHistoryPage;
