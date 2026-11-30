import type { EstadoCita } from "../types/agenda";

// Único lugar donde se definen etiqueta y color de cada estado que devuelve la API.
export const ESTADOS: Record<EstadoCita, { etiqueta: string; clases: string }> = {
  PENDIENTE_CONFIRMACION: { etiqueta: "Pendiente de confirmación", clases: "bg-amber-100 text-amber-700 ring-amber-200" },
  RESERVADA: { etiqueta: "Reservada", clases: "bg-sky-100 text-sky-700 ring-sky-200" },
  REQUIERE_REPOSICION: { etiqueta: "Requiere reposición", clases: "bg-orange-100 text-orange-700 ring-orange-200" },
  EN_ATENCION: { etiqueta: "En atención", clases: "bg-indigo-100 text-indigo-700 ring-indigo-200" },
  COMPLETADA: { etiqueta: "Completada", clases: "bg-emerald-100 text-emerald-700 ring-emerald-200" },
  CANCELADA: { etiqueta: "Cancelada", clases: "bg-rose-100 text-rose-700 ring-rose-200" },
  EXPIRADA: { etiqueta: "Expirada", clases: "bg-slate-100 text-slate-600 ring-slate-200" },
};

// Solo una cita RESERVADA puede pasar a COMPLETADA o CANCELADA (máquina de estados de la cita).
export const ESTADOS_ACCIONABLES: EstadoCita[] = ["RESERVADA"];
