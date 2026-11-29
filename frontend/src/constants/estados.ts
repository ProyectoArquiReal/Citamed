import type { EstadoCita } from "../types/agenda";

// Único lugar donde se definen etiqueta y color de cada estado de la cita (Lenguaje Ubicuo:
// RESERVADA → COMPLETADA | CANCELADA). Si el dominio agrega estados, solo se cambia aquí.
export const ESTADOS: Record<EstadoCita, { etiqueta: string; clases: string }> = {
  RESERVADA: { etiqueta: "Reservada", clases: "bg-sky-100 text-sky-700 ring-sky-200" },
  COMPLETADA: { etiqueta: "Completada", clases: "bg-emerald-100 text-emerald-700 ring-emerald-200" },
  CANCELADA: { etiqueta: "Cancelada", clases: "bg-rose-100 text-rose-700 ring-rose-200" },
};

// Solo una cita RESERVADA puede pasar a COMPLETADA o CANCELADA (máquina de estados de la cita).
export const ESTADOS_ACCIONABLES: EstadoCita[] = ["RESERVADA"];
