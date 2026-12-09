import type { Guide, Program } from "../../types";
import { ProgramIcon } from "../../components/ui/ProgramIcon";
import { ProgressBar } from "../../components/ui/ProgressBar";

interface ProgramCardProps {
  program: Program;
  guides: readonly Guide[];
  completedGuides: number;
}

/** Contenido de cada tarjeta del carrusel de programas (portada). */
export function ProgramCard({ program, guides, completedGuides }: ProgramCardProps) {
  const percent = (completedGuides / Math.max(guides.length, 1)) * 100;
  
  return (
    <div className="wbody">
      <div className="program-artwork">
        <ProgramIcon program={program} size={140} />
      </div>
      
      <h3>{program.name}</h3>
      <p>{program.description}</p>
      
      <div className="wl">
        {guides.slice(0, 2).map((guide) => (
          <span key={guide.id}>{guide.title}</span>
        ))}
      </div>
      
      <div className="program-progress">
        <span>{completedGuides} de {guides.length} guías completas</span>
        <ProgressBar value={percent} />
      </div>
      
      <em>{guides.length} guías · Ver programa</em>
    </div>
  );
}