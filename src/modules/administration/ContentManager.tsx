import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { Guide, GuideQuizQuestion, Program, ProgramIconKey } from "../../types";
import type { UserRole } from "../auth/authTypes";
import { isSupabaseConfigured, requireSupabase } from "../../services/supabase";
import { toEmbedUrl } from "../../utils/video";
import { normalizeSearchText } from "../../utils/text";
import { ModalOverlay } from "../../components/ui/Modal";

interface ProgramForm {
  id: string | null;
  name: string;
  description: string;
  color: string;
  icon: ProgramIconKey;
  sortOrder: number;
  isActive: boolean;
}

interface GuideForm {
  id: string | null;
  programId: string;
  title: string;
  description: string;
  order: number;
  stepsText: string;
  quizQuestions: QuizQuestionDraft[];
  allowedRoles: UserRole[];
  visibleToTeams: string[];
  videoInput: string;
  coverUrl: string;
  isPublished: boolean;
  removeVideo: boolean;
  file: File | null;
  oldStoragePath?: string;
}

interface QuizQuestionDraft extends GuideQuizQuestion {
  correctOption: number;
  explanation: string;
}

interface ContentGuide extends Guide {
  isPublished: boolean;
  storagePath?: string;
  quizDrafts: QuizQuestionDraft[];
}

type RoleFilter = "all" | "aplicador" | "coordinador" | "both";
type PublishFilter = "all" | "published" | "draft";
type VideoFilter = "all" | "available" | "pending";
type TeamFilter = "all" | "atal" | "atm" | "shared";

const emptyQuizQuestion = (): QuizQuestionDraft => ({
  prompt: "",
  options: ["", ""],
  correctOption: 0,
  explanation: "",
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseProgram(value: unknown): Program & { sortOrder: number; isActive: boolean } {
  if (!isRecord(value)) throw new Error("Supabase devolvió una aplicación con formato inválido.");
  const { id, name, description, color, icon, sort_order: sortOrder, is_active: isActive } = value;
  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    typeof description !== "string" ||
    typeof color !== "string" ||
    (icon !== "sispar" && icon !== "alen" && icon !== "mesa" && icon !== "almera" && icon !== "book" && icon !== "calculator") ||
    typeof sortOrder !== "number" ||
    typeof isActive !== "boolean"
  ) {
    throw new Error("Supabase devolvió una aplicación con campos inválidos.");
  }
  return {
    id,
    name,
    description,
    color,
    icon,
    sortOrder,
    isActive,
  };
}

function parseGuide(value: unknown, answerKeys: QuizQuestionDraft[] = []): ContentGuide {
  if (!isRecord(value)) throw new Error("Supabase devolvió una guía con formato inválido.");
  const roles = value.visible_to_roles;
  const teams = value.visible_to_teams;
  const steps = value.steps;
  const rawQuizQuestions = value.quiz_questions;
  if (
    typeof value.id !== "string" ||
    typeof value.program_id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.description !== "string" ||
    typeof value.sort_order !== "number" ||
    !Array.isArray(steps) ||
    steps.some((step) => typeof step !== "string") ||
    !Array.isArray(roles) ||
    roles.some((role) => role !== "admin" && role !== "aplicador" && role !== "coordinador") ||
    !Array.isArray(teams) ||
    teams.some((team) => team !== "atal" && team !== "atm") ||
    !Array.isArray(rawQuizQuestions) ||
    rawQuizQuestions.length > 2 ||
    rawQuizQuestions.some((question) =>
      !isRecord(question) ||
      typeof question.prompt !== "string" ||
      !question.prompt.trim() ||
      !Array.isArray(question.options) ||
      question.options.length < 2 ||
      question.options.length > 4 ||
      question.options.some((option) => typeof option !== "string" || !option.trim()),
    ) ||
    typeof value.is_published !== "boolean"
  ) {
    throw new Error("Supabase devolvió una guía con campos inválidos.");
  }
  const quizQuestions: GuideQuizQuestion[] = rawQuizQuestions.map((question) => {
    if (
      !isRecord(question) ||
      !Array.isArray(question.options) ||
      question.options.some((option) => typeof option !== "string" || !option.trim()) ||
      typeof question.prompt !== "string"
    ) {
      throw new Error("Una pregunta de comprensión tiene un formato inválido.");
    }
    return { prompt: question.prompt, options: question.options.filter((option): option is string => typeof option === "string") };
  });
  if (quizQuestions.length !== answerKeys.length) {
    throw new Error("Las preguntas y respuestas privadas de una guía no coinciden. Guarda de nuevo la evaluación desde Administración.");
  }
  if (quizQuestions.some((question, index) =>
    answerKeys[index].correctOption < 0 || answerKeys[index].correctOption >= question.options.length,
  )) {
    throw new Error("Una respuesta correcta no coincide con las opciones de la pregunta.");
  }
  return {
    id: value.id,
    programId: value.program_id,
    title: value.title,
    description: value.description,
    order: value.sort_order,
    steps,
    allowedRoles: roles,
    visibleToTeams: teams,
    sourceLink: typeof value.source_link === "string" ? value.source_link : undefined,
    videoUrl: typeof value.video_external_url === "string" ? value.video_external_url : undefined,
    embedUrl: typeof value.embed_url === "string" ? value.embed_url : undefined,
    coverUrl: typeof value.cover_url === "string" ? value.cover_url : undefined,
    isPublished: value.is_published,
    storagePath: typeof value.video_storage_path === "string" ? value.video_storage_path : undefined,
    quizQuestions,
    quizDrafts: quizQuestions.map((question, index) => ({
      ...question,
      correctOption: answerKeys[index].correctOption,
      explanation: answerKeys[index].explanation,
    })),
  };
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function parseVideoLink(value: string): { externalUrl: string | null; embedUrl: string | null; sourceLink: string } {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Pega un enlace de video válido.");
  }
  if (url.protocol !== "https:") throw new Error("El enlace del video debe usar HTTPS.");

  const host = url.hostname.toLowerCase();
  const isYouTube = host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com");
  const isVimeo = host === "vimeo.com" || host.endsWith(".vimeo.com");
  if (isYouTube || isVimeo) {
    const embedUrl = toEmbedUrl(value);
    if (!embedUrl) throw new Error("No se pudo reconocer el enlace de YouTube o Vimeo.");
    return { externalUrl: null, embedUrl, sourceLink: value };
  }
  if (/\.(mp4|webm)$/i.test(url.pathname)) {
    return { externalUrl: url.toString(), embedUrl: null, sourceLink: value };
  }
  throw new Error("Usa un enlace de YouTube/Vimeo o una URL directa MP4/WebM.");
}

async function uploadCover(file: File, guideId: string): Promise<string> {
  const client = requireSupabase();
  const fileExt = file.name.split('.').pop();
  const fileName = `${guideId}-${crypto.randomUUID()}.${fileExt}`;
  
  const { error } = await client.storage.from("covers").upload(fileName, file, {
    cacheControl: "3600",
    upsert: false,
  });

  if (error) throw new Error("No se pudo subir la imagen de portada.");
  
  const { data } = client.storage.from("covers").getPublicUrl(fileName);
  return data.publicUrl;
}

const emptyProgramForm = (): ProgramForm => ({
  id: null,
  name: "",
  description: "",
  color: "#0c84b4",
  icon: "mesa",
  sortOrder: 1,
  isActive: true,
});

export function ContentManager() {
  const [programs, setPrograms] = useState<Array<Program & { sortOrder: number; isActive: boolean }>>([]);
  const [guides, setGuides] = useState<ContentGuide[]>([]);
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [guideSearch, setGuideSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [publishFilter, setPublishFilter] = useState<PublishFilter>("all");
  const [videoFilter, setVideoFilter] = useState<VideoFilter>("all");
  const [teamFilter, setTeamFilter] = useState<TeamFilter>("all");
  const [programForm, setProgramForm] = useState<ProgramForm | null>(null);
  const [guideForm, setGuideForm] = useState<GuideForm | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      setError("El gestor de contenido requiere conectar Supabase.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const client = requireSupabase();
      const [programResult, guideResult, quizKeyResult] = await Promise.all([
        client.from("programs").select("id, name, description, color, icon, sort_order, is_active").order("sort_order"),
        client.from("guides").select("id, program_id, title, description, sort_order, steps, visible_to_roles, visible_to_teams, video_storage_path, video_external_url, embed_url, source_link, cover_url, is_published, quiz_questions").order("program_id").order("sort_order"),
        client.from("guide_quiz_keys").select("guide_id, answers"),
      ]);
      if (programResult.error) throw new Error("No se pudieron cargar las aplicaciones.");
      if (guideResult.error) throw new Error("No se pudieron cargar las guías.");
      if (quizKeyResult.error) throw new Error("No se pudieron cargar las respuestas privadas. Ejecuta primero la actualización SQL de la comprobación.");
      const loadedPrograms = (programResult.data ?? []).map(parseProgram);
      const answerKeysByGuide = new Map<string, QuizQuestionDraft[]>();
      for (const row of quizKeyResult.data ?? []) {
        if (!isRecord(row) || typeof row.guide_id !== "string" || !Array.isArray(row.answers)) {
          throw new Error("Una clave de respuestas del contenido tiene formato inválido.");
        }
        const answerKeys = row.answers.map((answer: unknown): QuizQuestionDraft => {
          if (
            !isRecord(answer) ||
            typeof answer.correctOption !== "number" ||
            !Number.isInteger(answer.correctOption) ||
            typeof answer.explanation !== "string"
          ) {
            throw new Error("Una respuesta privada de comprensión tiene campos inválidos.");
          }
          return {
            prompt: "",
            options: [],
            correctOption: answer.correctOption,
            explanation: answer.explanation,
          };
        });
        answerKeysByGuide.set(row.guide_id, answerKeys);
      }
      const loadedGuides = (guideResult.data ?? []).map((row) => {
        if (!isRecord(row) || typeof row.id !== "string") {
          throw new Error("Supabase devolvió una guía sin identificador.");
        }
        return parseGuide(row, answerKeysByGuide.get(row.id) ?? []);
      });
      const visiblePrograms = loadedPrograms.filter((program) => program.id !== "atal" && program.id !== "atm");
      setPrograms(visiblePrograms);
      setGuides(loadedGuides);
      setSelectedProgramId((current) =>
        visiblePrograms.some((program) => program.id === current) ? current : visiblePrograms[0]?.id ?? "",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar el contenido.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveProgram = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!programForm) return;
    const name = programForm.name.trim();
    const id = programForm.id ?? slugify(name);
    if (!name || !id) {
      setError("Escribe un nombre válido para la aplicación.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const client = requireSupabase();
      const payload = {
        id,
        name,
        description: programForm.description.trim(),
        color: programForm.color,
        icon: programForm.icon,
        team_id: null,
        sort_order: programForm.sortOrder,
        is_active: programForm.isActive,
        updated_at: new Date().toISOString(),
      };
      const result = programForm.id
        ? await client.from("programs").update(payload).eq("id", programForm.id)
        : await client.from("programs").insert(payload);
      if (result.error) throw new Error("No se pudo guardar la aplicación.");
      setSelectedProgramId(id);
      setProgramForm(null);
      setNotice("Aplicación guardada.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar la aplicación.");
    } finally {
      setBusy(false);
    }
  };

  const startGuide = (guide?: ContentGuide) => {
    const programGuides = guides.filter((item) => item.programId === selectedProgramId);
    setCoverFile(null); // Limpiamos archivo previo
    setGuideForm(
      guide
        ? {
            id: guide.id,
            programId: guide.programId,
            title: guide.title,
            description: guide.description,
            order: guide.order,
            stepsText: guide.steps.join("\n"),
            quizQuestions: guide.quizDrafts,
            allowedRoles: guide.allowedRoles,
            visibleToTeams: guide.visibleToTeams,
            videoInput: guide.sourceLink ?? (guide.storagePath ? "" : guide.videoUrl ?? ""),
            coverUrl: guide.coverUrl ?? "",
            isPublished: guide.isPublished,
            removeVideo: false,
            file: null,
            oldStoragePath: guide.storagePath,
          }
        : {
            id: null,
            programId: selectedProgramId,
            title: "",
            description: "",
            order: Math.max(0, ...programGuides.map((item) => item.order)) + 1,
            stepsText: "",
            quizQuestions: [],
            allowedRoles: ["aplicador", "coordinador"],
            visibleToTeams: [],
            videoInput: "",
            coverUrl: "",
            isPublished: false,
            removeVideo: false,
            file: null,
          },
    );
    setError("");
  };

  const updateQuizQuestion = (questionIndex: number, patch: Partial<QuizQuestionDraft>) => {
    setGuideForm((current) => current && ({
      ...current,
      quizQuestions: current.quizQuestions.map((question, index) =>
        index === questionIndex ? { ...question, ...patch } : question,
      ),
    }));
  };

  const updateQuizOption = (questionIndex: number, optionIndex: number, value: string) => {
    setGuideForm((current) => current && ({
      ...current,
      quizQuestions: current.quizQuestions.map((question, index) =>
        index === questionIndex
          ? { ...question, options: question.options.map((option, currentIndex) => currentIndex === optionIndex ? value : option) }
          : question,
      ),
    }));
  };

  const saveGuide = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!guideForm) return;
    const title = guideForm.title.trim();
    const steps = guideForm.stepsText.split(/\r?\n/).map((step) => step.trim()).filter(Boolean);
    const id = guideForm.id ?? `${guideForm.programId}-${slugify(title)}`;
    if (!title || !steps.length) {
      setError("Escribe el título y al menos un paso de la guía.");
      return;
    }
    if (guideForm.allowedRoles.length === 0) {
      setError("Selecciona al menos un rol que pueda ver esta guía.");
      return;
    }
    if (
      guideForm.quizQuestions.length > 2 ||
      guideForm.quizQuestions.some((question) =>
        !question.prompt.trim() ||
        question.options.length < 2 ||
        question.options.length > 4 ||
        question.options.some((option) => !option.trim()) ||
        !Number.isInteger(question.correctOption) ||
        question.correctOption < 0 ||
        question.correctOption >= question.options.length,
      )
    ) {
      setError("Cada pregunta debe tener un enunciado, entre 2 y 4 opciones y una respuesta correcta seleccionada.");
      return;
    }
    const coverUrl = guideForm.coverUrl.trim();
    if (coverUrl) {
      try {
        if (new URL(coverUrl).protocol !== "https:") throw new Error();
      } catch {
        setError("La imagen de portada debe usar una URL HTTPS válida.");
        return;
      }
    }
    if (guideForm.file && (!["video/mp4", "video/webm"].includes(guideForm.file.type) || guideForm.file.size > 50 * 1024 * 1024)) {
      setError("El video debe ser MP4 o WebM y pesar máximo 50 MB.");
      return;
    }
    if (guideForm.file && guideForm.videoInput.trim()) {
      setError("Elige subir un archivo o usar un enlace, no ambos.");
      return;
    }
    if (guideForm.removeVideo && (guideForm.file || guideForm.videoInput.trim())) {
      setError("Para quitar el video, elimina el archivo y el enlace del formulario.");
      return;
    }
    if (coverFile && coverFile.size > 2 * 1024 * 1024) {
      setError("La imagen de portada no puede pesar más de 2 MB.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    let uploadedPath: string | undefined;
    let cleanupWarning = false;
    let guideSaved = false;
    let savedStoragePath: string | null = null;
    let finalCoverUrl = coverUrl;
    try {
      const client = requireSupabase();
      
      // Subir portada si se seleccionó una nueva imagen
      if (coverFile) {
        finalCoverUrl = await uploadCover(coverFile, id);
      }

      let videoStoragePath = guideForm.oldStoragePath ?? null;
      let videoExternalUrl: string | null = null;
      let embedUrl: string | null = null;
      let sourceLink: string | null = null;

      if (guideForm.removeVideo) {
        videoStoragePath = null;
      } else if (guideForm.file) {
        const extension = guideForm.file.type === "video/webm" ? "webm" : "mp4";
        uploadedPath = `${id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await client.storage.from("videos").upload(uploadedPath, guideForm.file, {
          contentType: guideForm.file.type,
          upsert: false,
        });
        if (uploadError) throw new Error("No se pudo subir el video. Revisa permisos y límite del bucket.");
        videoStoragePath = uploadedPath;
      } else if (guideForm.videoInput.trim()) {
        const media = parseVideoLink(guideForm.videoInput.trim());
        videoStoragePath = null;
        videoExternalUrl = media.externalUrl;
        embedUrl = media.embedUrl;
        sourceLink = media.sourceLink;
      }
      savedStoragePath = videoStoragePath;

      const payload = {
        id,
        program_id: guideForm.programId,
        title,
        description: guideForm.description.trim(),
        sort_order: guideForm.order,
        steps,
        visible_to_roles: guideForm.allowedRoles,
        visible_to_teams: guideForm.visibleToTeams,
        video_storage_path: videoStoragePath,
        video_external_url: videoExternalUrl,
        embed_url: embedUrl,
        source_link: sourceLink,
        cover_url: finalCoverUrl || null,
        is_published: guideForm.isPublished,
        updated_at: new Date().toISOString(),
      };
      const result = guideForm.id
        ? await client.from("guides").update(payload).eq("id", guideForm.id)
        : await client.from("guides").insert(payload);
      if (result.error) throw new Error("No se pudo guardar la guía. Verifica que el orden y el identificador no estén repetidos.");
      guideSaved = true;

      const { error: quizError } = await client.rpc("admin_save_guide_quiz", {
        target_guide_id: id,
        question_data: guideForm.quizQuestions.map((question) => ({
          prompt: question.prompt.trim(),
          options: question.options.map((option) => option.trim()),
          correctOption: question.correctOption,
          explanation: question.explanation.trim(),
        })),
      });
      if (quizError) {
        throw new Error("La guía se guardó, pero no se pudo guardar la comprobación. Actualiza el SQL y vuelve a guardar.");
      }

      if (guideForm.oldStoragePath && guideForm.oldStoragePath !== videoStoragePath) {
        const { error: removeError } = await client.storage.from("videos").remove([guideForm.oldStoragePath]);
        cleanupWarning = Boolean(removeError);
      }
      setNotice(
        cleanupWarning
          ? "La guía se guardó, pero el archivo anterior no se pudo retirar del bucket."
          : uploadedPath
            ? "Guía y video guardados."
            : "Guía guardada.",
      );
      setGuideForm(null);
      setCoverFile(null);
      await load();
    } catch (cause) {
      let message = cause instanceof Error ? cause.message : "No se pudo guardar la guía.";
      if (guideSaved) {
        setGuideForm((current) => current && ({
          ...current,
          id,
          oldStoragePath: savedStoragePath ?? undefined,
          file: null,
          removeVideo: false,
          videoInput: uploadedPath ? "" : current.videoInput,
        }));
      } else if (uploadedPath) {
        const { error: cleanupError } = await requireSupabase().storage.from("videos").remove([uploadedPath]);
        if (cleanupError) message += " El archivo nuevo quedó en Storage y requiere limpieza administrativa.";
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  const selectedProgram = programs.find((program) => program.id === selectedProgramId);
  const selectedGuides = useMemo(
    () => guides.filter((guide) => guide.programId === selectedProgramId),
    [guides, selectedProgramId],
  );
  const normalizedGuideSearch = normalizeSearchText(guideSearch);
  const videoPreview = useMemo(() => {
    if (!guideForm?.videoInput.trim()) return null;
    try {
      return parseVideoLink(guideForm.videoInput.trim());
    } catch {
      return null;
    }
  }, [guideForm?.videoInput]);
  const filteredGuides = useMemo(() => selectedGuides.filter((guide) => {
    const matchesText = !normalizedGuideSearch ||
      normalizeSearchText(`${guide.title} ${guide.description}`).includes(normalizedGuideSearch);
    const matchesRole = roleFilter === "all" ||
      (roleFilter === "both"
        ? guide.allowedRoles.includes("aplicador") && guide.allowedRoles.includes("coordinador")
        : guide.allowedRoles.length === 1 && guide.allowedRoles.includes(roleFilter));
    const matchesPublish = publishFilter === "all" ||
      (publishFilter === "published" ? guide.isPublished : !guide.isPublished);
    const hasVideo = Boolean(guide.storagePath || guide.videoUrl || guide.embedUrl);
    const matchesVideo = videoFilter === "all" ||
      (videoFilter === "available" ? hasVideo : !hasVideo);
    const sharedWithAll = guide.visibleToTeams.length === 0 ||
      (guide.visibleToTeams.includes("atal") && guide.visibleToTeams.includes("atm"));
    const matchesTeam = teamFilter === "all" ||
      (teamFilter === "shared" ? sharedWithAll : sharedWithAll || guide.visibleToTeams.includes(teamFilter));
    return matchesText && matchesRole && matchesPublish && matchesVideo && matchesTeam;
  }), [selectedGuides, normalizedGuideSearch, roleFilter, publishFilter, videoFilter, teamFilter]);
  const hasGuideFilters = Boolean(normalizedGuideSearch) || roleFilter !== "all" ||
    publishFilter !== "all" || videoFilter !== "all" || teamFilter !== "all";

  return (
    <section className="admin-panel">
      <div className="admin-heading">
        <div>
          <h2>Aplicaciones y contenido</h2>
          <p>Organiza SISPAR, ALMERA y Mesa de Servicio; publica guías y administra videos.</p>
        </div>
        <button type="button" className="btn pri" onClick={() => setProgramForm({ ...emptyProgramForm(), sortOrder: programs.length + 1 })}>
          Nueva aplicación
        </button>
      </div>

      {error && <p className="msg err" role="alert">{error}</p>}
      {notice && <p className="msg" role="status">{notice}</p>}
      
      {loading ? (
        <p className="hint">Cargando contenido…</p>
      ) : (
        <>
          <div className="admin-content-toolbar">
            <label>
              Aplicación
              <select value={selectedProgramId} onChange={(event) => setSelectedProgramId(event.target.value)}>
                {programs.map((program) => <option key={program.id} value={program.id}>{program.name}{program.isActive ? "" : " (inactiva)"}</option>)}
              </select>
            </label>
            {selectedProgram && (
              <button
                type="button"
                className="btn"
                onClick={() => setProgramForm({
                  id: selectedProgram.id,
                  name: selectedProgram.name,
                  description: selectedProgram.description,
                  color: selectedProgram.color,
                  icon: selectedProgram.icon,
                  sortOrder: selectedProgram.sortOrder,
                  isActive: selectedProgram.isActive,
                })}
              >
                Editar aplicación
              </button>
            )}
            <button type="button" className="btn pri" disabled={!selectedProgramId} onClick={() => startGuide()}>
              Agregar guía
            </button>
          </div>

          <div className="admin-filters content-filters" aria-label="Filtros de guías">
            <label>
              Buscar
              <input
                type="search"
                value={guideSearch}
                onChange={(event) => setGuideSearch(event.target.value)}
                placeholder="Título o descripción"
                aria-label="Buscar guía por título o descripción"
              />
            </label>
            <label>
              Roles
              <select
                value={roleFilter}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (value === "all" || value === "aplicador" || value === "coordinador" || value === "both") {
                    setRoleFilter(value);
                  }
                }}
              >
                <option value="all">Todos los roles</option>
                <option value="aplicador">Solo aplicador</option>
                <option value="coordinador">Solo coordinador</option>
                <option value="both">Aplicador y coordinador</option>
              </select>
            </label>
            <label>
              Publicación
              <select
                value={publishFilter}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (value === "all" || value === "published" || value === "draft") {
                    setPublishFilter(value);
                  }
                }}
              >
                <option value="all">Todos los estados</option>
                <option value="published">Publicadas</option>
                <option value="draft">No publicadas</option>
              </select>
            </label>
            <label>
              Video
              <select
                value={videoFilter}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (value === "all" || value === "available" || value === "pending") {
                    setVideoFilter(value);
                  }
                }}
              >
                <option value="all">Con y sin video</option>
                <option value="available">Video disponible</option>
                <option value="pending">Video pendiente</option>
              </select>
            </label>
            <label>
              Equipo
              <select
                value={teamFilter}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (value === "all" || value === "atal" || value === "atm" || value === "shared") {
                    setTeamFilter(value);
                  }
                }}
              >
                <option value="all">Todos los equipos</option>
                <option value="shared">ATAL y ATM</option>
                <option value="atal">Incluye ATAL</option>
                <option value="atm">Incluye ATM</option>
              </select>
            </label>
            {hasGuideFilters && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setGuideSearch("");
                  setRoleFilter("all");
                  setPublishFilter("all");
                  setVideoFilter("all");
                  setTeamFilter("all");
                }}
              >
                Limpiar filtros
              </button>
            )}
          </div>
          <p className="hint" role="status">
            Mostrando {filteredGuides.length} de {selectedGuides.length} guías. Despublicar una guía la oculta sin eliminarla ni borrar su historial.
          </p>
          <p className="hint">
            El SQL habilita las comprobaciones, pero no crea preguntas automáticamente. Edita una guía para escribir de 1 a 2 preguntas; a los colaboradores les aparecerán después de ver el 90 % del video.
          </p>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Orden</th><th>Guía</th><th>Roles</th><th>Equipos</th><th>Video</th><th>Preguntas</th><th>Estado</th><th></th></tr></thead>
              <tbody>
                {filteredGuides.map((guide) => (
                  <tr key={guide.id}>
                    <td>{guide.order}</td>
                    <td>{guide.title}<small>{guide.description}</small></td>
                    <td>
                      <div className="content-badges">
                        {guide.allowedRoles.map((role) => (
                          <span className={`content-badge role-${role}`} key={role}>
                            {role === "aplicador" ? "Aplicador" : "Coordinador"}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      {guide.visibleToTeams.length === 0 ||
                      (guide.visibleToTeams.includes("atal") && guide.visibleToTeams.includes("atm"))
                        ? "ATAL y ATM"
                        : guide.visibleToTeams.map((team) => team.toUpperCase()).join(", ")}
                    </td>
                    <td>
                      {guide.storagePath ? "Archivo privado" : guide.embedUrl || guide.videoUrl ? "Enlace" : "Video pendiente"}
                    </td>
                    <td>{guide.quizQuestions.length || "Sin preguntas"}</td>
                    <td>
                      <span className={`content-badge ${guide.isPublished ? "status-published" : "status-draft"}`}>
                        {guide.isPublished ? "Publicada" : "No publicada"}
                      </span>
                    </td>
                    <td><button type="button" className="btn" onClick={() => startGuide(guide)}>Editar</button></td>
                  </tr>
                ))}
                {filteredGuides.length === 0 && (
                  <tr>
                    <td colSpan={8}>
                      {selectedGuides.length === 0
                        ? "Esta aplicación todavía no tiene guías."
                        : "Ninguna guía coincide con esos filtros. Límpialos o prueba otra búsqueda."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* MODAL DE APLICACIÓN */}
      {programForm && (
        <ModalOverlay onClose={() => setProgramForm(null)}>
          <div className="admin-form-wrap" style={{ maxHeight: '90vh', overflowY: 'auto', width: '100%', maxWidth: '680px', padding: '20px' }} onClick={(e) => e.stopPropagation()}>
            <form className="admin-form fld" onSubmit={(event) => void saveProgram(event)}>
              <h3>{programForm.id ? "Editar aplicación" : "Nueva aplicación"}</h3>
              <label>Nombre<input value={programForm.name} onChange={(event) => setProgramForm({ ...programForm, name: event.target.value })} required /></label>
              <label>Descripción<textarea value={programForm.description} onChange={(event) => setProgramForm({ ...programForm, description: event.target.value })} /></label>
              <label>Color de la aplicación<input type="color" value={programForm.color} onChange={(event) => setProgramForm({ ...programForm, color: event.target.value })} /></label>
              <label>Icono
                <select
                  value={programForm.icon}
                  onChange={(event) => {
                    const icon = event.target.value;
                    if (icon === "sispar" || icon === "alen" || icon === "mesa" || icon === "almera" || icon === "book" || icon === "calculator") {
                      setProgramForm({ ...programForm, icon });
                    }
                  }}
                >
                  <option value="sispar">SISPAR</option><option value="almera">ALMERA</option><option value="mesa">Mesa de Servicio</option><option value="alen">Alen</option><option value="book">Libro</option><option value="calculator">Matemáticas</option>
                </select>
              </label>
              <label>Orden<input type="number" min={1} value={programForm.sortOrder} onChange={(event) => setProgramForm({ ...programForm, sortOrder: Number(event.target.value) })} required /></label>
              {programForm.id && <label className="admin-inline-check"><input type="checkbox" checked={programForm.isActive} onChange={(event) => setProgramForm({ ...programForm, isActive: event.target.checked })} />Aplicación activa</label>}
              <div className="admin-form-actions">
                <button type="button" className="btn" onClick={() => setProgramForm(null)} disabled={busy}>Cancelar</button>
                <button type="submit" className="btn pri" disabled={busy}>{busy ? "Guardando…" : "Guardar aplicación"}</button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}

      {/* MODAL DE GUÍA */}
      {guideForm && (
        <ModalOverlay onClose={() => setGuideForm(null)}>
          <div className="admin-form-wrap" style={{ maxHeight: '90vh', overflowY: 'auto', width: '100%', maxWidth: '800px', padding: '20px' }} onClick={(e) => e.stopPropagation()}>
            <form className="admin-form fld" onSubmit={(event) => void saveGuide(event)}>
              <h3>{guideForm.id ? "Editar guía" : "Nueva guía"}</h3>
              <label>Aplicación
                <select value={guideForm.programId} onChange={(event) => setGuideForm({ ...guideForm, programId: event.target.value })}>
                  {programs.filter((program) => program.isActive).map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}
                </select>
              </label>
              <label>Título<input value={guideForm.title} onChange={(event) => setGuideForm({ ...guideForm, title: event.target.value })} required /></label>
              <label>Descripción<textarea value={guideForm.description} onChange={(event) => setGuideForm({ ...guideForm, description: event.target.value })} /></label>
              <label>Orden<input type="number" min={1} value={guideForm.order} onChange={(event) => setGuideForm({ ...guideForm, order: Number(event.target.value) })} required /></label>
              <label>Lo que vas a ver (un paso por línea)<textarea value={guideForm.stepsText} onChange={(event) => setGuideForm({ ...guideForm, stepsText: event.target.value })} required /></label>
              
              <fieldset className="quiz-editor">
                <legend>Comprobación de comprensión (opcional)</legend>
                <p className="hint">Agrega de 1 a 2 preguntas por guía. La persona podrá responder después de ver el 90 % del video; necesita al menos una correcta y puede reintentar sin límite.</p>
                {guideForm.quizQuestions.map((question, questionIndex) => (
                  <fieldset className="quiz-editor-question" key={`quiz-editor-${questionIndex}`}>
                    <legend>Pregunta {questionIndex + 1}</legend>
                    <label>
                      Enunciado
                      <textarea
                        value={question.prompt}
                        onChange={(event) => updateQuizQuestion(questionIndex, { prompt: event.target.value })}
                        required
                      />
                    </label>
                    <div className="quiz-editor-options">
                      <span>Opciones (marca la respuesta correcta)</span>
                      {question.options.map((option, optionIndex) => (
                        <div className="quiz-option-editor" key={`quiz-option-${questionIndex}-${optionIndex}`}>
                          <label className="admin-inline-check" title="Marcar como respuesta correcta">
                            <input
                              type="radio"
                              name={`correct-option-${questionIndex}`}
                              checked={question.correctOption === optionIndex}
                              onChange={() => updateQuizQuestion(questionIndex, { correctOption: optionIndex })}
                            />
                            Correcta
                          </label>
                          <input
                            aria-label={`Opción ${optionIndex + 1} de la pregunta ${questionIndex + 1}`}
                            value={option}
                            onChange={(event) => updateQuizOption(questionIndex, optionIndex, event.target.value)}
                            required
                          />
                          <button
                            type="button"
                            className="btn"
                            disabled={question.options.length <= 2}
                            onClick={() => {
                              const options = question.options.filter((_, index) => index !== optionIndex);
                              const correctOption = question.correctOption === optionIndex
                                ? 0
                                : question.correctOption > optionIndex
                                  ? question.correctOption - 1
                                  : question.correctOption;
                              updateQuizQuestion(questionIndex, { options, correctOption });
                            }}
                          >
                            Quitar
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="btn"
                        disabled={question.options.length >= 4}
                        onClick={() => updateQuizQuestion(questionIndex, { options: [...question.options, ""] })}
                      >
                        Agregar opción
                      </button>
                    </div>
                    <label>
                      Explicación después de responder (opcional)
                      <textarea
                        value={question.explanation}
                        onChange={(event) => updateQuizQuestion(questionIndex, { explanation: event.target.value })}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setGuideForm((current) => current && ({
                        ...current,
                        quizQuestions: current.quizQuestions.filter((_, index) => index !== questionIndex),
                      }))}
                    >
                      Eliminar pregunta
                    </button>
                  </fieldset>
                ))}
                <button
                  type="button"
                  className="btn"
                  disabled={guideForm.quizQuestions.length >= 2}
                  onClick={() => setGuideForm({ ...guideForm, quizQuestions: [...guideForm.quizQuestions, emptyQuizQuestion()] })}
                >
                  Agregar pregunta
                </button>
                {!guideForm.quizQuestions.length && <small>Sin preguntas: esta guía mantiene la regla actual de completitud del 90 % del video.</small>}
              </fieldset>
              
              <fieldset>
                <legend>Roles que pueden ver esta guía</legend>
                {(["aplicador", "coordinador"] as const).map((role) => (
                  <label key={role} className="admin-inline-check">
                    <input
                      type="checkbox"
                      checked={guideForm.allowedRoles.includes(role)}
                      onChange={(event) => {
                        const roles = event.target.checked
                          ? [...guideForm.allowedRoles, role]
                          : guideForm.allowedRoles.filter((item) => item !== role);
                        setGuideForm({ ...guideForm, allowedRoles: roles });
                      }}
                    />
                    {role === "aplicador" ? "Aplicador" : "Coordinador"}
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend>Equipos que pueden ver esta guía</legend>
                <p className="hint">Déjalo sin seleccionar para que la vean ATAL y ATM.</p>
                {(["atal", "atm"] as const).map((teamId) => (
                  <label key={teamId} className="admin-inline-check">
                    <input
                      type="checkbox"
                      checked={guideForm.visibleToTeams.includes(teamId)}
                      onChange={(event) => {
                        const visibleToTeams = event.target.checked
                          ? [...new Set([...guideForm.visibleToTeams, teamId])]
                          : guideForm.visibleToTeams.filter((visibleTeamId) => visibleTeamId !== teamId);
                        setGuideForm({ ...guideForm, visibleToTeams });
                      }}
                    />
                    {teamId.toUpperCase()}
                  </label>
                ))}
              </fieldset>
              <label>
                Enlace de video (YouTube, Vimeo o MP4/WebM)
                <input
                  type="url"
                  value={guideForm.videoInput}
                  onChange={(event) => setGuideForm({ ...guideForm, videoInput: event.target.value })}
                  placeholder="https://youtu.be/..."
                />
              </label>
              <p className="hint">
                YouTube: primero sube el video a YouTube como Público o No listado y habilita la inserción; aquí pega el enlace del video. El portal no sube videos a YouTube. También puedes cargar un archivo MP4/WebM de hasta 50 MB.
              </p>
              {guideForm.videoInput.trim() && !videoPreview && (
                <p className="msg err" role="alert">No reconocemos este enlace. Usa la URL completa de un video de YouTube, Vimeo o un archivo MP4/WebM por HTTPS.</p>
              )}
              {videoPreview?.embedUrl && (
                <div className="content-video-preview-wrap">
                  <p className="hint">Vista previa del video incrustado:</p>
                  <iframe
                    className="content-video-preview"
                    src={videoPreview.embedUrl}
                    title="Vista previa del video"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                </div>
              )}
              {videoPreview &&
                (guideForm.allowedRoles.length < 2 || guideForm.visibleToTeams.length === 1) && (
                  <p className="test-hint" role="note">
                    Este público está limitado por rol o equipo, pero un enlace externo puede reproducirse fuera del portal. Los videos de YouTube Públicos o No listados también pueden compartirse. Para contenido interno, sube el archivo al bucket privado de videos.
                  </p>
                )}
              {videoPreview?.externalUrl && (
                <div className="content-video-preview-wrap">
                  <p className="hint">Vista previa del archivo enlazado:</p>
                  <video className="content-video-preview" src={videoPreview.externalUrl} controls preload="metadata" />
                </div>
              )}
              {guideForm.oldStoragePath && <small>Ya hay un video privado guardado para esta guía.</small>}
              <label>O subir archivo MP4/WebM (máximo 50 MB)<input type="file" accept="video/mp4,video/webm" onChange={(event) => setGuideForm({ ...guideForm, file: event.target.files?.[0] ?? null })} /></label>
              
              <label>Imagen de portada (URL HTTPS) [Opcional]<input type="url" value={guideForm.coverUrl} onChange={(event) => setGuideForm({ ...guideForm, coverUrl: event.target.value })} /></label>
              <label>O subir imagen de portada (JPG, PNG)<input type="file" accept="image/jpeg, image/png, image/webp" onChange={(event) => setCoverFile(event.target.files?.[0] ?? null)} /></label>
              {coverFile && <small style={{ color: 'var(--brand)' }}>Archivo seleccionado: {coverFile.name}</small>}
              
              <label className="admin-inline-check">
                <input type="checkbox" checked={guideForm.isPublished} onChange={(event) => setGuideForm({ ...guideForm, isPublished: event.target.checked })} />
                Publicar guía
              </label>
              <small>Si la despublicas, dejará de aparecer a los usuarios, pero conservará su contenido e historial.</small>
              {guideForm.id && (
                <label className="admin-inline-check">
                  <input
                    type="checkbox"
                    checked={guideForm.removeVideo}
                    onChange={(event) => setGuideForm({
                      ...guideForm,
                      removeVideo: event.target.checked,
                      videoInput: event.target.checked ? "" : guideForm.videoInput,
                      file: event.target.checked ? null : guideForm.file,
                    })}
                  />
                  Quitar el video actual
                </label>
              )}
              <p className="hint">Duración objetivo del video: mínimo 5 minutos, ideal alrededor de 5 y máximo 10. Verifica la duración antes de publicar; la aplicación no la valida automáticamente. Si aún no hay video, publica la guía como «Video pendiente». El avance se registra al cargar un video.</p>
              <div className="admin-form-actions">
                <button type="button" className="btn" onClick={() => setGuideForm(null)} disabled={busy}>Cancelar</button>
                <button type="submit" className="btn pri" disabled={busy}>{busy ? "Guardando…" : "Guardar guía"}</button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}
    </section>
  );
}