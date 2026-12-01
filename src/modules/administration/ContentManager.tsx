import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Guide, Program, ProgramIconKey } from "../../types";
import type { UserRole } from "../auth/authTypes";
import { isSupabaseConfigured, requireSupabase } from "../../services/supabase";
import { toEmbedUrl } from "../../utils/video";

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
  allowedRoles: UserRole[];
  visibleToTeams: string[];
  videoInput: string;
  coverUrl: string;
  isPublished: boolean;
  removeVideo: boolean;
  file: File | null;
  oldStoragePath?: string;
}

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

function parseGuide(value: unknown): Guide & { isPublished: boolean; storagePath?: string } {
  if (!isRecord(value)) throw new Error("Supabase devolvió una guía con formato inválido.");
  const roles = value.visible_to_roles;
  const teams = value.visible_to_teams;
  const steps = value.steps;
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
    typeof value.is_published !== "boolean"
  ) {
    throw new Error("Supabase devolvió una guía con campos inválidos.");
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
  const [guides, setGuides] = useState<Array<Guide & { isPublished: boolean; storagePath?: string }>>([]);
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [programForm, setProgramForm] = useState<ProgramForm | null>(null);
  const [guideForm, setGuideForm] = useState<GuideForm | null>(null);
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
      const [programResult, guideResult] = await Promise.all([
        client.from("programs").select("id, name, description, color, icon, sort_order, is_active").order("sort_order"),
        client.from("guides").select("id, program_id, title, description, sort_order, steps, visible_to_roles, visible_to_teams, video_storage_path, video_external_url, embed_url, source_link, cover_url, is_published").order("program_id").order("sort_order"),
      ]);
      if (programResult.error) throw new Error("No se pudieron cargar las aplicaciones.");
      if (guideResult.error) throw new Error("No se pudieron cargar las guías.");
      const loadedPrograms = (programResult.data ?? []).map(parseProgram);
      const loadedGuides = (guideResult.data ?? []).map(parseGuide);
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

  const startGuide = (guide?: Guide & { isPublished: boolean; storagePath?: string }) => {
    const programGuides = guides.filter((item) => item.programId === selectedProgramId);
    setGuideForm(
      guide
        ? {
            id: guide.id,
            programId: guide.programId,
            title: guide.title,
            description: guide.description,
            order: guide.order,
            stepsText: guide.steps.join("\n"),
            allowedRoles: guide.allowedRoles,
            visibleToTeams: guide.visibleToTeams,
            videoInput: guide.sourceLink ?? guide.videoUrl ?? "",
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

    setBusy(true);
    setError("");
    setNotice("");
    let uploadedPath: string | undefined;
    let cleanupWarning = false;
    try {
      const client = requireSupabase();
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
        cover_url: coverUrl || null,
        is_published: guideForm.isPublished,
        updated_at: new Date().toISOString(),
      };
      const result = guideForm.id
        ? await client.from("guides").update(payload).eq("id", guideForm.id)
        : await client.from("guides").insert(payload);
      if (result.error) throw new Error("No se pudo guardar la guía. Verifica que el orden y el identificador no estén repetidos.");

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
      await load();
    } catch (cause) {
      let message = cause instanceof Error ? cause.message : "No se pudo guardar la guía.";
      if (uploadedPath) {
        const { error: cleanupError } = await requireSupabase().storage.from("videos").remove([uploadedPath]);
        if (cleanupError) message += " El archivo nuevo quedó en Storage y requiere limpieza administrativa.";
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  const selectedProgram = programs.find((program) => program.id === selectedProgramId);
  const selectedGuides = guides.filter((guide) => guide.programId === selectedProgramId);

  return (
    <section className="admin-panel">
      <div className="admin-heading">
        <div>
          <h2>Aplicaciones y contenido</h2>
          <p>Organiza SISPAR, ALMERA y Mesa de Ayudas; publica guías y administra videos.</p>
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

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Orden</th><th>Guía</th><th>Roles</th><th>Video</th><th>Estado</th><th></th></tr></thead>
              <tbody>
                {selectedGuides.map((guide) => (
                  <tr key={guide.id}>
                    <td>{guide.order}</td>
                    <td>{guide.title}<small>{guide.description}</small></td>
                    <td>{guide.allowedRoles.join(", ")}</td>
                    <td>{guide.storagePath ? "Archivo privado" : guide.embedUrl || guide.videoUrl ? "Enlace" : "Video pendiente"}</td>
                    <td>{guide.isPublished ? "Publicada" : "Borrador"}</td>
                    <td><button type="button" className="btn" onClick={() => startGuide(guide)}>Editar</button></td>
                  </tr>
                ))}
                {selectedGuides.length === 0 && <tr><td colSpan={6}>Esta aplicación todavía no tiene guías.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {programForm && (
        <div className="admin-form-wrap">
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
                <option value="sispar">SISPAR</option><option value="almera">ALMERA</option><option value="mesa">Mesa de Ayudas</option><option value="alen">Alen</option><option value="book">Libro</option><option value="calculator">Matemáticas</option>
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
      )}

      {guideForm && (
        <div className="admin-form-wrap">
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
            <label>Enlace de video (YouTube, Vimeo o MP4/WebM)<input value={guideForm.videoInput} onChange={(event) => setGuideForm({ ...guideForm, videoInput: event.target.value })} /></label>
            {guideForm.oldStoragePath && <small>Video actual en bucket privado: {guideForm.oldStoragePath}</small>}
            <label>O subir archivo MP4/WebM (máximo 50 MB)<input type="file" accept="video/mp4,video/webm" onChange={(event) => setGuideForm({ ...guideForm, file: event.target.files?.[0] ?? null })} /></label>
            <label>Imagen de portada (URL HTTPS)<input type="url" value={guideForm.coverUrl} onChange={(event) => setGuideForm({ ...guideForm, coverUrl: event.target.value })} /></label>
            <label className="admin-inline-check"><input type="checkbox" checked={guideForm.isPublished} onChange={(event) => setGuideForm({ ...guideForm, isPublished: event.target.checked })} />Publicada</label>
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
      )}
    </section>
  );
}
