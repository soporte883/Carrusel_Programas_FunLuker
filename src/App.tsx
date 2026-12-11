import { lazy, Suspense, useCallback, useState } from "react";
import { Floaters } from "./components/common/Floaters";
import { Footer } from "./components/layout/Footer";
import { Header } from "./components/layout/Header";
import { useTheme } from "./hooks/useTheme";
import { LoginPage, PasswordRecoveryPage } from "./modules/auth/LoginPage";
import { useAuth } from "./modules/auth/AuthContext";
import { TrainingPage } from "./pages/TrainingPage";

type AppSection = "training" | "admin" | "tracking" | "team-assignments";

const AdminPage = lazy(() => import("./modules/administration/AdminPage").then(({ AdminPage: page }) => ({ default: page })));
const ProgressReport = lazy(() => import("./modules/administration/ProgressReport").then(({ ProgressReport: page }) => ({ default: page })));
const TeamAssignments = lazy(() => import("./modules/administration/TeamAssignments").then(({ TeamAssignments: page }) => ({ default: page })));

export default function App() {
  const { user, loading, passwordRecovery, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [programId, setProgramId] = useState<string | null>(null);
  const [section, setSection] = useState<AppSection>("training");
  const [signOutError, setSignOutError] = useState("");

  const openProgram = useCallback((id: string) => {
    setSection("training");
    setProgramId(id);
    window.scrollTo(0, 0);
  }, []);

  const goHome = useCallback(() => {
    setSection("training");
    setProgramId(null);
    window.scrollTo(0, 0);
  }, []);

  const handleSignOut = useCallback(async () => {
    setSignOutError("");
    try {
      await signOut();
      setSection("training");
      setProgramId(null);
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : "No se pudo cerrar la sesión.");
    }
  }, [signOut]);

  return (
    <>
      <Floaters />
      <Header
        theme={theme}
        user={user}
        adminOpen={section === "admin"}
        onToggleTheme={toggleTheme}
        onHome={goHome}
        onSignOut={handleSignOut}
        onAdmin={() => {
          if (user?.role === "admin") {
            if (section === "admin") goHome();
            else setSection("admin");
          }
        }}
        onTeams={() => {
          if (user?.role === "coordinador") setSection("team-assignments");
        }}
        onTracking={() => {
          if (user?.role === "admin" || user?.role === "coordinador") setSection("tracking");
        }}
        currentSection={section}
      />
      <main className="wrap">
        {signOutError && <p className="msg err" role="alert">{signOutError}</p>}
        <Suspense fallback={<p className="hint" role="status">Cargando sección…</p>}>
          {loading ? (
            <p className="hint" role="status">Cargando…</p>
          ) : passwordRecovery || window.location.pathname === "/update-password" ? (
            <PasswordRecoveryPage />
          ) : user ? (
            section === "admin" && user.role === "admin" ? (
              <AdminPage onPreview={goHome} />
            ) : section === "team-assignments" && user.role === "coordinador" ? (
              <TeamAssignments userId={user.id} />
            ) : section === "tracking" && (user.role === "admin" || user.role === "coordinador") ? (
              <ProgressReport role={user.role} />
            ) : (
              <TrainingPage
                key={user.id}
                userId={user.id}
                email={user.email}
                role={user.role}
                teamIds={user.teamIds}
                programId={programId}
                onOpenProgram={openProgram}
                onBack={goHome}
              />
            )
          ) : (
            <LoginPage />
          )}
        </Suspense>
        <Footer />
      </main>
    </>
  );
}