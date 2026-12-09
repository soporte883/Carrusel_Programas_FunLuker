import type { AuthService, AuthUser, UserRole } from "./authTypes";
import { requireSupabase } from "../../services/supabase";
import { normalizeEmail } from "./validation";
import { AuthError as AuthenticationError } from "./authTypes";
import { recordAuditEvent } from "../audit/auditService";

const isUserRole = (role: unknown): role is UserRole =>
  role === "admin" || role === "aplicador" || role === "coordinador";

async function loadProfile(userId: string, email: string): Promise<AuthUser> {
  const client = requireSupabase();
  const { data, error } = await client
    .from("profiles")
    .select("full_name, role, active")
    .eq("user_id", userId)
    .single();

  if (error || !data || !isUserRole(data.role)) {
    throw new AuthenticationError(
      "No se pudo cargar tu perfil y rol. Pide al administrador que verifique tu cuenta y ejecute la configuración de Supabase.",
    );
  }
  if (!data.active) {
    throw new AuthenticationError("Tu cuenta está desactivada. Contacta al administrador.");
  }

  let teamIds: string[] = [];
  if (data.role !== "admin") {
    const { data: memberships, error: membershipsError } = await client
      .from("team_memberships")
      .select("team_id")
      .eq("user_id", userId);
    if (membershipsError || !Array.isArray(memberships) || memberships.some((membership) => typeof membership.team_id !== "string")) {
      throw new AuthenticationError("No se pudieron cargar tus equipos. Contacta al administrador.");
    }
    teamIds = memberships.map((membership) => membership.team_id);
  }

  return {
    id: userId,
    email,
    fullName: data.full_name?.trim() || email.split("@")[0],
    role: data.role,
    teamIds,
  };
}

async function recordVisit(userId: string, email: string): Promise<void> {
  const { error } = await requireSupabase()
    .from("visits")
    .upsert(
      { user_id: userId, email, last_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
  if (error) throw new AuthenticationError("No se pudo registrar el ingreso. Intenta de nuevo o contacta al administrador.");
}

export const supabaseAuthService: AuthService = {
  isMock: false,

  async restoreSession() {
    const { data, error } = await requireSupabase().auth.getSession();
    if (error) throw new AuthenticationError("No se pudo restaurar la sesión. Intenta iniciar sesión de nuevo.");
    if (!data.session?.user.email) return null;
    const user = await loadProfile(data.session.user.id, data.session.user.email);
    await recordAuditEvent("session_resumed");
    await recordVisit(user.id, user.email);
    return user;
  },

  async signIn(email, password) {
    const { data, error } = await requireSupabase().auth.signInWithPassword({
      email: normalizeEmail(email),
      password,
    });
    if (error || !data.user?.email) {
      throw new AuthenticationError("Correo o contraseña incorrectos, o la cuenta no está activa.");
    }
    const user = await loadProfile(data.user.id, data.user.email);
    await recordAuditEvent("session_started");
    await recordVisit(user.id, user.email);
    return user;
  },

  async signOut() {
    await recordAuditEvent("session_ended");
    const { error } = await requireSupabase().auth.signOut();
    if (error) throw new AuthenticationError("No se pudo cerrar la sesión. Intenta de nuevo.");
  },

  async resetPassword(email) {
    // CAMBIO CLAVE: redirigir a /update-password
    const { error } = await requireSupabase().auth.resetPasswordForEmail(normalizeEmail(email), {
      redirectTo: `${window.location.origin}/update-password`,
    });
    if (error) throw new AuthenticationError("No se pudo enviar el correo de recuperación. Intenta de nuevo.");
  },

  async updatePassword(password) {
    const { error } = await requireSupabase().auth.updateUser({ password });
    if (error) throw new AuthenticationError("No se pudo actualizar la contraseña. Intenta de nuevo.");
  },

  onPasswordRecovery(callback) {
    const { data } = requireSupabase().auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") callback();
    });
    return () => data.subscription.unsubscribe();
  },
};