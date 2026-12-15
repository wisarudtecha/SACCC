// /src/cms/pages/Admin/CaseEscalationManagement.tsx
/**
 * @fileoverview Case Escalation Management page.
 *
 * @description
 * Dynamic escalation-rule configuration per Case Type and Case Sub-Type: up to 10
 * levels, each with its own Assign/Escalate kind, email subject (with shared
 * placeholders), To/Cc/Bcc recipients, SLA in minutes, email template and active
 * flag. Group-scoped create / read / update / delete against
 * `CaseEscalationRule.{GetList,GetById,Save,Delete}`.
 *
 * This replaces the previous static three-level "Email Escalation" draft screen,
 * which had no API behind it.
 *
 * Route-gated by `settings.view`, the same permission the rest of System
 * Configuration uses. Structurally mirrors CaseResultManagement: a thin page that
 * owns the breadcrumb and the permission gate, with the feature under
 * `src/cms/case-escalation/`.
 */

import React from "react";
import { ProtectedRoute } from "@/core/components/auth/ProtectedRoute";
import { useTranslation } from "@/core/hooks/useTranslation";
import PageBreadcrumb from "@/core/components/common/PageBreadCrumb";
import PageMeta from "@/core/components/common/PageMeta";
import CaseEscalationManagement from "@/cms/components/admin/system-configuration/case-escalation/CaseEscalationManagement";

const CaseEscalationManagementPage: React.FC = () => {
  const { t } = useTranslation();

  return (
    <>
      <PageMeta
        title="Case Escalation Management | Cloud Contact Center"
        description="Configure escalation rules per case type and sub-type: levels, rule kinds, email subjects, recipients, SLA and templates."
      />

      <ProtectedRoute requiredPermissions={["settings.view"]}>
        <PageBreadcrumb
          pageTitle={t("navigation.sidebar.main.system_configuration.nested.case_escalation_management")}
        />

        <CaseEscalationManagement />
      </ProtectedRoute>
    </>
  );
};

export default CaseEscalationManagementPage;
