import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowsClockwise as ArrowsClockwiseIcon } from "@phosphor-icons/react/dist/csr/ArrowsClockwise";
import { PencilSimple as PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { Plus as PlusIcon } from "@phosphor-icons/react/dist/csr/Plus";
import type { UserRole } from "../auth/authTypes";
import { isLocalSupabase, isSupabaseConfigured, requireSupabase } from "../../services/supabase";
import { confirmAction, showToast } from "../../components/ui/alerts";
import { BulkUserImport, type BulkUserResult, type BulkUserRow } from "./BulkUserImport";

interface ProgramOption {
  id: string;
  name: string;
}

interface TeamOption {
  id: string;
  name: string;
}

interface ManagedProfile {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  programIds: string[];
  teamIds: string[];
}

interface ProfileForm {
  userId: string | null;
  email: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  programIds: string[];
  teamIds: string[];
  coordinatorName: string; // NUEVO: nombre del coordinador asignado
}

const emptyForm = (): ProfileForm => ({
  userId: null,
  email: "",
  fullName: "",
  role: "aplicador",
  active: true,
  programIds: [],
  teamIds: [],
  coordinatorName: "",
});

const isRole = (value: unknown): value is UserRole =>
  value === "admin" || value === "aplicador" || value === "coordinador";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function UserAccessManager() {
  const [profiles, setProfiles] = useState<ManagedProfile[]>([]);
  const [programs, setPrograms] = useState<ProgramOption[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      setError("La gestión de usuarios requiere conectar Supabase y desplegar la función segura manage-users.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const client = requireSupabase();
      const [profileResult, programResult, assignmentResult, teamResult, teamMembershipResult] = await Promise.all([
        client.from("profiles").select("user_id, email, full_name, role, active").order("full_name"),
        client.from("programs").select("id, name").eq("is_active", true).order("sort_order"),
        client.from("user_program_assignments").select("user_id, program_id"),
        client.from("teams").select("id, name").order("name"),
        client.from("team_memberships").select("user_id, team_id"),
      ]);
      if (profileResult.error) throw new Error("No se pudieron cargar las cuentas.");
      if (programResult.error) throw new Error("No se pudieron cargar las aplicaciones.");
      if (assignmentResult.error) throw new Error("No se pudieron cargar las asignaciones.");
      if (teamResult.error) throw new Error("No se pudieron cargar los equipos.");
      if (teamMembershipResult.error) throw new Error("No se pudieron cargar las membresías de equipo.");

      const availablePrograms = (programResult.data ?? []).map((row: unknown) => {
        if (typeof row !== "object" || row === null || !("id" in row) || !("name" in row)) {
          throw new Error("Supabase devolvió una aplicación con formato inválido.");
        }
        return { id: String(row.id), name: String(row.name) };
      });
      const programIdsByUser = new Map<string, string[]>();
      for (const row of assignmentResult.data ?? []) {
        const userId = String(row.user_id);
        const existing = programIdsByUser.get(userId) ?? [];
        existing.push(String(row.program_id));
        programIdsByUser.set(userId, existing);
      }
      const teamIdsByUser = new Map<string, string[]>();
      for (const row of teamMembershipResult.data ?? []) {
        const userId = String(row.user_id);
        const existing = teamIdsByUser.get(userId) ?? [];
        existing.push(String(row.team_id));
        teamIdsByUser.set(userId, existing);
      }
      const loadedProfiles = (profileResult.data ?? []).map((row: unknown): ManagedProfile => {
        if (
          !isRecord(row) ||
          !("user_id" in row) ||
          !("role" in row) ||
          !isRole(row.role) ||
          typeof row.active !== "boolean"
        ) {
          throw new Error("Supabase devolvió un perfil con formato inválido.");
        }
        return {
          userId: String(row.user_id),
          email: typeof row.email === "string" ? row.email : "",
          fullName: typeof row.full_name === "string" ? row.full_name : "",
          role: row.role,
          active: row.active === true,
          programIds: programIdsByUser.get(String(row.user_id)) ?? [],
          teamIds: teamIdsByUser.get(String(row.user_id)) ?? [],
        };
      });
      setPrograms(availablePrograms);
      setTeams((teamResult.data ?? []).map((row: unknown) => {
        if (!isRecord(row) || typeof row.id !== "string" || typeof row.name !== "string") {
          throw new Error("Supabase devolvió un equipo con formato inválido.");
        }
        return { id: row.id, name: row.name };
      }));
      setProfiles(loadedProfiles);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron cargar los datos de administración.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Coordinadores activos para el dropdown
  const coordinadoresActivos = useMemo(
    () => profiles.filter((p) => p.role === "coordinador" && p.active),
    [profiles]
  );

  const invokeManager = async (payload: Record<string, unknown>) => {
    const { data, error: invokeError } = await requireSupabase().functions.invoke("manage-users", { body: payload });
    if (invokeError) throw new Error(`No se pudo completar la operación: ${invokeError.message}`);
    if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
      throw new Error(data.error);
    }
    if (!data || typeof data !== "object") return null;
    return {
      message: "message" in data && typeof data.message === "string" ? data.message : undefined,
      passwordResetSent: "passwordResetSent" in data && typeof data.passwordResetSent === "boolean"
        ? data.passwordResetSent
        : undefined,
    };
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form) return;
    if (!form.fullName.trim()) {
      setError("Escribe el nombre completo.");
      return;
    }
    if (!form.userId && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError("Escribe un correo válido.");
      return;
    }
    const currentProfile = profiles.find((profile) => profile.userId === form.userId);
    if (currentProfile?.active && !form.active) {
      const confirmed = await confirmAction(
        "¿Desactivar esta cuenta?",
        "La persona perderá el acceso al portal hasta que un administrador la active de nuevo.",
        "Desactivar cuenta",
      );
      if (!confirmed) return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    let deliveryWarning = "";
    try {
      const result = await invokeManager(
        form.userId
          ? {
              action: "update",
              userId: form.userId,
              fullName: form.fullName.trim(),
              role: form.role,
              active: form.active,
              programIds: form.programIds,
              teamIds: form.teamIds,
            }
          : {
              action: "create",
              email: form.email.trim().toLowerCase(),
              fullName: form.fullName.trim(),
              role: form.role,
              programIds: form.programIds,
              teamIds: form.teamIds,
              coordinatorName: form.role === "aplicador" ? form.coordinatorName || undefined : undefined,
            },
      );
      setNotice(result?.message ?? "Se guardaron los cambios.");
      showToast(result?.message ?? (form.userId ? "Accesos actualizados." : "Cuenta creada."));
      if (form.userId === null && result?.passwordResetSent === false) {
        deliveryWarning = "La cuenta se creó, pero no se envió el correo. Usa «Restablecer contraseña» para reenviar el enlace.";
      }
      setForm(null);
      await load();
      if (deliveryWarning) setError(deliveryWarning);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar la cuenta.");
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (userId: string) => {
    const confirmed = await confirmAction(
      "¿Enviar recuperación de contraseña?",
      "Se enviará un enlace para que la persona cree una contraseña propia.",
      "Enviar enlace",
    );
    if (!confirmed) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await invokeManager({ action: "reset_password", userId });
      setNotice(result?.message ?? "Enlace de recuperación enviado.");
      showToast("Enlace de recuperación enviado.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo enviar la recuperación.");
    } finally {
      setBusy(false);
    }
  };

  const createBulkUsers = async (
    rows: BulkUserRow[],
    onProgress: (message: string) => void,
  ): Promise<BulkUserResult[] | null> => {
    const confirmed = await confirmAction(
      `¿Crear ${rows.length} cuentas?`,
      "Cada persona recibirá un correo para definir su contraseña. No cierres esta ventana hasta que termine el proceso.",
      "Crear cuentas",
    );
    if (!confirmed) return null;

    setBusy(true);
    setError("");
    setNotice("");
    const results: BulkUserResult[] = [];
    try {
      const creationOrder = [...rows].sort(
        (left, right) => Number(right.role === "coordinador") - Number(left.role === "coordinador"),
      );
      for (const [index, row] of creationOrder.entries()) {
        onProgress(`Procesando ${index + 1} de ${rows.length}: ${row.email}`);
        try {
          const result = await invokeManager({
            action: "create",
            email: row.email,
            fullName: row.fullName,
            role: row.role,
            programIds: row.programIds,
            teamIds: row.teamIds,
            coordinatorName: row.coordinatorName || undefined,
          });
          results.push({
            spreadsheetRow: row.spreadsheetRow,
            email: row.email,
            created: true,
            message: result?.message ?? (result?.passwordResetSent === false
              ? "Cuenta creada, pero no se envió el enlace para definir contraseña."
              : "Cuenta creada."),
          });
        } catch (cause) {
          results.push({
            spreadsheetRow: row.spreadsheetRow,
            email: row.email,
            created: false,
            message: cause instanceof Error ? cause.message : "Error al crear la cuenta.",
          });
        }
      }

      await load();
      const created = results.filter((result) => result.created).length;
      const failed = results.length - created;
      const summary = `${created} de ${results.length} cuentas creadas${failed ? `; ${failed} con error` : ""}.`;
      setNotice(summary);
      showToast(summary);
      return results;
    } finally {
      setBusy(false);
    }
  };

  const toggleProgram = (programId: string) => {
    if (!form) return;
    const selected = form.programIds.includes(programId);
    setForm({
      ...form,
      programIds: selected ? form.programIds.filter((id) => id !== programId) : [...form.programIds, programId],
    });
  };

  const toggleTeam = (teamId: string) => {
    if (!form) return;
    const selected = form.teamIds.includes(teamId);
    setForm({
      ...form,
      teamIds: selected ? form.teamIds.filter((id) => id !== teamId) : [...form.teamIds, teamId],
    });
  };

  const resumen = form ? (
    <div className="test-hint" style={{ background: "var(--brand-soft)", color: "var(--brand)", borderLeft: "3px solid var(--brand)" }}>
      <b>Resumen:</b> {form.fullName || "(Nombre)"} → {form.role} →{" "}
      {form.teamIds.length > 0 ? form.teamIds.map((id) => teams.find((t) => t.id === id)?.name ?? id).join(", ") : "Sin equipo"}{" "}
      {form.role === "aplicador" && form.coordinatorName && (
        <> → Coordinador: {form.coordinatorName}</>
      )}{" "}
      → Rutas: {form.programIds.length > 0 ? form.programIds.map((id) => programs.find((p) => p.id === id)?.name ?? id).join(", ") : "Ninguna"}
    </div>
  ) : null;

  return (
    <section className="admin-panel">
      <div className="admin-heading">
        <div>
          <h2>Usuarios y aplicaciones</h2>
          <p>Administra cuentas corporativas, roles y las rutas que puede ver cada persona.</p>
        </div>
        <div className="admin-form-actions">
          <button
            type="button"
            className="btn"
            onClick={() => { setShowBulkImport((visible) => !visible); setForm(null); setError(""); }}
            disabled={!isSupabaseConfigured || loading || busy}
          >
            Carga masiva XLSX
          </button>
          <button
            type="button"
            className="btn pri"
            onClick={() => { setError(""); setShowBulkImport(false); setForm(emptyForm()); }}
          >
            <PlusIcon size={18} aria-hidden="true" /> Crear usuario
          </button>
        </div>
      </div>

      {isSupabaseConfigured && isLocalSupabase && (
        <p className="test-hint" role="note">
          Estás en modo local: los enlaces de contraseña se guardan en{" "}
          <a href="http://127.0.0.1:54324" target="_blank" rel="noreferrer">Inbucket</a>, no llegan a la bandeja real.
          Para enviar correos reales debes configurar SMTP en el proyecto Supabase de producción.
        </p>
      )}
      {error && <p className="msg err" role="alert">{error}</p>}
      {notice && <p className="msg" role="status">{notice}</p>}
      {showBulkImport && isSupabaseConfigured && (
        <BulkUserImport
          teams={teams}
          programs={programs}
          existingEmails={profiles.map((profile) => profile.email)}
          existingCoordinators={profiles
            .filter((profile) => profile.role === "coordinador" && profile.active)
            .map((profile) => ({ fullName: profile.fullName }))}
          onCreateUsers={createBulkUsers}
        />
      )}
      {loading ? (
        <p className="hint">Cargando usuarios…</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Persona</th><th>Rol</th><th>Equipos</th><th>Rutas asignadas</th><th>Estado</th><th>Acciones</th></tr>
            </thead>
            <tbody>
              {profiles.map((profile) => (
                <tr key={profile.userId}>
                  <td>{profile.fullName || "Sin nombre"}<small>{profile.email || "Correo no disponible"}</small></td>
                  <td>{profile.role}</td>
                  <td>{profile.teamIds.map((id) => teams.find((team) => team.id === id)?.name ?? id).join(", ") || "Ninguno"}</td>
                  <td>{profile.programIds.map((id) => programs.find((program) => program.id === id)?.name ?? id).join(", ") || "Ninguna"}</td>
                  <td>{profile.active ? "Activa" : "Desactivada"}</td>
                  <td className="admin-actions">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setError("");
                        setForm({
                          userId: profile.userId,
                          email: profile.email,
                          fullName: profile.fullName,
                          role: profile.role,
                          active: profile.active,
                          programIds: profile.programIds,
                          teamIds: profile.teamIds,
                          coordinatorName: "",
                        });
                      }}
                    >
                      <PencilSimpleIcon size={17} aria-hidden="true" /> Editar
                    </button>
                    <button type="button" className="btn" disabled={busy || !profile.email} onClick={() => void resetPassword(profile.userId)}>
                      <ArrowsClockwiseIcon size={17} aria-hidden="true" />
                      Restablecer contraseña
                    </button>
                  </td>
                </tr>
              ))}
              {profiles.length === 0 && <tr><td colSpan={6}>Aún no hay perfiles para mostrar.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <div className="admin-form-wrap">
          <form className="admin-form fld" onSubmit={(event) => void save(event)}>
            <h3>{form.userId ? "Editar cuenta" : "Crear cuenta"}</h3>
            {!form.userId && <p className="hint">La persona recibirá un enlace para crear su propia contraseña. No uses la cédula como contraseña.</p>}
            <label>
              Nombre completo
              <input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required />
            </label>
            <label>
              Correo autorizado
              <input
                type="email"
                value={form.email}
                disabled={form.userId !== null}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                required
              />
            </label>
            <label>
              Rol
              <select value={form.role} onChange={(event) => {
                if (isRole(event.target.value)) setForm({ ...form, role: event.target.value, coordinatorName: "" });
              }}>
                <option value="aplicador">Aplicador</option>
                <option value="coordinador">Coordinador</option>
                <option value="admin">Administrador</option>
              </select>
            </label>

            {form.role === "aplicador" && (
              <label>
                Coordinador asignado
                <select
                  value={form.coordinatorName}
                  onChange={(event) => setForm({ ...form, coordinatorName: event.target.value })}
                >
                  <option value="">— Sin asignar —</option>
                  {coordinadoresActivos.map((c) => (
                    <option key={c.userId} value={c.fullName}>{c.fullName}</option>
                  ))}
                </select>
                <small>Opcional. Si lo asignas, el coordinador podrá ver a este aplicador en su panel.</small>
              </label>
            )}

            {form.userId && (
              <label className="admin-inline-check">
                <input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />
                Cuenta activa
              </label>
            )}
            <fieldset>
              <legend>Equipos a cargo</legend>
              {teams.map((team) => (
                <label key={team.id} className="admin-inline-check">
                  <input type="checkbox" checked={form.teamIds.includes(team.id)} onChange={() => toggleTeam(team.id)} />
                  {team.name}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Rutas y programas asignados</legend>
              {programs.map((program) => (
                <label key={program.id} className="admin-inline-check">
                  <input type="checkbox" checked={form.programIds.includes(program.id)} onChange={() => toggleProgram(program.id)} />
                  {program.name}
                </label>
              ))}
            </fieldset>
            {resumen}
            <div className="admin-form-actions">
              <button type="button" className="btn" onClick={() => setForm(null)} disabled={busy}>Cancelar</button>
              <button type="submit" className="btn pri" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}