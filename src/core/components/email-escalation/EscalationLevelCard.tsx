// src/core/components/email-escalation/EscalationLevelCard.tsx
//
// One escalation level: its heading (level number + business name) and its own
// Email Subject field.
//
// Presentational and stateless: the level's subject value and its change handler
// come from the page, which keeps one value per level. The placeholder source is
// the SAME object for all three levels, so the definitions are fetched once.
import React from "react";
import EscalationSubjectInput from "@/core/components/email-escalation/EscalationSubjectInput";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { EscalationLevel } from "@/core/types/emailEscalation";

/** i18n key fragment for each level's business name (Level 1 = Initial, ...). */
const LEVEL_NAME_KEYS: Record<EscalationLevel, string> = {
  1: "initial",
  2: "secondary",
  3: "final"
};

export interface EscalationLevelCardProps {
  level: EscalationLevel;
  /** This level's Email Subject — independent of the other levels. */
  subject: string;
  onSubjectChange: (value: string) => void;
  /** Shared placeholder collection (identical object for every level). */
  source: EmailPlaceholderSource;
}

const EscalationLevelCard: React.FC<EscalationLevelCardProps> = ({
  level,
  subject,
  onSubjectChange,
  source
}) => {
  const { t } = useTranslation();
  const nameKey = LEVEL_NAME_KEYS[level];
  const headingId = `escalation-level-${level}-heading`;

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border border-gray-200 p-4 dark:border-gray-800 dark:bg-white/2"
    >
      <div className="mb-4">
        <h4 id={headingId} className="text-sm font-semibold text-gray-900 dark:text-white">
          {t("crud.email_escalation.level", { level })}
          {" — "}
          {t(`crud.email_escalation.level_name.${nameKey}`)}
        </h4>
        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
          {t(`crud.email_escalation.level_hint.${nameKey}`)}
        </p>
      </div>

      <EscalationSubjectInput
        level={level}
        value={subject}
        onChange={onSubjectChange}
        source={source}
      />
    </section>
  );
};

export default EscalationLevelCard;
