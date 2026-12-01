import { useState, type FormEvent } from "react";
import { AuthError } from "./authTypes";
import { useAuth } from "./AuthContext";
import { CORPORATE_DOMAIN_HINT, validateEmailInput, validateLoginInput } from "./validation";

export function LoginPage() {
  const { signIn, resetPassword, isMock, authError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [view, setView] = useState<"login" | "reset">("login");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateLoginInput(email, password);
    if (validation) {
      setError(validation);
      return;
    }
    setError("");
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(e instanceof AuthError ? e.message : "No se pudo iniciar sesión. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  const requestReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const validation = validateEmailInput(email);
    if (validation) {
      setError(validation);
      return;
    }
    setBusy(true);
    try {
      await resetPassword(email);
      setNotice("Si la cuenta existe, recibirás un correo con las instrucciones para recuperar el acceso.");
    } catch (e) {
      setError(e instanceof AuthError ? e.message : "No se pudo solicitar la recuperación. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card fld" onSubmit={view === "login" ? submit : requestReset} noValidate>
        <div className="login-logo">
          <img src="/img/luker.png" alt="Fundación Luker" />
        </div>
        <h1>{view === "login" ? "Ingresa a tu centro de capacitación" : "Recupera tu contraseña"}</h1>
        <p className="lead">
          {view === "login"
            ? "Ingresa con la cuenta corporativa que te asignó el administrador. Tu avance se guardará automáticamente."
            : "Te enviaremos un enlace al correo asociado a tu cuenta."}
        </p>

        <label>
          Correo corporativo
          <input
            type="email"
            autoComplete="username"
            placeholder="tunombre@correo-corporativo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          {CORPORATE_DOMAIN_HINT && <small className="hint">{CORPORATE_DOMAIN_HINT}</small>}
        </label>

        {view === "login" && (
          <label>
            Contraseña
            <span className="pw-row">
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </span>
          </label>
        )}

        {authError && <p className="msg err" role="alert">{authError}</p>}
        {error && <p className="msg err" role="alert">{error}</p>}
        {notice && <p className="msg" role="status">{notice}</p>}
        <button type="submit" className="btn pri" disabled={busy}>
          {busy ? "Procesando…" : view === "login" ? "Ingresar" : "Enviar instrucciones"}
        </button>
        {view === "login" ? (
          <button type="button" className="link-button" onClick={() => { setView("reset"); setError(""); setNotice(""); }}>
            Olvidé mi contraseña
          </button>
        ) : (
          <button type="button" className="link-button" onClick={() => { setView("login"); setError(""); setNotice(""); }}>
            Volver al inicio de sesión
          </button>
        )}

        {isMock && view === "login" && (
          <p className="test-hint">
            <b>Modo de demostración local.</b> Usa las credenciales de prueba indicadas en el README. No uses cuentas ni datos
            reales. Este modo no se incluye en producción.
          </p>
        )}
        {isMock && view === "reset" && (
          <p className="test-hint">La recuperación por correo está disponible al configurar Supabase.</p>
        )}
      </form>
    </div>
  );
}

export function PasswordRecoveryPage() {
  const { updatePassword } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await updatePassword(password);
    } catch (e) {
      setError(e instanceof AuthError ? e.message : "No se pudo cambiar la contraseña. Solicita un nuevo enlace.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card fld" onSubmit={submit}>
        <h1>Define una nueva contraseña</h1>
        <label>
          Nueva contraseña
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        <label>
          Confirma la contraseña
          <input
            type="password"
            autoComplete="new-password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            required
          />
        </label>
        {error && <p className="msg err" role="alert">{error}</p>}
        <button className="btn pri" type="submit" disabled={busy}>
          {busy ? "Guardando…" : "Actualizar contraseña"}
        </button>
      </form>
    </div>
  );
}
