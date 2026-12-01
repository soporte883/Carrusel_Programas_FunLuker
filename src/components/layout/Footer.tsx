import { authService } from "../../modules/auth/authService";

export function Footer() {
  return (
    <p className="foot">
      Fundación Luker · Centro de capacitación · Material de uso interno
      <br />
      {authService.isMock ? "Demostración local · no usar con cuentas reales" : "Acceso con Supabase · catálogo y avance aún locales"}
    </p>
  );
}
