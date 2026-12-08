// src/core/components/email-escalation/EmailEscalationManagement.tsx
//
// Email Escalation Management — preliminary UI (Phase 1).
//
// Three independent levels, each with its own Email Subject, each able to insert a
// placeholder into that subject. All three read the SAME placeholder collection
// from one `useEmailPlaceholders()` call, so the definitions are requested once and
// shared.
//
// THIS IS A DRAFT FORM ON PURPOSE:
//   - subject values live in local state, one per level;
//   - there is no Escalation Save/Update call, no fake endpoint, and no request
//     when a subject changes — the Escalation API does not exist yet;
//   - recipients, timing and trigger conditions are not part of this screen.
// The banner says so, so nobody mistakes an unsaved draft for stored configuration.
import React, { useState } from "react";
import EscalationLevelCard from "@/core/components/email-escalation/EscalationLevelCard";
import { useEmailPlaceholders } from "@/core/components/email-placeholder/useEmailPlaceholders";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  createEmptyEscalationSubjectDraft,
  ESCALATION_LEVELS,
  type EscalationLevel,
  type EscalationSubjectDraft
} from "@/core/types/emailEscalation";

const EmailEscalationManagement: React.FC = () => {
  const { t } = useTranslation();

  // One read for all three levels — the placeholder definitions are shared data.
  const placeholderSource = useEmailPlaceholders();

  const [subjects, setSubjects] = useState<EscalationSubjectDraft>(
    createEmptyEscalationSubjectDraft
  );

  // Each level writes only its own key, so editing one subject can never touch
  // another level's value.
  const setSubject = (level: EscalationLevel, value: string) => {
    setSubjects((previous) => (previous[level] === value ? previous : { ...previous, [level]: value }));
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-white/3">
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          {t("crud.email_escalation.title")}
        </h3>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {t("crud.email_escalation.subtitle")}
        </p>
      </div>

      <div
        role="note"
        className="mb-5 rounded-lg border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-800 dark:border-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-100"
      >
        <p className="font-semibold">{t("crud.email_escalation.draft.title")}</p>
        <p className="mt-0.5">{t("crud.email_escalation.draft.body")}</p>
      </div>

      <div className="flex flex-col gap-5">
        {ESCALATION_LEVELS.map((level) => (
          <EscalationLevelCard
            key={level}
            level={level}
            subject={subjects[level]}
            onSubjectChange={(value) => setSubject(level, value)}
            source={placeholderSource}
          />
        ))}
      </div>
    </div>
  );
};

export default EmailEscalationManagement;
