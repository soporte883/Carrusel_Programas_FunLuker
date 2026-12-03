import { useEffect, useMemo, useState } from "react";
import type { Guide, Program } from "../types";
import type { GuideQuizQuestion } from "../types";
import type { UserRole } from "../modules/auth/authTypes";
import { MOCK_PROGRAMS } from "../modules/programs/mockPrograms";
import { MOCK_GUIDES } from "../modules/guides/mockGuides";
import { isSupabaseConfigured, requireSupabase } from "../services/supabase";

export interface Catalog {
  programs: readonly Program[];
  /** Guías de cada programa, ordenadas, indexadas por id de programa. */
  guidesByProgram: Record<string, Guide[]>;
  totalGuides: number;
  publishedVideos: number;
}

export interface CatalogState extends Catalog {
  loading: boolean;
  error: string | null;
}

const EMPTY_CATALOG: Catalog = {
  programs: [],
  guidesByProgram: {},
  totalGuides: 0,
  publishedVideos: 0,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (typeof value !== "string" || !value.trim()) throw new Error(`El catálogo contiene un campo ${key} inválido.`);
  return value;
}

function optionalText(row: Record<string, unknown>, key: string): string | undefined {
  const value = row[key];
  if (value === null || value === undefined || value === "") return undefined;
  if (typeof value !== "string") throw new Error(`El catálogo contiene un campo ${key} inválido.`);
  return value;
}

function parseProgram(value: unknown): Program {
  if (!isRecord(value)) throw new Error("Supabase devolvió un programa con formato inválido.");
  const icon = value.icon;
  if (
    icon !== "sispar" && icon !== "alen" && icon !== "mesa" && icon !== "almera" &&
    icon !== "book" && icon !== "calculator"
  ) {
    throw new Error("Supabase devolvió un programa con un icono desconocido.");
  }
  const color = requiredText(value, "color");
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error("Supabase devolvió un color de programa inválido.");
  if (typeof value.description !== "string") throw new Error("Supabase devolvió una descripción de programa inválida.");

  return {
    id: requiredText(value, "id"),
    name: requiredText(value, "name"),
    description: value.description,
    color,
    icon,
  };
}

function parseRoles(value: unknown): UserRole[] {
  if (!Array.isArray(value) || value.some((role) => role !== "admin" && role !== "aplicador" && role !== "coordinador")) {
    throw new Error("Una guía del catálogo tiene roles permitidos inválidos.");
  }
  return value;
}

function parseQuizQuestions(value: unknown): GuideQuizQuestion[] {
  if (!Array.isArray(value) || value.length > 2) {
    throw new Error("Una guía contiene una cantidad inválida de preguntas de comprensión.");
  }
  return value.map((question) => {
    if (!isRecord(question) || typeof question.prompt !== "string" || !question.prompt.trim() || !Array.isArray(question.options)) {
      throw new Error("Una pregunta de comprensión tiene un formato inválido.");
    }
    const options: string[] = [];
    for (const option of question.options) {
      if (typeof option !== "string" || !option.trim()) {
        throw new Error("Una pregunta de comprensión tiene una opción inválida.");
      }
      options.push(option);
    }
    if (options.length < 2 || options.length > 4) {
      throw new Error("Cada pregunta de comprensión debe tener entre 2 y 4 opciones.");
    }
    return { prompt: question.prompt, options };
  });
}

async function parseGuide(value: unknown): Promise<Guide> {
  if (!isRecord(value)) throw new Error("Supabase devolvió una guía con formato inválido.");
  const rawSteps = value.steps;
  if (!Array.isArray(rawSteps) || rawSteps.some((step) => typeof step !== "string")) {
    throw new Error("Una guía del catálogo tiene una lista de pasos inválida.");
  }
  const visibleToTeams = value.visible_to_teams;
  if (!Array.isArray(visibleToTeams) || visibleToTeams.some((teamId) => typeof teamId !== "string")) {
    throw new Error("Una guía del catálogo tiene equipos permitidos inválidos.");
  }
  if (typeof value.description !== "string") throw new Error("Una guía tiene una descripción inválida.");
  const quizQuestions = parseQuizQuestions(value.quiz_questions);

  let videoUrl = optionalText(value, "video_external_url");
  const storagePath = optionalText(value, "video_storage_path");
  if (storagePath) {
    const { data, error } = await requireSupabase().storage.from("videos").createSignedUrl(storagePath, 60 * 60);
    if (error || !data?.signedUrl) throw new Error("No se pudo preparar el video privado. Verifica sus permisos en Storage.");
    videoUrl = data.signedUrl;
  }

  const order = value.sort_order;
  if (typeof order !== "number" || !Number.isInteger(order)) {
    throw new Error("Una guía del catálogo tiene un orden inválido.");
  }

  return {
    id: requiredText(value, "id"),
    programId: requiredText(value, "program_id"),
    title: requiredText(value, "title"),
    description: value.description,
    order,
    steps: rawSteps,
    allowedRoles: parseRoles(value.visible_to_roles),
    visibleToTeams,
    videoUrl,
    embedUrl: optionalText(value, "embed_url"),
    sourceLink: optionalText(value, "source_link"),
    coverUrl: optionalText(value, "cover_url"),
    quizQuestions,
  };
}

function makeCatalog(programs: readonly Program[], guides: readonly Guide[]): Catalog {
  const guidesByProgram: Record<string, Guide[]> = {};
  for (const program of programs) guidesByProgram[program.id] = [];
  for (const guide of guides) {
    const programGuides = guidesByProgram[guide.programId];
    if (!programGuides) throw new Error(`La guía "${guide.title}" pertenece a un programa no disponible.`);
    programGuides.push(guide);
  }
  for (const programGuides of Object.values(guidesByProgram)) {
    programGuides.sort((a, b) => a.order - b.order);
  }
  return {
    programs,
    guidesByProgram,
    totalGuides: guides.length,
    publishedVideos: guides.filter((guide) => guide.videoUrl || guide.embedUrl).length,
  };
}

function makeDemoCatalog(role: UserRole, teamIds: string[]): Catalog {
  const visibleGuides = MOCK_GUIDES.filter((guide) =>
    (role === "admin" || guide.allowedRoles.includes(role) ||
      (role === "coordinador" && guide.allowedRoles.includes("aplicador"))) &&
    (role === "admin" || guide.visibleToTeams.length === 0 || guide.visibleToTeams.some((teamId) => teamIds.includes(teamId))),
  );
  return makeCatalog(MOCK_PROGRAMS, visibleGuides);
}

export function useCatalog(userId: string, role: UserRole, teamIds: string[]): CatalogState {
  const demoCatalog = useMemo(() => makeDemoCatalog(role, teamIds), [role, teamIds]);
  const [catalog, setCatalog] = useState<Catalog>(isSupabaseConfigured ? EMPTY_CATALOG : demoCatalog);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setCatalog(demoCatalog);
      setLoading(false);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    const loadCatalog = async () => {
      const { data: rawPrograms, error: programError } = await requireSupabase()
        .from("programs")
        .select("id, name, description, color, icon")
        .eq("is_active", true)
        .order("sort_order");
      if (programError) throw new Error("No se pudieron cargar las aplicaciones asignadas.");
      if (!Array.isArray(rawPrograms)) throw new Error("La respuesta de programas de Supabase no es válida.");
      const programs = rawPrograms.map(parseProgram);

      let guides: Guide[] = [];
      if (programs.length > 0) {
        const { data: rawGuides, error: guideError } = await requireSupabase()
          .from("guides")
          .select("id, program_id, title, description, sort_order, steps, visible_to_roles, visible_to_teams, video_storage_path, video_external_url, embed_url, source_link, cover_url, quiz_questions")
          .in("program_id", programs.map((program) => program.id))
          .order("sort_order");
        if (guideError) throw new Error("No se pudieron cargar las guías de tus aplicaciones.");
        if (!Array.isArray(rawGuides)) throw new Error("La respuesta de guías de Supabase no es válida.");
        guides = await Promise.all(rawGuides.map(parseGuide));
      }

      return makeCatalog(programs, guides);
    };

    void loadCatalog()
      .then((loadedCatalog) => {
        if (active) setCatalog(loadedCatalog);
      })
      .catch((cause: unknown) => {
        if (active) {
          setCatalog(EMPTY_CATALOG);
          setError(cause instanceof Error ? cause.message : "No se pudo cargar el catálogo.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [demoCatalog, userId, role]);

  return { ...catalog, loading, error };
}
