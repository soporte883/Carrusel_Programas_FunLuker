import { useCallback, useState } from "react";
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
  const closeGuide = useCallback(() => setOpenIndex(null), []);
  const completed = guides.filter((guide) => isVideoCompleted(progress[guide.id])).length;
  const navigateTo = useCallback(
    (index: number) => {
      if (isGuideUnlocked(guides, index, progress, role)) setOpenIndex(index);
    },
    [guides, progress, role],
  );

  return (
    <div style={withCssVars({ "--c": program.color })}>
      <ProgramHeader program={program} onBack={onBack} />
      <p className="pgs">
        {completed} de {guides.length} guías completas en este programa
      </p>
      <ProgressBar value={(completed / Math.max(guides.length, 1)) * 100} label={`Avance de ${program.name}`} />

      <Carousel<Guide>
        label={`Guías de ${program.name}`}
        items={guides}
        getId={(guide) => guide.id}
        getLabel={(guide) => guide.title}
        onPick={navigateTo}
        emptyMessage="Aún no hay guías en este programa."
        renderCard={(guide, index) => (
          <GuideCard
            guide={guide}
            position={index + 1}
            total={guides.length}
            percent={Math.round(progress[guide.id]?.percent ?? 0)}
            completed={isVideoCompleted(progress[guide.id])}
            unlocked={isGuideUnlocked(guides, index, progress, role)}
          />
        )}
      />
      <p className="hint">Desliza las tarjetas tipo Reels o deja que avancen solas; toca una guía para abrirla.</p>

      {openIndex !== null && (
        <ModalOverlay onClose={closeGuide}>
          <GuideModal
            program={program}
            role={role}
            guides={guides}
            index={Math.min(openIndex, guides.length - 1)}
            progress={progress}
            onReport={onReport}
            onVerifyQuizEligibility={onVerifyQuizEligibility}
            onQuizCompleted={onQuizCompleted}
            onIndexChange={navigateTo}
            onClose={closeGuide}
          />
        </ModalOverlay>
      )}
    </div>
  );
}
