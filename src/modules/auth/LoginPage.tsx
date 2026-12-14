import { useState, type FormEvent } from "react";
import Swal from "sweetalert2";
import { AuthError } from "./authTypes";
import { useAuth } from "./AuthContext";
import { CORPORATE_DOMAIN_HINT, validateEmailInput, validateLoginInput } from "./validation";
import { isLocalSupabase } from "../../services/supabase";

function AuthBrand() {
  return (
    <div className="auth-brand">
      <div className="login-logo">
        <img src="/img/luker.png" alt="Fundación Luker" />
      </div>
      <div className="auth-brand-copy">
        <strong>Fundación Luker</strong>
        <span>Centro de capacitación</span>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { signIn, resetPassword, isMock, authError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [view, setView] = useState<"login" | "reset">("login");
  const [error, setError] = useState("");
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
      const msg = e instanceof AuthError ? e.message : "No se pudo iniciar sesión. Intenta de nuevo.";
      setError(msg);
      Swal.fire({ icon: "error", title: "Error al ingresar", text: msg, confirmButtonColor: "#d97706" });
    } finally {
      setBusy(false);
    }
  };

  const requestReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const validation = validateEmailInput(email);
    if (validation) {
      setError(validation);
      return;
    }
    setBusy(true);
    try {
      await resetPassword(email);
      
      // Alerta bonita de éxito al enviar el correo
      Swal.fire({
        icon: "success",
        title: "Correo enviado",
        text: "Si la cuenta existe, recibirás un enlace para recuperar el acceso al Centro de capacitación de Fundación Luker.",
        confirmButtonColor: "#d97706",
        confirmButtonText: "Entendido"
      });
      
      setView("login");
      setEmail("");
    } catch (e) {
      const msg = e instanceof AuthError ? e.message : "No se pudo solicitar la recuperación. Intenta de nuevo.";
      setError(msg);
      Swal.fire({ icon: "error", title: "Error", text: msg, confirmButtonColor: "#d97706" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card fld" onSubmit={view === "login" ? submit : requestReset} noValidate>
        <AuthBrand />
        <h1>{view === "login" ? "Ingresa al Centro de capacitación" : "Recupera el acceso al Centro de capacitación"}</h1>
        <p className="lead">
          {view === "login"
            ? "Ingresa con la cuenta corporativa que te asignó el administrador. Tu avance se guardará automáticamente."
            : "Te enviaremos un enlace para cambiar la contraseña de tu cuenta de Fundación Luker."}
        </p>
        {view === "reset" && isLocalSupabase && (
          <p className="test-hint" role="note">
            Estás en modo local: revisa el mensaje en{" "}
            <a href="http://127.0.0.1:54324" target="_blank" rel="noreferrer">Inbucket</a>.
            No se enviará a la bandeja real hasta configurar SMTP en producción.
          </p>
        )}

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
        <button type="submit" className="btn pri" disabled={busy}>
          {busy ? "Procesando…" : view === "login" ? "Ingresar" : "Enviar instrucciones"}
        </button>
        {view === "login" ? (
          <button type="button" className="link-button" onClick={() => { setView("reset"); setError(""); }}>
            Olvidé mi contraseña
          </button>
        ) : (
          <button type="button" className="link-button" onClick={() => { setView("login"); setError(""); }}>
            Volver al inicio de sesión
          </button>
        )}

        {isMock && view === "login" && (
          <p className="test-hint">
            <b>Modo de demostración local.</b> Usa las credenciales de prueba indicadas en el README.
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
    
    // Validación con SweetAlert si hay errores
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      Swal.fire({ icon: "warning", title: "Contraseña muy corta", text: "La contraseña debe tener al menos 8 caracteres.", confirmButtonColor: "#d97706" });
      return;
    }
    if (password !== confirmation) {
      setError("Las contraseñas no coinciden.");
      Swal.fire({ icon: "warning", title: "Error", text: "Las contraseñas no coinciden.", confirmButtonColor: "#d97706" });
      return;
    }
    
    setError("");
    setBusy(true);
    try {
      await updatePassword(password);
      
      // Alerta de éxito y redirección automática
      Swal.fire({
        icon: "success",
        title: "¡Contraseña actualizada!",
        text: "La contraseña de tu cuenta del Centro de capacitación de Fundación Luker ya se actualizó. Al continuar volverás al inicio de sesión.",
        confirmButtonColor: "#d97706",
        confirmButtonText: "Ir al inicio de sesión",
        allowOutsideClick: false
      }).then((result) => {
        if (result.isConfirmed) {
          window.location.href = "/"; // Te manda al inicio de sesión
        }
      });

    } catch (e) {
      const msg = e instanceof AuthError ? e.message : "No se pudo cambiar la contraseña. Solicita un nuevo enlace.";
      setError(msg);
      Swal.fire({ icon: "error", title: "Error", text: msg, confirmButtonColor: "#d97706" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card fld" onSubmit={submit}>
        <AuthBrand />
        <h1>Define una nueva contraseña</h1>
        <p className="lead">Estás actualizando el acceso al Centro de capacitación de Fundación Luker. Elige una contraseña segura que no hayas usado antes.</p>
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