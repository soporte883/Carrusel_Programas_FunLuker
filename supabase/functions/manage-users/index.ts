import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type UserRole = "admin" | "aplicador" | "coordinador";

interface UserRequest {
  action: "create" | "update" | "reset_password";
  userId?: string;
  email?: string;
  fullName?: string;
  role?: UserRole;
  active?: boolean;
  programIds?: string[];
  coordinatorName?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isRole = (value: unknown): value is UserRole =>
  value === "admin" || value === "aplicador" || value === "coordinador";

const normalizePersonName = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .replace(/\s+/g, " ");

const coordinatorNameMatches = (reference: string, candidate: string): boolean => {
  const referenceTokens = normalizePersonName(reference).split(" ").filter(Boolean);
  const candidateTokens = new Set(normalizePersonName(candidate).split(" ").filter(Boolean));
  return referenceTokens.length > 0 && referenceTokens.every((token) => candidateTokens.has(token));
};

const json = (body: Record<string, unknown>, status: number, headers: HeadersInit) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...Object.fromEntries(new Headers(headers)), "Content-Type": "application/json" },
  });

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin") ?? "";
  const appBaseUrl = Deno.env.get("APP_BASE_URL") ?? "";
  const corsHeaders = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };

  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Método no permitido." }, 405, corsHeaders);

  try {
    if (!appBaseUrl || (origin && new URL(origin).origin !== new URL(appBaseUrl).origin)) {
      return json({ error: "Origen no autorizado." }, 403, corsHeaders);
    }

    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const allowedDomains = (Deno.env.get("CORPORATE_DOMAINS") ?? "")
      .split(",")
      .map((domain) => domain.trim().replace(/^@/, "").toLowerCase())
      .filter(Boolean);
    const requiredDomains = [
      "cpdcaldas.org",
      "fundacionluker.org.co",
      "funluker.org",
      "funluker.org.co",
      "gmail.com",
    ];
    if (!url || !anonKey || !serviceRoleKey || requiredDomains.some((domain) => !allowedDomains.includes(domain))) {
      return json({ error: "La función no tiene configuradas todas sus variables seguras." }, 500, corsHeaders);
    }

    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return json({ error: "Se requiere una sesión autenticada." }, 401, corsHeaders);
    }

    const callerClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const serviceClient = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const publicClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: callerData, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !callerData.user) {
      return json({ error: "La sesión no es válida o expiró." }, 401, corsHeaders);
    }
    const { data: callerProfile, error: profileError } = await serviceClient
      .from("profiles")
      .select("role, active")
      .eq("user_id", callerData.user.id)
      .maybeSingle();
    if (profileError) throw new Error("No se pudo validar el rol administrativo.");
    if (callerProfile?.role !== "admin" || callerProfile.active !== true) {
      return json({ error: "Solo un administrador activo puede gestionar cuentas." }, 403, corsHeaders);
    }

    const payload: unknown = await request.json();
    if (!isRecord(payload) || !["create", "update", "reset_password"].includes(String(payload.action))) {
      return json({ error: "La solicitud no tiene una acción válida." }, 400, corsHeaders);
    }
    const action = payload.action as UserRequest["action"];
    const programIds = payload.programIds;
    if (programIds !== undefined && (!Array.isArray(programIds) || programIds.some((id) => typeof id !== "string"))) {
      return json({ error: "La lista de aplicaciones no es válida." }, 400, corsHeaders);
    }
    const teamIds = payload.teamIds;
    if (teamIds !== undefined && (!Array.isArray(teamIds) || teamIds.some((id) => typeof id !== "string"))) {
      return json({ error: "La lista de equipos no es válida." }, 400, corsHeaders);
    }
    if (payload.coordinatorName !== undefined && typeof payload.coordinatorName !== "string") {
      return json({ error: "El nombre del coordinador asignado no es válido." }, 400, corsHeaders);
    }

    if (action === "create") {
      const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
      const fullName = typeof payload.fullName === "string" ? payload.fullName.trim() : "";
      const emailDomain = email.split("@").at(-1);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !emailDomain || !allowedDomains.includes(emailDomain)) {
        return json(
          { error: `Usa un correo de alguno de estos dominios: ${allowedDomains.map((domain) => `@${domain}`).join(" o ")}.` },
          400,
          corsHeaders,
        );
      }
      if (!fullName || !isRole(payload.role)) {
        return json({ error: "El nombre y un rol válido son obligatorios." }, 400, corsHeaders);
      }

      const { data: created, error: createError } = await serviceClient.auth.admin.createUser({
        email,
        password: `${crypto.randomUUID()}aA9!`,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (createError || !created.user) {
        return json({ error: "No se pudo crear la cuenta. Verifica si el correo ya está registrado." }, 400, corsHeaders);
      }

      const { error: accessError } = await callerClient.rpc("admin_set_user_access", {
        target_user_id: created.user.id,
        new_full_name: fullName,
        new_role: payload.role,
        new_active: true,
        assigned_program_ids: (programIds as string[] | undefined) ?? [],
        assigned_team_ids: (teamIds as string[] | undefined) ?? [],
      });
      if (accessError) {
        const { error: cleanupError } = await serviceClient.auth.admin.deleteUser(created.user.id);
        if (cleanupError) {
          console.error("New account cleanup failed after access assignment error", cleanupError);
          return json({ error: "La cuenta se creó, pero no se pudo asignar el acceso ni limpiar el registro. Contacta soporte." }, 500, corsHeaders);
        }
        return json({ error: "No se pudo asignar el rol y las aplicaciones; la creación se revirtió." }, 400, corsHeaders);
      }

      const coordinatorName = typeof payload.coordinatorName === "string" ? payload.coordinatorName.trim() : "";
      if (payload.role === "aplicador" && coordinatorName) {
        const rollback = async (message: string) => {
          const { error: cleanupError } = await serviceClient.auth.admin.deleteUser(created.user.id);
          if (cleanupError) {
            console.error("New account cleanup failed after coordinator link error", cleanupError);
            return json(
              { error: "La cuenta se creó, pero no se pudo asignar su coordinador ni limpiar el registro. Contacta soporte." },
              500,
              corsHeaders,
            );
          }
          return json({ error: message }, 400, corsHeaders);
        };
        const { data: coordinatorProfiles, error: coordinatorsError } = await serviceClient
          .from("profiles")
          .select("user_id, full_name")
          .eq("role", "coordinador")
          .eq("active", true);
        if (coordinatorsError) {
          return await rollback("No se pudieron verificar los coordinadores activos.");
        }
        const matches = (coordinatorProfiles ?? []).filter(
          (profile) => typeof profile.full_name === "string" && coordinatorNameMatches(coordinatorName, profile.full_name),
        );
        if (matches.length !== 1) {
          return await rollback(
            matches.length === 0
              ? "No se encontró una cuenta activa para el coordinador indicado en el Excel."
              : "El nombre del coordinador indicado coincide con varias cuentas activas.",
          );
        }

        const coordinatorUserId = matches[0].user_id;
        const [coordinatorTeams, applicatorTeams] = await Promise.all([
          serviceClient.from("team_memberships").select("team_id").eq("user_id", coordinatorUserId),
          serviceClient.from("team_memberships").select("team_id").eq("user_id", created.user.id),
        ]);
        if (coordinatorTeams.error || applicatorTeams.error) {
          return await rollback("No se pudieron verificar los equipos del coordinador y del aplicador.");
        }
        const coordinatorTeamIds = new Set((coordinatorTeams.data ?? []).map((membership) => membership.team_id));
        if (!(applicatorTeams.data ?? []).some((membership) => coordinatorTeamIds.has(membership.team_id))) {
          return await rollback("El aplicador y su coordinador deben pertenecer al mismo equipo.");
        }

        const { error: linkError } = await serviceClient.from("coordinator_applicator_assignments").insert({
          coordinator_user_id: coordinatorUserId,
          applicator_user_id: created.user.id,
          assigned_by: callerData.user.id,
        });
        if (linkError) return await rollback("No se pudo guardar la asignación del aplicador a su coordinador.");
      }

      const { error: resetError } = await publicClient.auth.resetPasswordForEmail(email, { redirectTo: appBaseUrl });
      return json(
        {
          userId: created.user.id,
          passwordResetSent: !resetError,
          message: resetError
            ? "La cuenta se creó, pero no se pudo enviar el enlace para definir contraseña."
            : "Cuenta creada y enlace para definir contraseña enviado.",
        },
        200,
        corsHeaders,
      );
    }

    const userId = typeof payload.userId === "string" ? payload.userId : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
      return json({ error: "El identificador del usuario no es válido." }, 400, corsHeaders);
    }

    if (action === "reset_password") {
      const { data: profile, error: targetError } = await serviceClient
        .from("profiles")
        .select("email")
        .eq("user_id", userId)
        .maybeSingle();
      if (targetError || !profile?.email) {
        return json({ error: "No se encontró el correo de esa cuenta." }, 404, corsHeaders);
      }
      const { error: resetError } = await publicClient.auth.resetPasswordForEmail(profile.email, {
        redirectTo: appBaseUrl,
      });
      if (resetError) return json({ error: "No se pudo enviar el enlace de recuperación." }, 502, corsHeaders);
      return json({ message: "Enlace de recuperación enviado." }, 200, corsHeaders);
    }

    const fullName = typeof payload.fullName === "string" ? payload.fullName.trim() : "";
    if (!fullName || !isRole(payload.role) || typeof payload.active !== "boolean") {
      return json({ error: "Nombre, rol y estado activo son obligatorios." }, 400, corsHeaders);
    }
    const { error: updateError } = await callerClient.rpc("admin_set_user_access", {
      target_user_id: userId,
      new_full_name: fullName,
      new_role: payload.role,
      new_active: payload.active,
      assigned_program_ids: (programIds as string[] | undefined) ?? [],
      assigned_team_ids: (teamIds as string[] | undefined) ?? [],
    });
    if (updateError) return json({ error: "No se pudieron guardar el rol, el estado y las aplicaciones asignadas." }, 400, corsHeaders);
    return json({ message: "Accesos actualizados." }, 200, corsHeaders);
  } catch (error) {
    console.error("manage-users request failed", error);
    return json({ error: error instanceof Error ? error.message : "Error interno al gestionar el usuario." }, 500, corsHeaders);
  }
});
