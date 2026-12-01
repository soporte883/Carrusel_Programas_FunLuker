import { useState, type ChangeEvent } from "react";
import { validateEmailInput } from "../auth/validation";
import {
  MAX_BULK_USER_ROWS,
  parseBulkUserRows,
  type BulkUserRow,
  type ImportProgramOption as ProgramOption,
  type ImportTeamOption as TeamOption,
} from "./bulkUserImportData";

export type { BulkUserRow } from "./bulkUserImportData";

export interface BulkUserResult {
  spreadsheetRow: number;
  email: string;
  created: boolean;
  message: string;
}

interface BulkUserImportProps {
  teams: TeamOption[];
  programs: ProgramOption[];
  existingEmails: string[];
  onCreateUsers: (
    rows: BulkUserRow[],
    onProgress: (message: string) => void,
  ) => Promise<BulkUserResult[] | null>;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;

function downloadTemplate() {
  const content = "\uFEFFnombre_completo;correo;rol;equipo;programas\r\n";
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "plantilla-carga-usuarios.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function BulkUserImport({ teams, programs, existingEmails, onCreateUsers }: BulkUserImportProps) {
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<BulkUserRow[]>([]);
  const [results, setResults] = useState<BulkUserResult[]>([]);
  const [fileError, setFileError] = useState("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState("");

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    setRows([]);
    setResults([]);
    setFileError("");
    setProgress("");
    if (!file) return;
    setFileName(file.name);
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setFileError("Selecciona un archivo de Excel .xlsx.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setFileError("El archivo no puede superar 5 MB.");
      return;
    }

    try {
      const { default: readXlsxFile } = await import("read-excel-file/browser");
      const sheets = await readXlsxFile(file);
      const firstSheet = sheets[0]?.data;
      if (!firstSheet) throw new Error("No se encontró una hoja con datos en el archivo.");
      setRows(parseBulkUserRows(firstSheet, teams, programs, existingEmails, validateEmailInput));
    } catch (cause) {
      setFileError(cause instanceof Error ? cause.message : "No se pudo leer el archivo de Excel.");
    }
  };

  const createUsers = async () => {
    const validRows = rows.filter((row) => row.errors.length === 0);
    if (validRows.length === 0) return;
    setImporting(true);
    setResults([]);
    try {
      const imported = await onCreateUsers(validRows, setProgress);
      if (imported) setResults(imported);
    } catch (cause) {
      setFileError(cause instanceof Error ? cause.message : "No se pudo completar la carga masiva.");
    } finally {
      setImporting(false);
      setProgress("");
    }
  };

  const validCount = rows.filter((row) => row.errors.length === 0).length;
  const invalidCount = rows.length - validCount;

  return (
    <section className="bulk-import-panel" aria-labelledby="bulk-import-title">
      <div className="admin-heading">
        <div>
          <h3 id="bulk-import-title">Carga masiva de usuarios</h3>
          <p>Un mismo archivo puede incluir aplicadores y coordinadores de ATAL o ATM.</p>
        </div>
        <button type="button" className="btn" onClick={downloadTemplate}>Descargar plantilla CSV</button>
      </div>
      <p className="hint">
        Abre la plantilla en Excel y guárdala como .xlsx. Columnas obligatorias: nombre_completo, correo, rol, equipo y programas.
        Usa <strong>aplicador</strong> o <strong>coordinador</strong>; equipo <strong>ATAL</strong> o <strong>ATM</strong>;
        separa varias aplicaciones con |, por ejemplo <strong>SISPAR|ALMERA</strong>.         Máximo {MAX_BULK_USER_ROWS} usuarios y 5 MB por archivo.
      </p>
      <label>
        Archivo Excel (.xlsx)
        <input
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(event) => void handleFile(event)}
          disabled={importing}
        />
      </label>
      {fileName && <p className="hint">Archivo: {fileName}</p>}
      {fileError && <p className="msg err" role="alert">{fileError}</p>}
      {rows.length > 0 && (
        <>
          <p className="msg" role="status">{validCount} listos para crear · {invalidCount} con errores</p>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr><th>Fila</th><th>Nombre y correo</th><th>Rol</th><th>Equipo</th><th>Aplicaciones</th><th>Validación</th></tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.spreadsheetRow}:${row.email}`}>
                    <td>{row.spreadsheetRow}</td>
                    <td>{row.fullName || "Sin nombre"}<small>{row.email || "Sin correo"}</small></td>
                    <td>{row.role}</td>
                    <td>{row.teamName}</td>
                    <td>{row.programNames.join(", ") || "Ninguna"}</td>
                    <td>{row.errors.length ? row.errors.join(" ") : "Listo"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {progress && <p className="hint" role="status">{progress}</p>}
          <button
            type="button"
            className="btn pri"
            onClick={() => void createUsers()}
            disabled={importing || validCount === 0}
          >
            {importing ? "Creando cuentas…" : `Crear ${validCount} cuentas válidas`}
          </button>
        </>
      )}
      {results.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Fila</th><th>Correo</th><th>Estado</th><th>Detalle</th></tr></thead>
            <tbody>
              {results.map((result) => (
                <tr key={`${result.spreadsheetRow}:${result.email}`}>
                  <td>{result.spreadsheetRow}</td>
                  <td>{result.email}</td>
                  <td>{result.created ? "Creada" : "Error"}</td>
                  <td>{result.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
