import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle as CheckCircleIcon } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { UsersThree as UsersThreeIcon } from "@phosphor-icons/react/dist/csr/UsersThree";
import { isSupabaseConfigured, requireSupabase } from "../../services/supabase";
import { showToast } from "../../components/ui/alerts";

interface Team {
  id: string;
  name: string;
}

interface TeamProgram {
  id: string;
  name: string;
}

interface TeamMember {
  userId: string;
  fullName: string;
  email: string;
  teamIds: string[];
  assignedToMe: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function TeamAssignments({ userId }: { userId: string }) {
  const [teams, setTeams] = useState<Team[]>([]);
  const [programs, setPrograms] = useState<TeamProgram[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [assigned, setAssigned] = useState<Set<string>>(new Set());
  const [showAssignedOnly, setShowAssignedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      setError("La asignación de rutas requiere conectar Supabase.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const client = requireSupabase();
      const [teamResult, membershipResult, profileResult, programResult, assignmentResult, coordinatorLinkResult] = await Promise.all([
        client.from("teams").select("id, name").order("name"),
        client.from("team_memberships").select("user_id, team_id"),
        client.from("profiles").select("user_id, full_name, email, role, active").eq("role", "aplicador").eq("active", true).order("full_name"),
        client.from("programs").select("id, name").eq("is_active", true).order("sort_order"),
        client.from("user_program_assignments").select("user_id, program_id"),
        client.from("coordinator_applicator_assignments").select("applicator_user_id").eq("coordinator_user_id", userId),
      ]);
      if (teamResult.error) throw new Error("No se pudieron cargar los equipos autorizados.");
      if (membershipResult.error) throw new Error("No se pudieron cargar las membresías de equipo.");
      if (profileResult.error) throw new Error("No se pudieron cargar los aplicadores de tus equipos.");
      if (programResult.error) throw new Error("No se pudieron cargar las rutas autorizadas.");
      if (assignmentResult.error) throw new Error("No se pudieron cargar las asignaciones actuales.");
      if (coordinatorLinkResult.error) throw new Error("No se pudieron cargar los aplicadores asignados a tu nombre.");

      const loadedTeams = (teamResult.data ?? []).map((row: unknown): Team => {
        if (!isRecord(row) || typeof row.id !== "string" || typeof row.name !== "string") {
          throw new Error("Un equipo tiene datos inválidos.");
        }
        return { id: row.id, name: row.name };
      });
      const loadedMemberships = (membershipResult.data ?? []).map((row: unknown) => {
        if (!isRecord(row) || typeof row.user_id !== "string" || typeof row.team_id !== "string") {
          throw new Error("Una membresía de equipo tiene datos inválidos.");
        }
        return { userId: row.user_id, teamId: row.team_id };
      });
      const ownTeamIds = new Set(loadedMemberships.filter((membership) => membership.userId === userId).map((membership) => membership.teamId));
      const teamIdsByUser = new Map<string, string[]>();
      for (const membership of loadedMemberships) {
        const ids = teamIdsByUser.get(membership.userId) ?? [];
        ids.push(membership.teamId);
        teamIdsByUser.set(membership.userId, ids);
      }
      const assignedApplicatorIds = new Set(
        (coordinatorLinkResult.data ?? []).map((row: unknown) => {
          if (!isRecord(row) || typeof row.applicator_user_id !== "string") {
            throw new Error("Una asignación de coordinador tiene datos inválidos.");
          }
          return row.applicator_user_id;
        }),
      );
      const loadedMembers = (profileResult.data ?? []).map((row: unknown): TeamMember => {
        if (!isRecord(row) || typeof row.user_id !== "string") {
          throw new Error("Un aplicador tiene datos inválidos.");
        }
        return {
          userId: row.user_id,
          fullName: typeof row.full_name === "string" ? row.full_name : "",
          email: typeof row.email === "string" ? row.email : "",
          teamIds: teamIdsByUser.get(row.user_id) ?? [],
          assignedToMe: assignedApplicatorIds.has(row.user_id),
        };
      }).filter((member) => member.teamIds.some((teamId) => ownTeamIds.has(teamId)));
      const loadedPrograms = (programResult.data ?? []).map((row: unknown): TeamProgram => {
        if (!isRecord(row) || typeof row.id !== "string" || typeof row.name !== "string") {
          throw new Error("Una aplicación tiene datos inválidos.");
        }
        return { id: row.id, name: row.name };
      });
      const loadedAssignments = new Set<string>();
      for (const row of assignmentResult.data ?? []) {
        if (isRecord(row) && typeof row.user_id === "string" && typeof row.program_id === "string") {
          loadedAssignments.add(`${row.user_id}:${row.program_id}`);
        }
      }

      setTeams(loadedTeams.filter((team) => ownTeamIds.has(team.id)));
      setMembers(loadedMembers);
      setPrograms(loadedPrograms);
      setAssigned(loadedAssignments);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron cargar las asignaciones.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const programsByTeam = useMemo(() => {
    return new Map(teams.map((team) => [team.id, programs]));
  }, [programs, teams]);

  const toggleAssignment = async (member: TeamMember, program: TeamProgram, shouldAssign: boolean) => {
    const key = `${member.userId}:${program.id}`;
    setSavingKey(key);
    setError("");
    setNotice("");
    try {
      const { error: rpcError } = await requireSupabase().rpc("coordinator_set_program_assignment", {
        target_user_id: member.userId,
        requested_program_id: program.id,
        should_assign: shouldAssign,
      });
      if (rpcError) throw new Error(rpcError.message || "No se pudo actualizar la ruta del aplicador.");
      setAssigned((current) => {
        const next = new Set(current);
        if (shouldAssign) next.add(key);
        else next.delete(key);
        return next;
      });
      setNotice(`Ruta ${shouldAssign ? "asignada a" : "retirada de"} ${member.fullName || member.email}.`);
      showToast(`Ruta ${shouldAssign ? "asignada" : "retirada"} correctamente.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar la ruta.");
    } finally {
      setSavingKey("");
    }
  };

  return (
    <section className="admin-panel">
      <div className="admin-heading">
        <div>
          <h2><UsersThreeIcon size={24} weight="duotone" aria-hidden="true" /> Mis equipos y rutas</h2>
          <p>Aquí ves a los aplicadores de tus equipos. Haz clic en «Asignar» para darles acceso a una ruta (SISPAR, ALMERA, Mesa). Si ya está asignada, aparece en azul.</p>
        </div>
        <button type="button" className="btn" onClick={() => void load()} disabled={loading}>Actualizar</button>
      </div>
      {error && <p className="msg err" role="alert">{error}</p>}
      {notice && <p className="msg" role="status">{notice}</p>}
      {!loading && teams.length > 0 && (
        <label className="admin-inline-check">
          <input
            type="checkbox"
            checked={showAssignedOnly}
            onChange={(event) => setShowAssignedOnly(event.target.checked)}
          />
          Mostrar solo mis aplicadores asignados ({members.filter((member) => member.assignedToMe).length})
        </label>
      )}
      {loading ? (
        <p className="hint" role="status">Cargando tus equipos…</p>
      ) : teams.length === 0 ? (
        <p className="hint">Aún no tienes equipos asignados. Pide al administrador que te asigne ATAL o ATM.</p>
      ) : (
        teams.map((team) => {
          const teamPrograms = programsByTeam.get(team.id) ?? [];
          const teamMembers = members.filter(
            (member) => member.teamIds.includes(team.id) && (!showAssignedOnly || member.assignedToMe),
          );
          return (
            <section className="team-assignment" key={team.id}>
              <h3>{team.name}</h3>
              {teamPrograms.length === 0 ? (
                <p className="hint">El administrador debe asignarte al menos una aplicación para que puedas gestionar sus rutas.</p>
              ) : teamMembers.length === 0 ? (
                <p className="hint">
                  {showAssignedOnly
                    ? "No hay aplicadores activos de este equipo asignados a tu nombre."
                    : "No hay aplicadores activos asignados a este equipo."}
                </p>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Aplicador</th>{teamPrograms.map((program) => <th key={program.id}>{program.name}</th>)}</tr></thead>
                    <tbody>
                      {teamMembers.map((member) => (
                        <tr key={member.userId}>
                          <td>
                            {member.fullName || "Sin nombre"}
                            <small>{member.email}</small>
                            {member.assignedToMe && <small>Asignado a ti en el Excel</small>}
                          </td>
                          {teamPrograms.map((program) => {
                            const key = `${member.userId}:${program.id}`;
                            const isAssigned = assigned.has(key);
                            return (
                              <td key={program.id}>
                                <button
                                  type="button"
                                  className={`btn ${isAssigned ? "pri" : ""}`}
                                  aria-pressed={isAssigned}
                                  disabled={savingKey !== ""}
                                  onClick={() => void toggleAssignment(member, program, !isAssigned)}
                                >
                                  <CheckCircleIcon size={18} weight={isAssigned ? "fill" : "regular"} aria-hidden="true" />
                                  {isAssigned ? "Asignada" : "Asignar"}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })
      )}
    </section>
  );
}