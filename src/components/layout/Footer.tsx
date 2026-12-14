import { authService } from "../../modules/auth/authService";
import { isSupabaseConfigured } from "../../services/supabase";

export function Footer() {
  return (
    <p className="foot">
      Fundación Luker · Centro de capacitación · Material de uso interno
      <br />
      {authService.isMock
        ? "Demostración local · no usar con cuentas reales"
        : isSupabaseConfigured
          ? "Configuración de Supabase detectada"
          : "Supabase no está configurado"}
    </p>
  );
}
