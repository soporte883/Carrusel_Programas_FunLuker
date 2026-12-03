import { useCatalog } from "../hooks/useCatalog";
import type { UserRole } from "../modules/auth/authTypes";
import { useProgress } from "../modules/progress/useProgress";
import { HomePage } from "./HomePage";
import { ProgramPage } from "./ProgramPage";

interface TrainingPageProps {
  userId: string;
  email: string;
  role: UserRole;
  teamIds: string[];
  programId: string | null;
  onOpenProgram: (programId: string) => void;
  onBack: () => void;
}

/** Zona autenticada: programas, guías y avance de la persona. Se monta con `key={userId}`. */
export function TrainingPage({ userId, email, role, teamIds, programId, onOpenProgram, onBack }: TrainingPageProps) {
  const catalog = useCatalog(userId, role, teamIds);
  const {
    progress,
    report,
    verifyQuizEligibility,
    markQuizCompleted,
    loading: progressLoading,
    error: progressError,
  } = useProgress(userId, email);
  const program = catalog.programs.find((item) => item.id === programId);

  if (catalog.loading || progressLoading) return <p className="hint" role="status">Cargando tus rutas de capacitación…</p>;
  if (catalog.error) return <p className="msg err" role="alert">{catalog.error}</p>;

  const content = program ? (
      <ProgramPage
        key={program.id}
        program={program}
        role={role}
        guides={catalog.guidesByProgram[program.id] ?? []}
        progress={progress}
        onReport={report}
        onVerifyQuizEligibility={verifyQuizEligibility}
        onQuizCompleted={markQuizCompleted}
        onBack={onBack}
      />
    ) : catalog.programs.length === 0 ? (
      <p className="hint">No tienes aplicaciones asignadas. Contacta al administrador para que configure tus accesos.</p>
    ) : (
      <HomePage catalog={catalog} progress={progress} onOpenProgram={onOpenProgram} />
    );

  return (
    <>
      {progressError && <p className="msg err" role="alert">{progressError}</p>}
      {content}
    </>
  );
}
