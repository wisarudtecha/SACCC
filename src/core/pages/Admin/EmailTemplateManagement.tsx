// src/core/pages/Admin/EmailTemplateManagement.tsx
/**
 * @fileoverview Email Template Management (System Configuration).
 *
 * @description
 * Thin route wrapper for the Email Template CRUD screen. The list, dialogs and
 * their data fetching live in the component so this file only owns the page
 * chrome and the route-level permission gate (`settings.view`, the same family
 * as Case Result Management).
 *
 * Scope is Phase 0: reusable HTML templates only. Subject, escalation-level
 * selection, placeholder definitions and reference management belong to Email
 * Escalation Management and are not implemented here.
 */
import React from "react";
import { ProtectedRoute } from "@/core/components/auth/ProtectedRoute";
import { useTranslation } from "@/core/hooks/useTranslation";
import EmailTemplateManagementComponent from "@/core/components/admin/email-template/EmailTemplateManagement";
import PageBreadcrumb from "@/core/components/common/PageBreadCrumb";
import PageMeta from "@/core/components/common/PageMeta";

const EmailTemplateManagementPage: React.FC = () => {
  const { t } = useTranslation();

  return (
    <>
      <PageMeta
        title="Email Templates | Cloud Contact Center"
        description="Manage reusable HTML email templates used by email escalation."
      />

      <ProtectedRoute requiredPermissions={["settings.view"]}>
        <PageBreadcrumb
          pageTitle={t("navigation.super_app.topbar.more.menu.system_config.sub_menu.email_template")}
        />

        <EmailTemplateManagementComponent />
      </ProtectedRoute>
    </>
  );
};

export default EmailTemplateManagementPage;
