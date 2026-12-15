import { lazy, Suspense, type ReactNode } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth, RequireRole } from "@/components/layout/RouteGuards";
import { getHomeRouteForIdentity } from "@/components/layout/navigation";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";
import { useAuth } from "@/context/AuthContext";
import { useIdentity, errMsg } from "@/hooks/useIdentity";

const HomePage = lazy(() => import("@/features/public/pages/HomePage").then((m) => ({ default: m.HomePage })));
const RegisterPage = lazy(() =>
  import("@/features/public/pages/RegisterPage").then((m) => ({ default: m.RegisterPage }))
);
const PendingPage = lazy(() =>
  import("@/features/public/pages/PendingPage").then((m) => ({ default: m.PendingPage }))
);
const BlockedPage = lazy(() =>
  import("@/features/public/pages/BlockedPage").then((m) => ({ default: m.BlockedPage }))
);
const VerifyPage = lazy(() => import("@/features/public/pages/VerifyPage").then((m) => ({ default: m.VerifyPage })));
const CheckPage = lazy(() => import("@/features/public/pages/CheckPage").then((m) => ({ default: m.CheckPage })));
const NotFoundPage = lazy(() =>
  import("@/features/public/pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage }))
);

const AdminPage = lazy(() => import("@/features/admin/pages/AdminPage").then((m) => ({ default: m.AdminPage })));
const AdminUsersPage = lazy(() =>
  import("@/features/admin/pages/AdminUsersPage").then((m) => ({ default: m.AdminUsersPage }))
);
const AdminAccessPage = lazy(() =>
  import("@/features/admin/pages/AdminAccessPage").then((m) => ({ default: m.AdminAccessPage }))
);
const AdminAuditPage = lazy(() =>
  import("@/features/admin/pages/AdminAuditPage").then((m) => ({ default: m.AdminAuditPage }))
);
const AdminSecurityPage = lazy(() =>
  import("@/features/admin/pages/AdminSecurityPage").then((m) => ({ default: m.AdminSecurityPage }))
);
const AdminHealthPage = lazy(() =>
  import("@/features/admin/pages/AdminHealthPage").then((m) => ({ default: m.AdminHealthPage }))
);
const IssuerPage = lazy(() => import("@/features/issuer/pages/IssuerPage").then((m) => ({ default: m.IssuerPage })));
const IssuedRegistryPage = lazy(() =>
  import("@/features/issuer/pages/IssuedRegistryPage").then((m) => ({ default: m.IssuedRegistryPage }))
);
const VerifierPage = lazy(() =>
  import("@/features/verifier/pages/VerifierPage").then((m) => ({ default: m.VerifierPage }))
);
const VerifierHistoryPage = lazy(() =>
  import("@/features/verifier/pages/VerifierHistoryPage").then((m) => ({ default: m.VerifierHistoryPage }))
);

const DashboardPage = lazy(() =>
  import("@/features/user/pages/DashboardPage").then((m) => ({ default: m.DashboardPage }))
);
const CredentialsPage = lazy(() =>
  import("@/features/user/pages/CredentialsPage").then((m) => ({ default: m.CredentialsPage }))
);
const CredentialDetailPage = lazy(() =>
  import("@/features/user/pages/CredentialDetailPage").then((m) => ({ default: m.CredentialDetailPage }))
);
const AccessPage = lazy(() => import("@/features/user/pages/AccessPage").then((m) => ({ default: m.AccessPage })));
const ApprovalsPage = lazy(() =>
  import("@/features/user/pages/ApprovalsPage").then((m) => ({ default: m.ApprovalsPage }))
);
const ActivityPage = lazy(() =>
  import("@/features/user/pages/ActivityPage").then((m) => ({ default: m.ActivityPage }))
);
const ProfilePage = lazy(() =>
  import("@/features/user/pages/ProfilePage").then((m) => ({ default: m.ProfilePage }))
);

const ComponentGalleryPage = import.meta.env.DEV
  ? lazy(() => import("@/pages/ComponentGalleryPage").then((m) => ({ default: m.ComponentGalleryPage })))
  : null;

function PageFallback() {
  return (
    <div className="tc-page">
      <CardListSkeleton count={3} />
    </div>
  );
}

function Guarded({ children, label }: { children: ReactNode; label: string }) {
  return (
    <ErrorBoundary routeLabel={label}>
      <Suspense fallback={<PageFallback />}>{children}</Suspense>
    </ErrorBoundary>
  );
}

/** "/" sends each wallet to its assigned isolated workspace based on on-chain identity and role. */
function Landing() {
  const { isAuthenticated } = useAuth();
  const { data, isLoading, error, refetch } = useIdentity();

  if (!isAuthenticated) {
    return (
      <Suspense fallback={<PageFallback />}>
        <HomePage />
      </Suspense>
    );
  }
  if (isLoading) return <PageFallback />;
  if (error || !data) {
    return (
      <div className="tc-page">
        <ErrorState
          title="Couldn't read the blockchain"
          message={`${errMsg(error)} Is MetaMask on the Hardhat network?`}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return <Navigate to={getHomeRouteForIdentity(data.role, data.status)} replace />;
}

function App() {
  return (
    <AppShell>
      <Routes>
        <Route
          path="/"
          element={
            <Guarded label="Overview">
              <Landing />
            </Guarded>
          }
        />
        <Route
          path="/register"
          element={
            <Guarded label="Register">
              <RequireAuth>
                <RequireRole allowedStatuses={["None"]}>
                  <RegisterPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/pending"
          element={
            <Guarded label="Pending Status">
              <RequireAuth>
                <RequireRole allowedStatuses={["Pending", "None"]}>
                  <PendingPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/blocked"
          element={
            <Guarded label="Identity Status">
              <RequireAuth>
                <RequireRole allowedStatuses={["Suspended", "Revoked"]}>
                  <BlockedPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/admin"
          element={
            <Guarded label="Admin Console">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active", "None", "Pending"]} allowedRoles={["admin"]}>
                  <AdminPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/admin/users"
          element={
            <Guarded label="Users & Roles">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["admin"]}>
                  <AdminUsersPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/admin/access"
          element={
            <Guarded label="Access & Resources">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["admin"]}>
                  <AdminAccessPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/admin/audit"
          element={
            <Guarded label="Audit & Integrity">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["admin"]}>
                  <AdminAuditPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/admin/security"
          element={
            <Guarded label="Security & Policy">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["admin"]}>
                  <AdminSecurityPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/admin/health"
          element={
            <Guarded label="System Health">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["admin"]}>
                  <AdminHealthPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/issuer"
          element={
            <Guarded label="Issuer Studio">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["issuer"]}>
                  <IssuerPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/issuer/registry"
          element={
            <Guarded label="Issued Registry">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["issuer"]}>
                  <IssuedRegistryPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/verifier"
          element={
            <Guarded label="Verifier Desk">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["verifier"]}>
                  <VerifierPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/verifier/history"
          element={
            <Guarded label="Verification History">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["verifier"]}>
                  <VerifierHistoryPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/dashboard"
          element={
            <Guarded label="Dashboard">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["user"]}>
                  <DashboardPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/credentials"
          element={
            <Guarded label="Credentials">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["user"]}>
                  <CredentialsPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/credentials/:id"
          element={
            <Guarded label="Credential Detail">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["user"]}>
                  <CredentialDetailPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/access"
          element={
            <Guarded label="Resource Access">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["user"]}>
                  <AccessPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/approvals"
          element={
            <Guarded label="Designated Approvals">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["user"]}>
                  <ApprovalsPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/activity"
          element={
            <Guarded label="My Activity">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["user"]}>
                  <ActivityPage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/profile"
          element={
            <Guarded label="Profile & Security">
              <RequireAuth>
                <RequireRole allowedStatuses={["Active"]} allowedRoles={["user"]}>
                  <ProfilePage />
                </RequireRole>
              </RequireAuth>
            </Guarded>
          }
        />
        <Route
          path="/verify/:token"
          element={
            <Guarded label="Verification">
              <VerifyPage />
            </Guarded>
          }
        />
        <Route
          path="/check"
          element={
            <Guarded label="Document Integrity Checker">
              <CheckPage />
            </Guarded>
          }
        />
        {ComponentGalleryPage && (
          <Route
            path="/dev/components"
            element={
              <Guarded label="Component Gallery">
                <ComponentGalleryPage />
              </Guarded>
            }
          />
        )}
        <Route
          path="*"
          element={
            <Guarded label="Not Found">
              <NotFoundPage />
            </Guarded>
          }
        />
      </Routes>
    </AppShell>
  );
}

export default App;
