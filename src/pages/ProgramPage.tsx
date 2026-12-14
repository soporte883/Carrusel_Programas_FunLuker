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
import { normalizeSearchText } from "../utils/text";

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
  const [searchText, setSearchText] = useState("");

  // Los aplicadores siempre ven solo su ruta; coordinadores/admin pueden ver todo
  const puedeVerTodo = role === "coordinador";
  const mostrandoRutaCompleta = role === "admin" || (puedeVerTodo && verRutaCompleta);

  const guidesVisibles = useMemo(() => {
    if (mostrandoRutaCompleta) return guides;
    return guides.filter((guide) => guide.allowedRoles.includes(role));
  }, [guides, role, mostrandoRutaCompleta]);

  const searchTerm = normalizeSearchText(searchText);
  const filteredGuides = useMemo(() => {
    if (!searchTerm) return guidesVisibles;
    return guidesVisibles.filter((guide) =>
      normalizeSearchText(`${guide.title} ${guide.description}`).includes(searchTerm),
    );
  }, [guidesVisibles, searchTerm]);

  const closeGuide = useCallback(() => setOpenIndex(null), []);

  const completed = guidesVisibles.filter((guide) => isVideoCompleted(progress[guide.id])).length;
  const nextGuideIndex = guidesVisibles.findIndex(
    (guide, index) => !isVideoCompleted(progress[guide.id]) &&
      (mostrandoRutaCompleta || isGuideUnlocked(guidesVisibles, index, progress, role)),
  );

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

      <div className="program-tools">
        <div className="program-progress-summary">
          <p className="pgs" style={{ margin: 0 }}>
            {completed} de {guidesVisibles.length} guías completas en este programa
          </p>
          {nextGuideIndex >= 0 && (
            <button type="button" className="btn pri continue-guide" onClick={() => setOpenIndex(nextGuideIndex)}>
              Continuar con: {guidesVisibles[nextGuideIndex]?.title}
            </button>
          )}
          {guidesVisibles.length > 0 && completed === guidesVisibles.length && (
            <p className="route-complete" role="status">¡Felicitaciones! Completaste todas las guías de este programa.</p>
          )}
        </div>
        <div className="program-actions">
          <label className="guide-search">
            Buscar guía
            <input
              type="search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Escribe un título o tema"
              aria-label="Buscar guías por título o descripción"
            />
          </label>
          {puedeVerTodo && (
            <button type="button" className="btn" onClick={() => setVerRutaCompleta((value) => !value)}>
              {mostrandoRutaCompleta ? "Ver solo mi ruta" : "Ver ruta completa"}
            </button>
          )}
        </div>
      </div>

      <ProgressBar
        value={(completed / Math.max(guidesVisibles.length, 1)) * 100}
        label={`Avance de ${program.name}`}
      />

      <Carousel<Guide>
        key={searchTerm}
        label={`Guías de ${program.name}`}
        items={filteredGuides}
        getId={(guide) => guide.id}
        getLabel={(guide) => guide.title}
        onPick={(index) => {
          const guide = filteredGuides[index];
          if (guide) navigateTo(guidesVisibles.findIndex((item) => item.id === guide.id));
        }}
        emptyMessage={searchTerm
          ? "No encontramos guías con ese texto. Prueba otra búsqueda o borra el filtro."
          : guidesVisibles.length > 0
            ? "No hay guías para mostrar."
            : role === "aplicador"
              ? "Aún no hay guías disponibles para tu rol. Contacta a tu coordinador."
              : role === "coordinador"
                ? "Aún no hay guías disponibles en esta aplicación. Contacta al administrador."
                : "Esta aplicación no tiene guías publicadas. Agrégalas o publícalas desde Administración."}
        renderCard={(guide, index) => (
          <GuideCard
            guide={guide}
            position={index + 1}
            total={filteredGuides.length}
            percent={Math.round(progress[guide.id]?.percent ?? 0)}
            completed={isVideoCompleted(progress[guide.id])}
            unlocked={mostrandoRutaCompleta || isGuideUnlocked(guidesVisibles, guidesVisibles.indexOf(guide), progress, role)}
          />
        )}
      />
      <p className="hint" role="status">
        {searchTerm
          ? `${filteredGuides.length} ${filteredGuides.length === 1 ? "guía encontrada" : "guías encontradas"}.`
          : "Toca una guía disponible para abrirla. Las guías se desbloquean en orden al completar la anterior."}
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