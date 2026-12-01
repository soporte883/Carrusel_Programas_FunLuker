export type UserRole = "admin" | "aplicador" | "coordinador";

/** Persona autenticada. */
export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  teamIds: string[];
}

/** Error con un mensaje apto para mostrar a la persona. */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * Contrato común para el servicio real y la demostración local.
 */
export interface AuthService {
  /** `true` mientras se use el servicio de demostración local. */
  readonly isMock: boolean;
  restoreSession(): Promise<AuthUser | null>;
  signIn(email: string, password: string): Promise<AuthUser>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  onPasswordRecovery(callback: () => void): () => void;
}
