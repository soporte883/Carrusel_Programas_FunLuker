import { useCallback, useEffect, useMemo, useState } from "react";
import type { UserRole } from "../auth/authTypes";
import { isSupabaseConfigured, requireSupabase } from "../../services/supabase";
import { recordAuditEvent, type AuditEventType } from "../audit/auditService";

interface ReportEntry {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  programId: string;
  programName: string;
  teamId: string | null;
  teamName: string;
  guideId: string;
  guideTitle: string;
  percent: number;
  completed: boolean;
  updatedAt: string | null;
}

interface ProgramRow {
  id: string;
  name: string;
}

interface TeamRow {
  id: string;
  name: string;
}

interface AuditEntry {
  id: string;
  eventType: AuditEventType;
  createdAt: string;
  name: string;
  email: string;
}

const isAuditEventType = (value: unknown): value is AuditEventType =>
  value === "session_started" ||
  value === "session_resumed" ||
  value === "session_ended" ||
  value === "report_exported";

const auditEventLabels: Record<AuditEventType, string> = {
  session_started: "Inició sesión",
  session_resumed: "Reanudó una sesión",
  session_ended: "Cerró sesión",
  report_exported: "Descargó un reporte",
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function isRole(value: unknown): value is UserRole {
  return value === "admin" || value === "aplicador" || value === "coordinador";
}

function parsePrograms(value: unknown): ProgramRow[] {
  if (!Array.isArray(value)) throw new Error("La respuesta de aplicaciones no es válida.");
  return value.map((row) => {
    if (!isRecord(row) || typeof row.id !== "string" || typeof row.name !== "string") {
      throw new Error("Una aplicación tiene datos inválidos.");
    }
    return { id: row.id, name: row.name };
  });
}

function parseTeams(value: unknown): TeamRow[] {
  if (!Array.isArray(value)) throw new Error("La respuesta de equipos no es válida.");
  return value.map((row) => {
    if (!isRecord(row) || typeof row.id !== "string" || typeof row.name !== "string") {
      throw new Error("Un equipo tiene datos inválidos.");
    }
    return { id: row.id, name: row.name };
  });
}

function parseVisibleTeams(value: unknown): string[] {
  if (!Array.isArray(value) || value.some((teamId) => teamId !== "atal" && teamId !== "atm")) {
    throw new Error("Una guía tiene equipos permitidos inválidos.");
  }
  return value;
}

function csvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function ProgressReport({ role }: { role: UserRole }) {
  const [entries, setEntries] = useState<ReportEntry[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [programs, setPrograms] = useState<ProgramRow[]>([]);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [filterTeam, setFilterTeam] = useState("");
  const [filterProgram, setFilterProgram] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      setError("El seguimiento compartido requiere conectar Supabase.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const client = requireSupabase();
      const [programResult, teamResult, membershipResult, guideResult, assignmentResult, profileResult, progressResult, visitResult, auditResult] = await Promise.all([
        client.from("programs").select("id, name").eq("is_active", true).order("sort_order"),
        client.from("teams").select("id, name").order("name"),
        client.from("team_memberships").select("user_id, team_id"),
        client.from("guides").select("id, program_id, title, visible_to_roles, visible_to_teams, is_published").order("sort_order"),
        client.from("user_program_assignments").select("user_id, program_id"),
        client.from("profiles").select("user_id, full_name, email, role, active"),
        client.from("progress").select("user_id, program_id, slide_id, percent, completed, updated_at"),
        client.from("visits").select("user_id, last_at"),
        client.from("audit_events").select("id, user_id, event_type, created_at").order("created_at", { ascending: false }).limit(200),
      ]);
      if (programResult.error) throw new Error("No se pudieron cargar las aplicaciones del reporte.");
      if (teamResult.error) throw new Error("No se pudieron cargar los equipos del reporte.");
      if (membershipResult.error) throw new Error("No se pudieron cargar los equipos de las personas.");
      if (guideResult.error) throw new Error("No se pudieron cargar las guías del reporte.");
      if (assignmentResult.error) throw new Error("No se pudieron cargar las asignaciones del reporte.");
      if (profileResult.error) throw new Error("No se pudieron cargar los perfiles autorizados para el reporte.");
      if (progressResult.error) throw new Error("No se pudieron cargar los avances.");
      if (visitResult.error) throw new Error("No se pudo cargar la última actividad de ingreso.");
      if (auditResult.error) throw new Error("No se pudo cargar la auditoría de sesiones y reportes.");

      const programRows = parsePrograms(programResult.data);
      const teamRows = parseTeams(teamResult.data);
      const teamMap = new Map(teamRows.map((team) => [team.id, team.name]));
      const programMap = new Map(programRows.map((program) => [program.id, program.name]));
      const teamIdsByUser = new Map<string, string[]>();
      for (const raw of membershipResult.data ?? []) {
        if (!isRecord(raw) || typeof raw.user_id !== "string" || typeof raw.team_id !== "string") {
          throw new Error("Una membresía de equipo tiene datos inválidos.");
        }
        const teamIds = teamIdsByUser.get(raw.user_id) ?? [];
        teamIds.push(raw.team_id);
        teamIdsByUser.set(raw.user_id, teamIds);
      }
      const profileMap = new Map<string, { name: string; email: string; role: UserRole }>();
      for (const raw of profileResult.data ?? []) {
        if (!isRecord(raw) || typeof raw.user_id !== "string" || !isRole(raw.role)) {
          throw new Error("Un perfil del reporte tiene datos inválidos.");
        }
        profileMap.set(raw.user_id, {
          name: typeof raw.full_name === "string" ? raw.full_name : "",
          email: typeof raw.email === "string" ? raw.email : "",
          role: raw.role,
        });
      }

      const guideMap = new Map<string, Array<{ id: string; title: string; visibleToTeams: string[] }>>();
      for (const row of guideResult.data ?? []) {
        if (
          !isRecord(row) ||
          typeof row.id !== "string" ||
          typeof row.program_id !== "string" ||
          typeof row.title !== "string" ||
          row.is_published !== true ||
          !Array.isArray(row.visible_to_roles) ||
          !(role === "admin" || row.visible_to_roles.includes(role) ||
            (role === "coordinador" && row.visible_to_roles.includes("aplicador")))
        ) continue;
        const visibleToTeams = parseVisibleTeams(row.visible_to_teams);
        const programGuides = guideMap.get(String(row.program_id)) ?? [];
        programGuides.push({ id: row.id, title: row.title, visibleToTeams });
        guideMap.set(String(row.program_id), programGuides);
      }

      const progressMap = new Map<string, { percent: number; completed: boolean; updatedAt: string | null }>();
      for (const raw of progressResult.data ?? []) {
        if (
          !isRecord(raw) ||
          typeof raw.user_id !== "string" ||
          typeof raw.slide_id !== "string" ||
          typeof raw.program_id !== "string" ||
          typeof raw.percent !== "number" ||
          typeof raw.completed !== "boolean"
        ) {
          throw new Error("Un registro de avance tiene datos inválidos.");
        }
        progressMap.set(`${raw.user_id}:${raw.slide_id}`, {
          percent: Math.max(0, Math.min(100, raw.percent)),
          completed: raw.completed,
          updatedAt: typeof raw.updated_at === "string" ? raw.updated_at : null,
        });
      }
      const lastVisitByUser = new Map<string, string>();
      for (const raw of visitResult.data ?? []) {
        if (isRecord(raw) && typeof raw.user_id === "string" && typeof raw.last_at === "string") {
          lastVisitByUser.set(raw.user_id, raw.last_at);
        }
      }

      const recentAuditEntries: AuditEntry[] = [];
      for (const raw of auditResult.data ?? []) {
        if (
          !isRecord(raw) ||
          typeof raw.id !== "string" ||
          typeof raw.user_id !== "string" ||
          !isAuditEventType(raw.event_type) ||
          typeof raw.created_at !== "string"
        ) {
          throw new Error("Un evento de auditoría tiene datos inválidos.");
        }
        const profile = profileMap.get(raw.user_id);
        if (!profile) continue;
        recentAuditEntries.push({
          id: raw.id,
          eventType: raw.event_type,
          createdAt: raw.created_at,
          name: profile.name,
          email: profile.email,
        });
      }

      const reportRows: ReportEntry[] = [];
      for (const assignment of assignmentResult.data ?? []) {
        if (!isRecord(assignment) || typeof assignment.user_id !== "string" || typeof assignment.program_id !== "string") {
          throw new Error("Una asignación del reporte tiene datos inválidos.");
        }
        const profile = profileMap.get(assignment.user_id);
        const programName = programMap.get(assignment.program_id);
        if (!profile || !programName) continue;
        const userTeamIds = teamIdsByUser.get(assignment.user_id) ?? [];
        for (const guide of guideMap.get(assignment.program_id) ?? []) {
          const reportTeamIds: Array<string | null> = guide.visibleToTeams.length > 0
            ? userTeamIds.filter((teamId) => guide.visibleToTeams.includes(teamId))
            : userTeamIds;
          if (guide.visibleToTeams.length > 0 && reportTeamIds.length === 0) continue;
          if (reportTeamIds.length === 0) reportTeamIds.push(null);
          const progress = progressMap.get(`${assignment.user_id}:${guide.id}`);
          for (const teamId of reportTeamIds) {
            reportRows.push({
              userId: assignment.user_id,
              name: profile.name,
              email: profile.email,
              role: profile.role,
              programId: assignment.program_id,
              programName,
              teamId,
              teamName: teamId ? teamMap.get(teamId) ?? teamId : "Sin equipo",
              guideId: guide.id,
              guideTitle: guide.title,
              percent: progress?.percent ?? 0,
              completed: progress?.completed ?? false,
              updatedAt: progress?.updatedAt ?? lastVisitByUser.get(assignment.user_id) ?? null,
            });
          }
        }
      }
      setPrograms(programRows);
      setTeams(teamRows);
      setEntries(reportRows);
      setAuditEntries(recentAuditEntries);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar el seguimiento.");
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filterProgram && entry.programId !== filterProgram) return false;
      if (filterTeam && entry.teamId !== filterTeam) return false;
      if (filterStatus === "completed" && !entry.completed) return false;
      if (filterStatus === "in-progress" && (entry.completed || entry.percent <= 0)) return false;
      if (filterStatus === "not-started" && entry.percent > 0) return false;
      return !query || `${entry.name} ${entry.email} ${entry.teamName} ${entry.programName} ${entry.guideTitle}`.toLowerCase().includes(query);
    });
  }, [entries, filterProgram, filterStatus, filterTeam, search]);

  const downloadCsv = async () => {
    setError("");
    try {
      await recordAuditEvent("report_exported");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar la descarga del reporte.");
      return;
    }

    const headers = ["Nombre", "Correo", "Rol", "Equipo", "Aplicación", "Guía", "Avance (%)", "Estado", "Última actividad"];
    const lines = filtered.map((entry) => [
      entry.name,
      entry.email,
      entry.role,
      entry.teamName,
      entry.programName,
      entry.guideTitle,
      entry.percent,
      entry.completed ? "Completada" : entry.percent > 0 ? "En progreso" : "Sin iniciar",
      entry.updatedAt ? new Date(entry.updatedAt).toISOString() : "",
    ].map(csvCell).join(";"));
    const content = `\uFEFF${headers.map(csvCell).join(";")}\r\n${lines.join("\r\n")}`;
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `seguimiento-capacitacion-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <section className="admin-panel">
      <div className="admin-heading">
        <div>
          <h2>Seguimiento de capacitación</h2>
          <p>Consulta el avance por persona, equipo y guía. {role === "coordinador" ? "Solo aparecen personas de tus equipos." : "Vista de administrador."}</p>
        </div>
        <div className="admin-form-actions">
          <button type="button" className="btn" onClick={() => void load()} disabled={loading}>Actualizar</button>
          <button type="button" className="btn pri" onClick={downloadCsv} disabled={loading || filtered.length === 0}>Descargar CSV para Excel</button>
        </div>
      </div>

      {error && <p className="msg err" role="alert">{error}</p>}
      <div className="admin-filters">
        <label>Buscar<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre, correo o guía" /></label>
        <label>Equipo
          <select value={filterTeam} onChange={(event) => setFilterTeam(event.target.value)}>
            <option value="">Todos los equipos</option>
            {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>
        </label>
        <label>Aplicación
          <select value={filterProgram} onChange={(event) => setFilterProgram(event.target.value)}>
            <option value="">Todas</option>
            {programs.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}
          </select>
        </label>
        <label>Estado
          <select value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)}>
            <option value="all">Todos</option><option value="completed">Completada</option>
            <option value="in-progress">En progreso</option><option value="not-started">Sin iniciar</option>
          </select>
        </label>
      </div>
      {loading ? (
        <p className="hint">Cargando seguimiento…</p>
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Persona</th><th>Rol</th><th>Equipo</th><th>Aplicación</th><th>Guía</th><th>Avance</th><th>Estado</th><th>Última actividad</th></tr></thead>
              <tbody>
                {filtered.map((entry) => (
                  <tr key={`${entry.userId}:${entry.guideId}`}>
                    <td>{entry.name || "Sin nombre"}<small>{entry.email}</small></td>
                    <td>{entry.role}</td>
                    <td>{entry.teamName}</td>
                    <td>{entry.programName}</td>
                    <td>{entry.guideTitle}</td>
                    <td>{Math.round(entry.percent)}%</td>
                    <td>{entry.completed ? "Completada" : entry.percent > 0 ? "En progreso" : "Sin iniciar"}</td>
                    <td>{entry.updatedAt ? new Date(entry.updatedAt).toLocaleString() : "—"}</td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={8}>No hay registros con estos filtros.</td></tr>}
              </tbody>
            </table>
          </div>
          <section className="admin-panel">
            <div className="admin-heading">
              <div>
                <h3>Auditoría de sesiones y reportes</h3>
                <p>Últimos 200 eventos disponibles según tu rol. {role === "coordinador" ? "Solo se muestran personas de tus equipos." : "Vista de administrador."}</p>
              </div>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Persona</th><th>Evento</th><th>Fecha y hora</th></tr></thead>
                <tbody>
                  {auditEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td>{entry.name || "Sin nombre"}<small>{entry.email}</small></td>
                      <td>{auditEventLabels[entry.eventType]}</td>
                      <td>{new Date(entry.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {auditEntries.length === 0 && <tr><td colSpan={3}>Aún no hay eventos registrados.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </section>
  );
}
