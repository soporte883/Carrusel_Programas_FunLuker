import type { Guide } from "../../types";
import type { UserRole } from "../auth/authTypes";

type GuideSeed = {
  id: string;
  title: string;
  description: string;
  allowedRoles: UserRole[];
  visibleToTeams?: string[];
};

const pendingSteps = (program: string) => [`Procedimiento pendiente de validación con el equipo ${program}.`];

const buildGuides = (programId: string, programName: string, seeds: readonly GuideSeed[]): Guide[] =>
  seeds.map((seed, index) => ({
    ...seed,
    programId,
    order: index + 1,
    steps: pendingSteps(programName),
    visibleToTeams: seed.visibleToTeams ?? [],
  }));

const FIELD_ROLES: UserRole[] = ["aplicador", "coordinador"];
const SISPAR_COORDINATOR: UserRole[] = ["coordinador"];

const SISPAR_GUIDES: readonly GuideSeed[] = [
  {
    id: "sispar-aplicar-instrumento",
    title: "Aplicar un instrumento (app y web)",
    description: "Ruta de aplicación del instrumento desde la aplicación móvil y el portal web. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "sispar-liberar-capturas",
    title: "Liberar capturas",
    description: "Guía para el proceso de liberación de capturas. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "sispar-lista-agenda",
    title: "Consultar la lista de agenda",
    description: "Guía para consultar la agenda de aplicaciones. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "sispar-reportar-novedades",
    title: "Reportar novedades",
    description: "Guía para reportar novedades durante la aplicación. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "sispar-no-asistencia",
    title: "Registrar opciones de no asistencia",
    description: "Guía sobre el registro de no asistencia. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "sispar-gestion-operativa",
    title: "Gestión operativa",
    description: "Ruta de gestión operativa para coordinadores. Video pendiente.",
    allowedRoles: SISPAR_COORDINATOR,
  },
  {
    id: "sispar-gestionar-aplicaciones",
    title: "Gestionar aplicaciones",
    description: "Guía de coordinación y gestión de aplicaciones. Video pendiente.",
    allowedRoles: SISPAR_COORDINATOR,
  },
  {
    id: "sispar-equipo-jornada-campo",
    title: "Gestionar el equipo de jornada de campo",
    description: "Guía para la gestión del equipo de campo. Video pendiente.",
    allowedRoles: SISPAR_COORDINATOR,
  },
];

const ALMERA_GUIDES: readonly GuideSeed[] = [
  {
    id: "almera-sincronizacion-app",
    title: "Sincronizar desde la aplicación móvil",
    description: "Ruta de sincronización de información en la aplicación. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "almera-muestras",
    title: "Consultar muestras",
    description: "Guía de consulta de muestras desde la aplicación. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "almera-instrumentos",
    title: "Consultar instrumentos",
    description: "Guía de instrumentos en la aplicación. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "almera-cache-conexion-sesion",
    title: "Borrar caché, revisar conexión y cerrar sesión",
    description: "Guía de soporte básico para la aplicación móvil. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "almera-portal-muestras",
    title: "Visualizar muestras cargadas en el portal web",
    description: "Guía de consulta de información cargada en el portal. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "almera-edicion-modo-lectura",
    title: "Editar muestras y usar el modo de lectura",
    description: "Guía de edición y consulta en modo de lectura. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "almera-descargar-informacion",
    title: "Descargar información cargada",
    description: "Guía para descargar información desde el portal web. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "almera-filtrar-ordenar-seleccionar",
    title: "Usar filtros, orden y selección",
    description: "Guía de usabilidad de la plataforma web. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "almera-atm-formativas",
    title: "Formativas",
    description: "Recorrido de las actividades formativas. Video pendiente.",
    allowedRoles: FIELD_ROLES,
    visibleToTeams: ["atm"],
  },
  {
    id: "almera-atal-remediacion",
    title: "Remediación",
    description: "Recorrido del proceso de remediación. Video pendiente.",
    allowedRoles: FIELD_ROLES,
    visibleToTeams: ["atal"],
  },
  {
    id: "almera-atal-kalulu",
    title: "Kalulu",
    description: "Recorrido de las funciones de Kalulu. Video pendiente.",
    allowedRoles: FIELD_ROLES,
    visibleToTeams: ["atal"],
  },
  {
    id: "almera-atal-lectometros",
    title: "Lectómetros",
    description: "Recorrido de las funciones de Lectómetros. Video pendiente.",
    allowedRoles: FIELD_ROLES,
    visibleToTeams: ["atal"],
  },
  {
    id: "almera-atal-eval-mul",
    title: "Eval_Mul",
    description: "Recorrido de las funciones de Eval_Mul. Video pendiente.",
    allowedRoles: FIELD_ROLES,
    visibleToTeams: ["atal"],
  },
  {
    id: "almera-atal-formativa",
    title: "Formativa",
    description: "Recorrido de las actividades formativas. Video pendiente.",
    allowedRoles: FIELD_ROLES,
    visibleToTeams: ["atal"],
  },
];

const SERVICE_GUIDES: readonly GuideSeed[] = [
  {
    id: "mesa-solicitar-apoyo",
    title: "Solicitar apoyo en la Mesa de Ayudas",
    description: "Guía para solicitar apoyo al equipo de servicio. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "mesa-precarga-estudiantes",
    title: "Solicitar una precarga de estudiantes",
    description: "Ruta para solicitar apoyo con la precarga. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
  {
    id: "mesa-ajustes-muestras",
    title: "Solicitar ajustes de muestras",
    description: "Ruta para solicitar el retiro, corrección, creación o eliminación de una muestra. Video pendiente.",
    allowedRoles: FIELD_ROLES,
  },
];

export const MOCK_GUIDES: readonly Guide[] = [
  ...buildGuides("sispar", "SISPAR", SISPAR_GUIDES),
  ...buildGuides("almera", "ALMERA", ALMERA_GUIDES),
  ...buildGuides("mesa", "Mesa de Ayudas", SERVICE_GUIDES),
];
