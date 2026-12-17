// src/cms/pages/Case/MessageHistory.tsx
//
// The global Message History page, mounted at /cms/message-history.
//
// One route serves both contexts: `?caseId=<id>` scopes the screen to that case, and an absent (or
// blank) parameter is the global history. The id comes from the URL only — never from a message
// subject or body — so a deep link is a complete description of what is on screen.
//
// Permission (`case.view_history`) is enforced by the route in src/cms/App.tsx, the same way the
// other case screens are.
import React from "react";
import { useSearchParams } from "react-router-dom";
import MessageHistoryWorkspace from "@/cms/components/message-history/MessageHistoryWorkspace";

const MessageHistoryPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const caseId = (searchParams.get("caseId") ?? "").trim();

  return (
    <div className="p-4 sm:p-6">
      <MessageHistoryWorkspace caseId={caseId} layout="page" />
    </div>
  );
};

export default MessageHistoryPage;
