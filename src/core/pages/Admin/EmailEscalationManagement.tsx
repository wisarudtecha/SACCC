// src/core/pages/Admin/EmailEscalationManagement.tsx
/**
 * @fileoverview Email Escalation Management (preliminary, Phase 1).
 *
 * @description
 * Thin route wrapper for the three-level escalation screen. The levels, their
 * subjects and the placeholder integration live in the component; this file only
 * owns the page chrome and the route-level permission gate (`settings.view`, the
 * same family as Email Templates).
 *
 * Scope: each level's Email Subject with placeholder insertion. Escalation
 * configuration (recipients, timing, trigger conditions, save/update) is not
 * implemented — no Escalation API exists yet — so the screen is an explicit,
 * unsaved draft.
 */
import React from "react";
import { ProtectedRoute } from "@/core/components/auth/ProtectedRoute";
import { useTranslation } from "@/core/hooks/useTranslation";
import EmailEscalationManagementComponent from "@/core/components/email-escalation/EmailEscalationManagement";
import PageBreadcrumb from "@/core/components/common/PageBreadCrumb";
import PageMeta from "@/core/components/common/PageMeta";

const EmailEscalationManagementPage: React.FC = () => {
  const { t } = useTranslation();

  return (
    <>
      <PageMeta
        title="Email Escalation | Cloud Contact Center"
        description="Draft the email subjects used by the three escalation levels."
      />

      <ProtectedRoute requiredPermissions={["settings.view"]}>
        <PageBreadcrumb
          pageTitle={t("navigation.super_app.topbar.more.menu.system_config.sub_menu.email_escalation")}
        />

        <EmailEscalationManagementComponent />
      </ProtectedRoute>
    </>
  );
};

export default EmailEscalationManagementPage;
