import { useCallback, useMemo, useState } from "react";
import type { Guide, ProgressMap, ProgressReporter, Program } from "../types";
import type { UserRole } from "../modules/auth/authTypes";
import { Carousel } from "../components/common/Carousel";
import { ModalOverlay } from "../components/ui/Modal";
import { ProgressBar } from "../components/ui/ProgressBar";
import { GuideCard } from "../modules/guides/GuideCard";
import { GuideModal } from "../modules/guides/GuideModal";
import { ProgramHeader } from "../modules/programs/ProgramHeader";
import { isGuideUnlocked, isVideoCompleted } from "../modules/progress/constants";
import { withCssVars } from "../utils/cssVars";

interface ProgramPageProps {
  program: Program;
  role: UserRole;
  guides: readonly Guide[];
  progress: ProgressMap;
  onReport: ProgressReporter;
  onVerifyQuizEligibility: (guideId: string) => Promise<void>;
  onQuizCompleted: (guideId: string) => void;
  onBack: () => void;
}

export function ProgramPage({
  program,
  role,
  guides,
  progress,
  onReport,
  onVerifyQuizEligibility,
  onQuizCompleted,
  onBack,
}: ProgramPageProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [verRutaCompleta, setVerRutaCompleta] = useState(false);

  // Los aplicadores siempre ven solo su ruta; coordinadores/admin pueden ver todo
  const puedeVerTodo = role !== "aplicador";
  const mostrandoRutaCompleta = puedeVerTodo && verRutaCompleta;

  const guidesVisibles = useMemo(() => {
    if (mostrandoRutaCompleta) return guides;
    return guides.filter((guide) => guide.allowedRoles.includes(role));
  }, [guides, role, mostrandoRutaCompleta]);

  const closeGuide = useCallback(() => setOpenIndex(null), []);

  const completed = guidesVisibles.filter((guide) => isVideoCompleted(progress[guide.id])).length;

  const navigateTo = useCallback(
    (index: number) => {
      const guide = guidesVisibles[index];
      if (!guide) return;
      // Si está en ruta completa, se permite abrir sin candado
      if (mostrandoRutaCompleta || isGuideUnlocked(guidesVisibles, index, progress, role)) {
        setOpenIndex(index);
      }
    },
    [guidesVisibles, progress, role, mostrandoRutaCompleta],
  );

  return (
    <div style={withCssVars({ "--c": program.color })}>
      <ProgramHeader program={program} onBack={onBack} />

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
        <p className="pgs" style={{ margin: 0 }}>
          {completed} de {guidesVisibles.length} guías completas en este programa
        </p>
        {puedeVerTodo && (
          <button
            type="button"
            className="btn"
            onClick={() => setVerRutaCompleta((v) => !v)}
          >
            {mostrandoRutaCompleta ? "Ver solo mi ruta" : "Ver ruta completa"}
          </button>
        )}
      </div>

      <ProgressBar
        value={(completed / Math.max(guidesVisibles.length, 1)) * 100}
        label={`Avance de ${program.name}`}
      />

      <Carousel<Guide>
        label={`Guías de ${program.name}`}
        items={guidesVisibles}
        getId={(guide) => guide.id}
        getLabel={(guide) => guide.title}
        onPick={navigateTo}
        emptyMessage="Aún no hay guías disponibles para tu rol en este programa."
        renderCard={(guide, index) => (
          <GuideCard
            guide={guide}
            position={index + 1}
            total={guidesVisibles.length}
            percent={Math.round(progress[guide.id]?.percent ?? 0)}
            completed={isVideoCompleted(progress[guide.id])}
            unlocked={mostrandoRutaCompleta || isGuideUnlocked(guidesVisibles, index, progress, role)}
          />
        )}
      />
      <p className="hint">
        Desliza las tarjetas tipo Reels o deja que avancen solas; toca una guía para abrirla.
      </p>

      {openIndex !== null && guidesVisibles[openIndex] && (
        <ModalOverlay onClose={closeGuide}>
          <GuideModal
            program={program}
            role={role}
            guides={guidesVisibles}
            index={openIndex}
            progress={progress}
            onReport={onReport}
            onVerifyQuizEligibility={onVerifyQuizEligibility}
            onQuizCompleted={onQuizCompleted}
            onIndexChange={setOpenIndex}
            onClose={closeGuide}
          />
        </ModalOverlay>
      )}
    </div>
  );
}