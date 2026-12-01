import { useState } from "react";
import { ChartBar as ChartBarIcon } from "@phosphor-icons/react/dist/csr/ChartBar";
import { FilmStrip as FilmStripIcon } from "@phosphor-icons/react/dist/csr/FilmStrip";
import { UsersThree as UsersThreeIcon } from "@phosphor-icons/react/dist/csr/UsersThree";
import { ContentManager } from "./ContentManager";
import { ProgressReport } from "./ProgressReport";
import { UserAccessManager } from "./UserAccessManager";

type AdminSection = "users" | "content" | "reports";

export function AdminPage() {
  const [section, setSection] = useState<AdminSection>("users");

  return (
    <div className="admin-page">
      <nav className="admin-tabs" aria-label="Administración">
        <button type="button" className={section === "users" ? "on" : ""} onClick={() => setSection("users")}>
          <UsersThreeIcon size={18} aria-hidden="true" /> Usuarios y aplicaciones
        </button>
        <button type="button" className={section === "content" ? "on" : ""} onClick={() => setSection("content")}>
          <FilmStripIcon size={18} aria-hidden="true" /> Contenido
        </button>
        <button type="button" className={section === "reports" ? "on" : ""} onClick={() => setSection("reports")}>
          <ChartBarIcon size={18} aria-hidden="true" /> Seguimiento
        </button>
      </nav>
      {section === "users" ? <UserAccessManager /> : section === "content" ? <ContentManager /> : <ProgressReport role="admin" />}
    </div>
  );
}
