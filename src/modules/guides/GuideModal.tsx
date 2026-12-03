import { useEffect } from "react";
import { CaretLeft as CaretLeftIcon } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRight as CaretRightIcon } from "@phosphor-icons/react/dist/csr/CaretRight";
import { X as XIcon } from "@phosphor-icons/react/dist/csr/X";
import type { Guide, ProgressMap, ProgressReporter, Program } from "../../types";
import type { UserRole } from "../auth/authTypes";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { withCssVars } from "../../utils/cssVars";
import { COMPLETION_THRESHOLD, isGuideUnlocked, isVideoCompleted } from "../progress/constants";
import { GuideQuiz } from "./GuideQuiz";
import { VideoPlayer } from "./VideoPlayer";

interface GuideModalProps {
  program: Program;
  role: UserRole;
  guides: readonly Guide[];
  index: number;
  progress: ProgressMap;
  onReport: ProgressReporter;
  onVerifyQuizEligibility: (guideId: string) => Promise<void>;
  onQuizCompleted: (guideId: string) => void;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

/** Ventana con el video de la guía, su avance y la lista de guías del programa. */
export function GuideModal({
  program,
  role,
  guides,
  index,
  progress,
  onReport,
  onVerifyQuizEligibility,
  onQuizCompleted,
  onIndexChange,
  onClose,
}: GuideModalProps) {
  const guide = guides[index];

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") onIndexChange(Math.max(0, index - 1));
      if (event.key === "ArrowRight") onIndexChange(Math.min(guides.length - 1, index + 1));
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [index, guides.length, onClose, onIndexChange]);

  if (!guide) return null;

  const mine = progress[guide.id];
  const percent = Math.round(mine?.percent ?? 0);
  const completedCount = guides.filter((g) => isVideoCompleted(progress[g.id])).length;
  const startAt = isVideoCompleted(mine) ? 0 : (mine?.seconds ?? 0);

  return (
    <div
      className="md guide"
      style={withCssVars({ "--c": program.color })}
      role="dialog"
      aria-modal="true"
      aria-label={guide.title}
      onClick={(event) => event.stopPropagation()}
    >
      <button type="button" className="xs" onClick={onClose} aria-label="Cerrar">
        <XIcon size={20} aria-hidden="true" />
      </button>
      <div className="gv">
        <div className="gm">
          <div className="vid">
            <VideoPlayer
              key={guide.id}
              guide={guide}
              startAt={startAt}
              onTick={(seconds, duration) => onReport(guide, seconds, duration)}
            />
          </div>
          <div className="gt">
            <span className="chip">{program.name}</span>
            <h2>{guide.title}</h2>
            <p>{guide.description}</p>
            <section className="guide-steps" aria-label="Lo que vas a ver">
              <h3>Lo que vas a ver</h3>
              <ol>
                {guide.steps.map((step, stepIndex) => <li key={`${guide.id}-step-${stepIndex}`}>{step}</li>)}
              </ol>
            </section>
            <div className="video-progress">
              <div className="video-progress-head">
                <span>Progreso del video</span>
                <b>{percent} %</b>
              </div>
              <ProgressBar value={percent} label="Progreso del video" />
              <small className={isVideoCompleted(mine) ? "complete" : ""}>
                {isVideoCompleted(mine)
                  ? "Guía completada"
                  : guide.quizQuestions.length > 0 && percent >= COMPLETION_THRESHOLD
                    ? "Video visto. Responde la comprobación para completar la guía."
                    : `Se completa al ver el ${COMPLETION_THRESHOLD} % del video${guide.quizQuestions.length ? " y aprobar la comprobación" : ""}.`}
              </small>
            </div>
            <GuideQuiz
              key={guide.id}
              guideId={guide.id}
              questions={guide.quizQuestions}
              percent={percent}
              completed={isVideoCompleted(mine)}
              beforeSubmit={() => onVerifyQuizEligibility(guide.id)}
              onPassed={() => onQuizCompleted(guide.id)}
            />
            <div className="gnav">
              <button type="button" className="btn" disabled={index === 0} onClick={() => onIndexChange(index - 1)}>
                <CaretLeftIcon size={18} aria-hidden="true" /> Anterior
              </button>
              <button
                type="button"
                className="btn pri"
                disabled={!isGuideUnlocked(guides, index + 1, progress, role)}
                onClick={() => onIndexChange(index + 1)}
              >
                Siguiente <CaretRightIcon size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
        <aside className="gs">
          <div>
            <b>
              {completedCount} de {guides.length} guías completas
            </b>
            <ProgressBar value={(completedCount / guides.length) * 100} />
          </div>
          <h4>Avance por guía</h4>
          <ol className="guide-list">
            {guides.map((item, i) => {
              const itemProgress = progress[item.id];
              const itemPercent = Math.round(itemProgress?.percent ?? 0);
              const unlocked = isGuideUnlocked(guides, i, progress, role);
              const status = !unlocked
                ? "Bloqueada"
                : isVideoCompleted(itemProgress)
                ? "Completada"
                : item.quizQuestions.length > 0 && itemPercent >= COMPLETION_THRESHOLD
                  ? "Comprobación pendiente"
                : itemPercent
                  ? `En progreso · ${itemPercent} %`
                  : item.videoUrl || item.embedUrl
                    ? "Sin iniciar"
                    : "Video pendiente";
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={"stp" + (isVideoCompleted(itemProgress) ? " ok" : "") + (i === index ? " cur" : "")}
                    disabled={!unlocked}
                    onClick={() => onIndexChange(i)}
                    aria-current={i === index ? "step" : undefined}
                  >
                    <span className="stt">
                      {i + 1}. {item.title}
                      <small>{status}</small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>
    </div>
  );
}
