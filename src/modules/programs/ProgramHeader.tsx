import type { Program } from "../../types";
import { ProgramIcon } from "../../components/ui/ProgramIcon";

interface ProgramHeaderProps {
  program: Program;
  onBack: () => void;
}

/** Migas de pan y cabecera con el nombre y la descripción del programa. */
export function ProgramHeader({ program, onBack }: ProgramHeaderProps) {
  return (
    <>
      <nav className="bc" aria-label="Ruta de navegación">
        <button type="button" onClick={onBack}>
          Inicio
        </button>
        <span>/</span>
        <span>{program.name}</span>
      </nav>
      <div className="ph">
        <div className="ic">
          <ProgramIcon program={program} size={34} />
        </div>
        <div>
          <h1>{program.name}</h1>
          <p>{program.description}</p>
        </div>
      </div>
    </>
  );
}
