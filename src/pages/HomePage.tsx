import type { Catalog } from "../hooks/useCatalog";
import type { ProgressMap, Program } from "../types";
import { Carousel } from "../components/common/Carousel";
import { ProgramCard } from "../modules/programs/ProgramCard";
import { isVideoCompleted } from "../modules/progress/constants";
import { ProgressBar } from "../components/ui/ProgressBar";

interface HomePageProps {
  catalog: Catalog;
  progress: ProgressMap;
  onOpenProgram: (programId: string) => void;
}

export function HomePage({ catalog, progress, onOpenProgram }: HomePageProps) {
  const { programs, guidesByProgram, totalGuides, publishedVideos } = catalog;
  const completedGuides = Object.values(guidesByProgram).flat().filter((guide) => isVideoCompleted(progress[guide.id])).length;
  const globalPercent = totalGuides ? (completedGuides / totalGuides) * 100 : 0;

  return (
    <>
      <section className="hero">
        <h1>Aprende a usar nuestros programas</h1>
        <p>Elige un programa para ver las guías en video y conocer el proceso de cada herramienta.</p>
        <div className="stats">
          <div className="stat">
            <b>{programs.length}</b>
            <span>Programas</span>
          </div>
          <div className="stat">
            <b>{totalGuides}</b>
            <span>Guías</span>
          </div>
          <div className="stat">
            <b>{publishedVideos}</b>
            <span>Videos publicados</span>
          </div>
        </div>
        <div className="global-progress">
          <div>
            <span>Avance global</span>
            <b>{completedGuides} de {totalGuides} guías · {Math.round(globalPercent)}%</b>
          </div>
          <ProgressBar value={globalPercent} label="Avance global de capacitación" />
        </div>
      </section>

      <Carousel<Program>
        home
        label="Programas"
        items={programs}
        getId={(program) => program.id}
        getLabel={(program) => program.name}
        getColor={(program) => program.color}
        onPick={(index) => {
          const program = programs[index];
          if (program) onOpenProgram(program.id);
        }}
        renderCard={(program) => {
          const guides = guidesByProgram[program.id] ?? [];
          const completed = guides.filter((guide) => isVideoCompleted(progress[guide.id])).length;
          return <ProgramCard program={program} guides={guides} completedGuides={completed} />;
        }}
      />
      <p className="hint">Explora las tarjetas tipo Reels: el carrusel avanza solo, también puedes deslizar o usar las flechas.</p>

      <details className="how">
        <summary>¿Primera vez? Aprende cómo usar este carrusel</summary>
        <div className="how-grid">
          <article>
            <span>01</span>
            <h3>Elige un programa</h3>
            <p>Lee la descripción de SISPAR, ALMERA o Mesa de Servicio y abre la ruta que necesitas.</p>
          </article>
          <article>
            <span>02</span>
            <h3>Reproduce el video</h3>
            <p>El avance se guarda automáticamente y puedes continuar desde donde quedaste.</p>
          </article>
          <article>
            <span>03</span>
            <h3>Completa el programa</h3>
            <p>
              Una guía se completa al ver al menos el 90 % de su video. Completa todas las guías para finalizar el
              programa.
            </p>
          </article>
        </div>
      </details>
    </>
  );
}
