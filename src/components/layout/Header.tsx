import type { AuthUser } from "../../modules/auth/authTypes";
import type { Theme } from "../../types";
import { Moon as MoonIcon } from "@phosphor-icons/react/dist/csr/Moon";
import { ArrowLeft as ArrowLeftIcon } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { SignOut as SignOutIcon } from "@phosphor-icons/react/dist/csr/SignOut";
import { Sun as SunIcon } from "@phosphor-icons/react/dist/csr/Sun";
import { UsersThree as UsersThreeIcon } from "@phosphor-icons/react/dist/csr/UsersThree";

// 1. Agregamos 'currentSection' a las props
interface HeaderProps {
  theme: Theme;
  user: AuthUser | null;
  onToggleTheme: () => void;
  onHome: () => void;
  onSignOut: () => void;
  onAdmin: () => void;
  onTeams: () => void;
  onTracking: () => void;
  adminOpen: boolean;
  currentSection?: string; // <-- NUEVA PROP
}

export function Header({ 
  theme, 
  user, 
  onToggleTheme, 
  onHome, 
  onSignOut, 
  onAdmin, 
  onTeams, 
  onTracking, 
  adminOpen,
  currentSection // <-- LA RECIBIMOS
}: HeaderProps) {
  const roleLabel = user?.role === "admin" ? "Administrador" : user?.role === "coordinador" ? "Coordinador" : "Aplicador";
  
  // 2. Lógica para saber si mostramos el botón de volver
  const showBackButton = adminOpen || currentSection === "team-assignments" || currentSection === "tracking";

  return (
    <header className="top">
      <div>
        <button type="button" className="logo" onClick={onHome} aria-label="Inicio">
          <i>
            <img src="/img/luker.png" alt="Fundación Luker" />
          </i>
          <span>
            <b>Fundación Luker</b>
            <small>Centro de capacitación</small>
          </span>
        </button>
        <span className="sp" />
        {user && (
          <span className="who" title={user.email}>
            {user.fullName} · {roleLabel}
          </span>
        )}
        <button
          type="button"
          className="adb"
          onClick={onToggleTheme}
          aria-label="Cambiar tema"
          title="Cambiar tema"
        >
          {theme === "dark" ? <SunIcon size={18} aria-hidden="true" /> : <MoonIcon size={18} aria-hidden="true" />}
          <span className="lbl"> {theme === "dark" ? "Claro" : "Oscuro"}</span>
        </button>
        
        {/* 3. Mostramos el botón de volver si estamos en Admin, Equipos o Seguimiento */}
        {showBackButton && (
          <button
            type="button"
            className="adb"
            onClick={onHome}
            aria-label="Volver al portal"
          >
            <ArrowLeftIcon size={18} aria-hidden="true" />
            <span className="lbl-long">Volver al portal</span>
            <span className="lbl-short">Portal</span>
          </button>
        )}

        {/* Botones de administración o coordinación (ocultamos el de "Mis equipos" si ya estamos en "Volver") */}
        {user && !showBackButton && (
          user.role === "admin" ? (
            <button type="button" className="adb" onClick={onAdmin}>
              <UsersThreeIcon size={18} aria-hidden="true" />
              <span className="lbl-long">Administrar</span>
              <span className="lbl-short">Admin</span>
            </button>
          ) : user.role === "coordinador" ? (
            <>
              <button type="button" className="adb" onClick={onTeams}>
                <UsersThreeIcon size={18} aria-hidden="true" />
                <span className="lbl-long">Mis equipos</span><span className="lbl-short">Equipos</span>
              </button>
              <button type="button" className="adb" onClick={onTracking}>
                <span className="lbl-long">Seguimiento</span><span className="lbl-short">Avance</span>
              </button>
            </>
          ) : null
        )}

        {user && (
          <button type="button" className="adb" onClick={onSignOut} aria-label="Cerrar sesión">
            <SignOutIcon size={18} aria-hidden="true" />
            <span className="lbl-long">Cerrar sesión</span>
            <span className="lbl-short">Salir</span>
          </button>
        )}
      </div>
    </header>
  );
}