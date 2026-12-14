export interface ImportTeamOption {
  id: string;
  name: string;
}

export interface ImportProgramOption {
  id: string;
  name: string;
}

export interface ImportCoordinatorOption {
  fullName: string;
}

export type BulkRole = "aplicador" | "coordinador";

export interface BulkUserRow {
  spreadsheetRow: number;
  fullName: string;
  email: string;
  role: BulkRole;
  coordinatorName: string;
  teamIds: string[];
  programIds: string[];
  teamName: string;
  programNames: string[];
  errors: string[];
}

export type SpreadsheetCell = string | number | boolean | Date | null;
export type SpreadsheetRow = SpreadsheetCell[];
export const MAX_BULK_USER_ROWS = 100;

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function cellText(value: SpreadsheetCell | undefined): string {
  if (value === null || value === undefined) return "";
  return value instanceof Date ? value.toISOString() : String(value).trim();
}

function fieldIndex(headers: string[], aliases: string[]): number {
  return headers.findIndex((header) => aliases.includes(header));
}

function teamIdFor(value: string, teams: ImportTeamOption[]): string | null {
  const key = normalize(value);
  const team = teams.find((item) => normalize(item.id) === key || normalize(item.name) === key);
  if (team) return team.id;
  if (key === "lenguaje" || key === "atal lenguaje") return teams.find((item) => item.id === "atal")?.id ?? null;
  if (key === "matematicas" || key === "atm matematicas") return teams.find((item) => item.id === "atm")?.id ?? null;
  return null;
}

function programIdFor(value: string, programs: ImportProgramOption[]): string | null {
  const key = normalize(value);
  const program = programs.find((item) => normalize(item.id) === key || normalize(item.name) === key);
  if (program) return program.id;
  if (key === "alen") return programs.find((item) => item.id === "almera")?.id ?? null;
  if (["prest", "primero", "remediacion m", "remediacion l", "kalulu"].includes(key)) {
    return programs.find((item) => item.id === "almera")?.id ?? null;
  }
  if (["mesa de ayuda", "mesa de ayudas", "mesa de servicio"].includes(key)) {
    return programs.find((item) => item.id === "mesa")?.id ?? null;
  }
  return null;
}

function parseRole(value: string): BulkRole | null {
  const key = normalize(value);
  if (key === "aplicador" || key === "asesor" || key === "tutor") return "aplicador";
  if (key === "coordinador") return "coordinador";
  return null;
}

function normalizePersonName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function coordinatorNameMatches(reference: string, candidate: string): boolean {
  const referenceTokens = normalizePersonName(reference).split(" ").filter(Boolean);
  const candidateTokens = new Set(normalizePersonName(candidate).split(" ").filter(Boolean));
  return referenceTokens.length > 0 && referenceTokens.every((token) => candidateTokens.has(token));
}

export function parseBulkUserRows(
  input: SpreadsheetRow[],
  teams: ImportTeamOption[],
  programs: ImportProgramOption[],
  existingEmails: string[],
  validateEmail: (email: string) => string | null,
  existingCoordinators: ImportCoordinatorOption[] = [],
): BulkUserRow[] {
  const headerRow = input[0] ?? [];
  const headers = headerRow.map((value) => normalize(cellText(value)));
  const columns = {
    fullName: fieldIndex(headers, ["nombre", "nombre completo", "nombre_completo", "full name", "name"]),
    email: fieldIndex(headers, ["correo", "correo electronico", "email", "e mail"]),
    role: fieldIndex(headers, ["rol", "role", "perfil"]),
    team: fieldIndex(headers, ["equipo", "team", "programa"]),
    programs: fieldIndex(headers, ["programas", "aplicacion", "aplicaciones", "subprograma", "program", "programs"]),
    retirement: fieldIndex(headers, ["fecha retiro", "fecha_retiro", "fecha retiro"]),
    coordinator: fieldIndex(headers, ["coordinador_aplicacion", "coordinador aplicacion", "coordinador asignado"]),
  };
  const missing = Object.entries(columns)
    .filter(([field, index]) => ["fullName", "email", "role", "team"].includes(field) && index < 0)
    .map(([field]) => field);
  if (missing.length > 0) {
    throw new Error(`Faltan columnas requeridas: ${missing.join(", ")}. Usa la plantilla descargable.`);
  }

  const populatedRows = input
    .slice(1)
    .map((values, index) => ({ values, spreadsheetRow: index + 2 }))
    .filter(({ values }) => values.some((value) => cellText(value) !== ""));
  if (populatedRows.length === 0) throw new Error("El archivo no contiene usuarios debajo de los encabezados.");
  if (populatedRows.length > MAX_BULK_USER_ROWS) {
    throw new Error(`El archivo supera el límite de ${MAX_BULK_USER_ROWS} usuarios por carga. Divide la lista en varios archivos.`);
  }

  const seenEmails = new Set(existingEmails.map((email) => normalize(email)));
  const parsedRows = populatedRows.map(({ values, spreadsheetRow }) => {
    const fullName = cellText(values[columns.fullName]);
    const email = cellText(values[columns.email]).toLowerCase();
    const roleValue = cellText(values[columns.role]);
    const teamValue = cellText(values[columns.team]);
    const programValues = cellText(values[columns.programs]);
    const retirementValue = columns.retirement >= 0 ? cellText(values[columns.retirement]) : "";
    const coordinatorName = columns.coordinator >= 0 ? cellText(values[columns.coordinator]) : "";
    const errors: string[] = [];

    if (!fullName) errors.push("Falta el nombre completo.");
    if (retirementValue) errors.push("El registro tiene fecha de retiro y no se importará como cuenta activa.");
    const emailError = validateEmail(email);
    if (emailError) {
      errors.push(emailError);
    } else if (seenEmails.has(normalize(email))) {
      errors.push("El correo ya está registrado o se repite en el archivo.");
    } else {
      seenEmails.add(normalize(email));
    }

    const role = parseRole(roleValue);
    if (!role) errors.push("El rol debe ser aplicador o coordinador.");

    const teamId = teamIdFor(teamValue, teams);
    if (!teamId) errors.push("El equipo debe ser ATAL o ATM y existir en Supabase.");

    const programTokens = role === "coordinador"
      ? programs.map((program) => program.name)
      : programValues
        ? programValues.split(/[|;,]/).map((token) => token.trim()).filter(Boolean)
        : ["ALMERA"];
    const mappedProgramIds = programTokens.map((token) => programIdFor(token, programs));
    const programIds = [...new Set(mappedProgramIds.filter((id): id is string => id !== null))];
    if (programTokens.length === 0) {
      errors.push("Asigna al menos una aplicación en la columna programas.");
    } else if (mappedProgramIds.some((id) => id === null)) {
      errors.push("Hay una aplicación desconocida o inactiva; usa SISPAR, ALMERA o Mesa de Servicio.");
    }

    return {
      spreadsheetRow,
      fullName,
      email,
      role: role ?? "aplicador",
      coordinatorName,
      teamIds: teamId ? [teamId] : [],
      programIds,
      teamName: teams.find((team) => team.id === teamId)?.name ?? teamValue,
      programNames: programIds.map((id) => programs.find((program) => program.id === id)?.name ?? id),
      errors,
    };
  });

  const availableCoordinatorNames = [
    ...existingCoordinators.map((coordinator) => coordinator.fullName),
    ...parsedRows
      .filter((row) => row.role === "coordinador" && row.errors.length === 0)
      .map((row) => row.fullName),
  ];
  const coordinatorNames = availableCoordinatorNames.map(normalizePersonName).filter(Boolean);
  for (const row of parsedRows) {
    if (row.role !== "aplicador" || !row.coordinatorName) continue;
    const matches = coordinatorNames.filter((candidate) => coordinatorNameMatches(row.coordinatorName, candidate));
    if (matches.length === 0) {
      row.errors.push("No se encontró una cuenta de coordinador activa que coincida con coordinador_aplicacion.");
    } else if (matches.length > 1) {
      row.errors.push("El valor de coordinador_aplicacion coincide con más de un coordinador.");
    }
  }
  return parsedRows;
}
