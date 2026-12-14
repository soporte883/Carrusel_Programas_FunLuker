import type { Program } from "../../types";

/** Aplicaciones del cronograma; Alen v2 se aborda como parte de la ruta ALMERA. */
export const MOCK_PROGRAMS: readonly Program[] = [
  {
    id: "sispar",
    name: "SISPAR",
    color: "#f2a900",
    description: "Rutas de capacitación para aplicadores, coordinadores y administradores.",
    icon: "sispar",
    imageUrl: "/img/sispar.png",
  },
  {
    id: "almera",
    name: "ALMERA",
    color: "#3a9d3a",
    description: "Rutas para la aplicación móvil y el portal web de ALMERA.",
    icon: "almera",
    imageUrl: "/img/alen.png",
  },
  {
    id: "mesa",
    name: "Mesa de Servicio",
    color: "#0c84b4",
    description: "Guías para solicitar apoyo y consultar el servicio.",
    icon: "mesa",
    imageUrl: "/img/mesa.svg",
  },
];
