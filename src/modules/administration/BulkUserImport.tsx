import { useState, type ChangeEvent } from "react";
import { validateEmailInput } from "../auth/validation";
import {
  MAX_BULK_USER_ROWS,
  parseBulkUserRows,
  type BulkUserRow,
  type ImportCoordinatorOption,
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
  existingCoordinators: ImportCoordinatorOption[];
  onCreateUsers: (
    rows: BulkUserRow[],
    onProgress: (message: string) => void,
  ) => Promise<BulkUserResult[] | null>;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;

// Generamos un archivo Excel (formato SpreadsheetML / XML) nativo. 
// Al ser XML, Excel lo abre nativamente sin lanzar alertas de seguridad de "formato dañado".
function downloadTemplate() {
  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#0A7AA8" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Usuarios">
  <Table>
   <Row>
    <Cell ss:StyleID="Header"><Data ss:Type="String">nombre_completo</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">correo</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">rol</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">equipo</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">programas</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">coordinador_aplicacion</Data></Cell>
   </Row>
   <Row>
    <Cell><Data ss:Type="String">Juan Pérez</Data></Cell>
    <Cell><Data ss:Type="String">juan.perez@cpdcaldas.org</Data></Cell>
    <Cell><Data ss:Type="String">aplicador</Data></Cell>
    <Cell><Data ss:Type="String">ATM</Data></Cell>
    <Cell><Data ss:Type="String">SISPAR, ALMERA, Mesa de Servicio</Data></Cell>
    <Cell><Data ss:Type="String">Daniela Montillo</Data></Cell>
   </Row>
   <Row>
    <Cell><Data ss:Type="String">Daniela Montillo</Data></Cell>
    <Cell><Data ss:Type="String">coordinadorjunior.aprende@cpdcaldas.org</Data></Cell>
    <Cell><Data ss:Type="String">coordinador</Data></Cell>
    <Cell><Data ss:Type="String">ATM</Data></Cell>
    <Cell><Data ss:Type="String">SISPAR, ALMERA, Mesa de Servicio</Data></Cell>
    <Cell><Data ss:Type="String"></Data></Cell>
   </Row>
  </Table>
 </Worksheet>
</Workbook>`;
  
  const blob = new Blob([xml], { type: "application/vnd.ms-excel" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "plantilla_carga_usuarios.xls";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function BulkUserImport({ teams, programs, existingEmails, existingCoordinators, onCreateUsers }: BulkUserImportProps) {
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
      setFileError("Selecciona un archivo de Excel válido (.xlsx).");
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
      setRows(parseBulkUserRows(firstSheet, teams, programs, existingEmails, validateEmailInput, existingCoordinators));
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
          <p>El Excel puede incluir aplicadores y coordinadores de ATM o ATAL.</p>
        </div>
        <button type="button" className="btn" onClick={downloadTemplate}>Descargar plantilla (Excel)</button>
      </div>
      <p className="hint">
        La plantilla descargada ya viene en formato Excel (.xls). Ábrela, llena los datos y guárdala como <strong>.xlsx</strong> antes de subirla.
        <br />
        Columnas obligatorias: <strong>nombre_completo</strong>, <strong>correo</strong>, <strong>rol</strong>, <strong>equipo</strong> y <strong>programas</strong>.
        Los roles deben ser <b>aplicador</b> o <b>coordinador</b>. Los equipos <b>ATAL</b> o <b>ATM</b>.
        En <strong>programas</strong> escribe <b>SISPAR, ALMERA, Mesa de Servicio</b>. Si es aplicador, escribe el nombre de su coordinador en <strong>coordinador_aplicacion</strong>.
        <br />
        Máximo {MAX_BULK_USER_ROWS} usuarios y 5 MB por archivo.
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
                <tr><th>Fila</th><th>Nombre y correo</th><th>Rol</th><th>Equipo</th><th>Coordinador</th><th>Aplicaciones</th><th>Validación</th></tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.spreadsheetRow}:${row.email}`}>
                    <td>{row.spreadsheetRow}</td>
                    <td>{row.fullName || "Sin nombre"}<small>{row.email || "Sin correo"}</small></td>
                    <td>{row.role}</td>
                    <td>{row.teamName}</td>
                    <td>{row.coordinatorName || "Sin asignar"}</td>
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