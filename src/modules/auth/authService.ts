import type { AuthService } from "./authTypes";
import { supabaseAuthService } from "./supabaseAuthService";
import { isSupabaseConfigured } from "../../services/supabase";

const useDemo = import.meta.env.DEV && !isSupabaseConfigured;
const getService = async (): Promise<AuthService> => {
  if (!useDemo) return supabaseAuthService;
  return (await import("./mockAuthService")).mockAuthService;
};

/** La demostración solo se carga durante desarrollo local, nunca en un build de producción. */
export const authService: AuthService = {
  isMock: useDemo,
  async restoreSession() {
    return (await getService()).restoreSession();
  },
  async signIn(email, password) {
    return (await getService()).signIn(email, password);
  },
  async signOut() {
    return (await getService()).signOut();
  },
  async resetPassword(email) {
    return (await getService()).resetPassword(email);
  },
  async updatePassword(password) {
    return (await getService()).updatePassword(password);
  },
  onPasswordRecovery(callback) {
    if (useDemo) return () => undefined;
    return supabaseAuthService.onPasswordRecovery(callback);
  },
};
