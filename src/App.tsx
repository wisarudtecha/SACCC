// src/App.tsx
import { Navigate, Routes, Route } from "react-router-dom";
import AiApp from "@/ai/App";
import CcApp from "@/cc/App";
import CmsApp from "@/cms/App";
import KmsApp from "@/kms/App";
// import Dashboard from "@/core/components/dashboard/Dashboard";
import SuperLayout from "@/core/layout/SuperLayout";
import CustomDashboard from "@/core/pages/Dashboard/CustomDashboard";
import { EntitlementGate } from "@/core/components/entitlements/EntitlementGate";
import { ProtectedRoute } from "@/core/components/auth/ProtectedRoute";
import AuditLog from "@/core/pages/Admin/AuditLog";
import MessageTemplateManagementPage from "@/core/pages/Admin/MessageTemplateManagement";
import EmailEscalationManagementPage from "@/core/pages/Admin/EmailEscalationManagement";
import OrganizationManagementPage from "@/core/pages/Admin/OrganizationManagement";
import RolePrivilegeManagementPage from "@/core/pages/Admin/RolePrivilegeManagement";
import UserForm from "@/core/pages/Admin/UserForm";
import UserGroupManagementPage from "@/core/pages/Admin/UserGroupManagement";
import UserManagementPage from "@/core/pages/Admin/UserManagement";
import BarChart from "@/core/pages/Charts/BarChart";
import LineChart from "@/core/pages/Charts/LineChart";
import NotFound from "@/core/pages/OtherPage/NotFound";
import BasicTables from "@/core/pages/Tables/BasicTables";
import Alerts from "@/core/pages/UiElements/Alerts";
import Avatars from "@/core/pages/UiElements/Avatars";
import Badges from "@/core/pages/UiElements/Badges";
import Buttons from "@/core/pages/UiElements/Buttons";
import ButtonsCustomize from "@/core/pages/UiElements/ButtonsCustomize";
import Images from "@/core/pages/UiElements/Images";
import Tabs from "@/core/pages/UiElements/Tabs";
import Videos from "@/core/pages/UiElements/Videos";
import UserProfiles from "@/core/pages/UserProfiles";

import ErrorBoundary from "@/core/components/security/ErrorBoundary";
import LoadingSystem from "@/core/components/ui/loading/LoadingSystem";
import SecurityAlerts from "@/core/components/security/SecurityAlerts";
// Global incoming-call screen pop (3CX CALL_INCOMING events) — a Routes
// sibling so it overlays every module while living inside the
// WebSocketProvider/router/auth providers mounted in main.tsx.
import IncomingCallScreenPop from "@/cc/components/incomingCall/IncomingCallScreenPop";
// Global active-call indicator bar — visible on any page when a call is answered.
import ActiveCallBar from "@/cc/components/activeCall/ActiveCallBar";

export default function App() {
  return (
    <>
      <IncomingCallScreenPop />
      <ActiveCallBar />
      <Routes>
      <Route element={<SuperLayout />}>
        <Route path="/" element={<Navigate to="/cms" />} />
        <Route path="/ai/*" element={<AiApp />} />
        <Route path="/cc/*" element={<CcApp />} />
        <Route path="/cms/*" element={<CmsApp />} />
        <Route
          path="/kms/*"
          element={
            // Tenant-level KB entitlement gate — renders the lock page
            // instead of KmsApp when the tenant has not purchased CC-KB.
            <EntitlementGate feature="entitlement.kb" fullPage>
              <KmsApp />
            </EntitlementGate>
          }
        />
        <Route path="/alerts" element={<Alerts />} />
        <Route
          path="/auditlog"
          element={
            <ProtectedRoute requiredFeature="entitlement.audit">
              <AuditLog />
            </ProtectedRoute>
          }
        />
        {/* Reusable HTML email bodies (Phase 0 CRUD). Core-level because it is
            reached from the SuperTopbar's System Configuration menu, not the
            CMS sidebar; escalation-level selection and subjects belong to Email
            Escalation Management and are not wired here. */}
        <Route path="/message-template" element={<MessageTemplateManagementPage />} />
        {/* Three-level email escalation (preliminary). Core-level for the same
            reason as /message-template: it is reached from the SuperTopbar's
            System Configuration menu. Only the level subjects are implemented —
            the Escalation API (recipients, timing, save) does not exist yet. */}
        <Route path="/email-escalation" element={<EmailEscalationManagementPage />} />
        <Route path="/avatars" element={<Avatars />} />
        <Route path="/badge" element={<Badges />} />
        <Route path="/bar-chart" element={<BarChart />} />
        <Route path="/basic-tables" element={<BasicTables />} />
        <Route path="/buttons" element={<Buttons />} />
        <Route path="/buttons-customize" element={<ButtonsCustomize />} />
        {/* <Route path="/dashboard" element={<Dashboard />} /> */}
        {/* Cross-module customizable dashboard (case + product widgets, extensible). */}
        <Route
          path="/dashboard/custom"
          element={
            <ProtectedRoute requiredPermissions={["dashboard.view"]}>
              <CustomDashboard />
            </ProtectedRoute>
          }
        />
        <Route path="/images" element={<Images />} />
        <Route path="/line-chart" element={<LineChart />} />
        <Route path="/organization" element={<OrganizationManagementPage />} />
        <Route path="/profile" element={<UserProfiles />} />
        <Route path="/role-privilege" element={<RolePrivilegeManagementPage />} />
        <Route path="/tabs" element={<Tabs />} />
        <Route path="/user" element={<UserManagementPage />} />
        <Route path="/user-group" element={<UserGroupManagementPage />} />
        <Route path="/user/:id/edit" element={<UserForm />} />
        <Route path="/user/create" element={<UserForm />} />
        <Route path="/videos" element={<Videos />} />

        <Route path="/security/error-boundaries" element={<ErrorBoundary />} />
        <Route path="/security/loading-system" element={<LoadingSystem />} />
        <Route path="/security/security-alerts" element={<SecurityAlerts />} />

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    </>
  );
}
