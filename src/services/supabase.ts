import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? "";

const PLACEHOLDER_MARKER = "TU-PROYECTO";

export const isLocalSupabase =
  /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:[/?#]|$)/i.test(supabaseUrl);

/**
 * Indica si las variables de entorno están definidas con valores reales.
 * Mientras sea `false`, la aplicación funciona con datos de prueba.
 */
export const isSupabaseConfigured: boolean =
  /^https?:\/\//.test(supabaseUrl) &&
  !supabaseUrl.includes(PLACEHOLDER_MARKER) &&
  supabaseAnonKey !== "";

/** Cliente de Supabase, o `null` si falta configurar `.env`. */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

/** Devuelve el cliente o lanza un error claro si Supabase no está configurado. */
export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      "Supabase no está configurado. Define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el archivo .env.",
    );
  }
  return supabase;
}
