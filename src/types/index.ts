import type { UserRole } from "../modules/auth/authTypes";

/** Iconos vectoriales disponibles para los programas que no tienen imagen propia. */
export type ProgramIconKey = "sispar" | "alen" | "mesa" | "almera" | "book" | "calculator";

export type Theme = "dark" | "light";

/** Un programa (herramienta) que agrupa varias guías en video. */
export interface Program {
  id: string;
  name: string;
  /** Color de acento en formato hexadecimal. */
  color: string;
  description: string;
  icon: ProgramIconKey;
  /** Imagen opcional; si no existe se usa el icono vectorial. */
  imageUrl?: string;
}

export interface GuideQuizQuestion {
  prompt: string;
  options: string[];
}

/** Una guía en video dentro de un programa (un elemento del carrusel de videos). */
export interface Guide {
  id: string;
  programId: string;
  title: string;
  description: string;
  order: number;
  steps: string[];
  /** Video propio (MP4/WebM), por ejemplo subido a Supabase Storage o una URL externa. */
  videoUrl?: string;
  /** Ruta de un video privado en Storage; se firma únicamente al abrir la guía. */
  videoStoragePath?: string;
  /** URL de incrustación de YouTube o Vimeo. */
  embedUrl?: string;
  /** Enlace original pegado por el administrador (YouTube o Vimeo). */
  sourceLink?: string;
  /** Imagen de portada opcional. */
  coverUrl?: string;
  /** Roles que pueden ver esta ruta de capacitación. Administrador puede verlas todas. */
  allowedRoles: UserRole[];
  /** Equipos autorizados; lista vacía significa que todos los equipos pueden verla. */
  visibleToTeams: string[];
  /** Preguntas de comprensión públicas; las respuestas correctas nunca se incluyen en el catálogo. */
  quizQuestions: GuideQuizQuestion[];
}

/** Avance de visualización de un video para la persona actual. */
export interface VideoProgress {
  seconds: number;
  duration: number;
  percent: number;
  completed: boolean;
}

/** Avance indexado por id de guía. */
export type ProgressMap = Record<string, VideoProgress>;

/** Callback que el reproductor usa para informar el avance. */
export type ProgressReporter = (guide: Guide, seconds: number, duration: number) => void;
