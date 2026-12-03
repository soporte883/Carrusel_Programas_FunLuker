const DEFAULT_CORPORATE_DOMAINS = [
  "cpdcaldas.org",
  "fundacionluker.org.co",
  "funluker.org",
  "funluker.org.co",
  "gmail.com",
];

export const CORPORATE_DOMAINS = (import.meta.env.VITE_ALLOWED_DOMAINS ?? "")
  .split(",")
  .map((domain) => domain.trim().replace(/^@/, "").toLowerCase())
  .filter(Boolean);
if (CORPORATE_DOMAINS.length === 0) CORPORATE_DOMAINS.push(...DEFAULT_CORPORATE_DOMAINS);

export const CORPORATE_DOMAIN_HINT = CORPORATE_DOMAINS.length
  ? `Dominios permitidos: ${CORPORATE_DOMAINS.map((domain) => `@${domain}`).join(" o ")}`
  : "";

export const normalizeEmail = (value: string): string => value.trim().toLowerCase();

export function validateEmailInput(email: string): string | null {
  const mail = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return "Escribe un correo válido.";
  if (!CORPORATE_DOMAINS.some((domain) => mail.endsWith(`@${domain}`))) {
    return `Usa un correo de alguno de estos dominios: ${CORPORATE_DOMAINS.map((domain) => `@${domain}`).join(" o ")}.`;
  }
  return null;
}

/** Devuelve un mensaje de error o `null` si los datos tienen un formato válido. */
export function validateLoginInput(email: string, password: string): string | null {
  const emailError = validateEmailInput(email);
  if (emailError) return emailError;
  if (!password) return "Escribe tu contraseña.";
  return null;
}
