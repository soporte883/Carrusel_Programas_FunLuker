import { AuthError, type AuthService, type AuthUser } from "./authTypes";
import { MOCK_RESPONSIBLES, type MockResponsible } from "./mockResponsibles";
import { normalizeEmail } from "./validation";

const SESSION_KEY = "plataforma-formacion:session:v1";

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const toUser = (r: MockResponsible): AuthUser => ({
  id: r.id,
  fullName: r.fullName,
  email: r.email,
  role: r.role,
  teamIds: r.teamIds,
});

function readSessionId(): string | null {
  try {
    return window.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function writeSessionId(id: string | null): void {
  try {
    if (id) window.localStorage.setItem(SESSION_KEY, id);
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Sin almacenamiento disponible: la sesión dura solo mientras la pestaña esté abierta.
  }
}

export const mockAuthService: AuthService = {
  isMock: true,

  async restoreSession() {
    const id = readSessionId();
    const found = id ? MOCK_RESPONSIBLES.find((r) => r.id === id) : undefined;
    return found ? toUser(found) : null;
  },

  async signIn(email, password) {
    await delay(400);
    const mail = normalizeEmail(email);
    const found = MOCK_RESPONSIBLES.find((r) => r.email === mail && r.password === password);
    if (!found) throw new AuthError("Correo o contraseña incorrectos, o la cuenta no está registrada.");
    writeSessionId(found.id);
    return toUser(found);
  },

  async signOut() {
    writeSessionId(null);
  },

  async resetPassword() {
    throw new AuthError("La recuperación de contraseña requiere configurar Supabase.");
  },

  async updatePassword() {
    throw new AuthError("El cambio de contraseña requiere configurar Supabase.");
  },

  onPasswordRecovery() {
    return () => undefined;
  },
};
