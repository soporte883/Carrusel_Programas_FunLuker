export interface MockResponsible {
  id: string;
  fullName: string;
  email: string;
  password: string;
  role: "aplicador" | "coordinador" | "admin";
  teamIds: string[];
}

/**
 * Cuentas ficticias para desarrollo local únicamente. Nunca usar estas credenciales en producción.
 */
export const MOCK_RESPONSIBLES: readonly MockResponsible[] = [
  { id: "mock-1", fullName: "Aplicador de prueba", email: "aplicador.prueba@fundacionluker.org.co", password: "Demo-1234!", role: "aplicador", teamIds: ["atal"] },
  { id: "mock-2", fullName: "Coordinador de prueba", email: "coordinador.prueba@fundacionluker.org.co", password: "Demo-1234!", role: "coordinador", teamIds: ["atm"] },
  { id: "mock-3", fullName: "Administrador de prueba", email: "admin.prueba@fundacionluker.org.co", password: "Demo-1234!", role: "admin", teamIds: [] },
];
