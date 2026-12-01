import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { authService } from "./authService";
import type { AuthUser } from "./authTypes";

interface AuthContextValue {
  user: AuthUser | null;
  /** `true` mientras se restaura la sesión guardada al abrir la página. */
  loading: boolean;
  authError: string | null;
  passwordRecovery: boolean;
  isMock: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  useEffect(() => {
    let active = true;
    let unsubscribe: () => void = () => {};
    try {
      unsubscribe = authService.onPasswordRecovery(() => {
        if (active) setPasswordRecovery(true);
      });
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "No se pudo inicializar la autenticación.");
    }
    authService
      .restoreSession()
      .then((restored) => {
        if (active) setUser(restored);
      })
      .catch((error: unknown) => {
        if (active) {
          setUser(null);
          setAuthError(error instanceof Error ? error.message : "No se pudo restaurar la sesión.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    setUser(await authService.signIn(email, password));
    setAuthError(null);
  }, []);

  const signOut = useCallback(async () => {
    await authService.signOut();
    setUser(null);
    setAuthError(null);
  }, []);

  const resetPassword = useCallback((email: string) => authService.resetPassword(email), []);

  const updatePassword = useCallback(async (password: string) => {
    await authService.updatePassword(password);
    setPasswordRecovery(false);
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      authError,
      passwordRecovery,
      isMock: authService.isMock,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
    }),
    [user, loading, authError, passwordRecovery, signIn, signOut, resetPassword, updatePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth debe usarse dentro de <AuthProvider>.");
  return context;
}
