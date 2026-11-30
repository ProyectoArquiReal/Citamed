import type { CitaResumen, CrearCitaRequest } from "../types/agenda";
import { ESPECIALISTAS_MOCK, SERVICIOS_MOCK } from "./agendaMock";
import { construirFechaInicioIso, hoy, sumarDias } from "../utils/fechas";

// Datos de prueba con la forma EXACTA del contrato oficial (00 — Contexto Maestro, §1.3):
// camelCase + fechas ISO con offset -05:00. El servicio los devuelve como si vinieran en { data }.
const DRA_MORALES = { id: "esp-001", nombreCompleto: "Dr. Carlos Mendoza" };
const DR_RUIZ = { id: "esp-002", nombreCompleto: "Dra. Valeria Paredes" };

const VALORACION = { id: "srv-1", nombre: "Valoración Odontológica Inicial", tipo: "VALORACION" as const };
const CONTROL = { id: "srv-2", nombre: "Control post-tratamiento", tipo: "VALORACION" as const };
const ENDODONCIA = { id: "srv-3", nombre: "Endodoncia", tipo: "PROCEDIMIENTO" as const };
const PROFILAXIS = { id: "srv-4", nombre: "Profilaxis dental", tipo: "PROCEDIMIENTO" as const };

// "09:30" + 45 min → "10:15"
function sumarMinutos(hora: string, minutos: number): string {
  const [h, m] = hora.split(":").map(Number);
  const total = h * 60 + m + minutos;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

let contador = 0;
function cita(
  fecha: string,
  hora: string,
  duracion: number,
  pacienteNombre: string,
  pacienteTelefono: string,
  servicio: CitaResumen["servicio"],
  especialista: CitaResumen["especialista"],
  estado: CitaResumen["estado"] = "RESERVADA",
): CitaResumen {
  contador++;
  return {
    id: crypto.randomUUID(),
    codigo: `CITA-${String(contador).padStart(3, "0")}`,
    fechaInicio: construirFechaInicioIso(fecha, hora),
    fechaFin: construirFechaInicioIso(fecha, sumarMinutos(hora, duracion)),
    pacienteNombre,
    pacienteTelefono,
    pacienteDocumento: null, // opcional según contrato congelado
    estado,
    servicio,
    especialista,
  };
}

const HOY = hoy();
const AYER = sumarDias(HOY, -1);
const MANANA = sumarDias(HOY, 1);

// Desordenadas a propósito: el tablero debe ordenarlas por hora.
export const citasMock: CitaResumen[] = [
  cita(HOY, "11:00", 60, "Luis Andrade", "+593987654321", ENDODONCIA, DRA_MORALES),
  cita(HOY, "08:30", 30, "María Fernanda Torres", "+593991112233", VALORACION, DRA_MORALES, "COMPLETADA"),
  cita(HOY, "09:00", 45, "Jorge Paredes", "+593964445566", PROFILAXIS, DR_RUIZ),
  cita(HOY, "15:30", 30, "Ana Lucía Vega", "", CONTROL, DR_RUIZ),
  cita(HOY, "10:00", 30, "Carlos Mena", "+593972223344", VALORACION, DR_RUIZ, "CANCELADA"),
  cita(HOY, "16:30", 60, "Gabriela Ortiz", "+593958889900", ENDODONCIA, DRA_MORALES),
  cita(AYER, "09:30", 30, "Pedro Salazar", "+593993334455", VALORACION, DRA_MORALES, "COMPLETADA"),
  cita(AYER, "14:00", 45, "Sofía Cárdenas", "+593985556677", PROFILAXIS, DR_RUIZ, "COMPLETADA"),
  cita(MANANA, "08:30", 60, "Ricardo Benítez", "+593967778899", ENDODONCIA, DRA_MORALES),
  cita(MANANA, "12:00", 30, "Daniela Pozo", "+593970001122", CONTROL, DR_RUIZ),
];

export function crearCitaMock(payload: CrearCitaRequest): CitaResumen {
  const servicio = SERVICIOS_MOCK.find((item) => item.id === payload.servicioId);
  const especialista = ESPECIALISTAS_MOCK.find((item) => item.id === payload.especialistaId);
  if (!servicio || !especialista) {
    throw new Error("No se encontró el servicio o especialista de la cita.");
  }

  const fechaInicio = payload.fechaInicio;
  const fechaFin = new Date(
    Date.parse(fechaInicio) + servicio.duracionMinutos * 60_000,
  ).toISOString();
  contador++;
  const nuevaCita: CitaResumen = {
    id: crypto.randomUUID(),
    codigo: `CITA-${String(contador).padStart(3, "0")}`,
    fechaInicio,
    fechaFin,
    pacienteNombre: payload.pacienteNombre,
    pacienteTelefono: payload.pacienteTelefono,
    pacienteDocumento: payload.pacienteDocumento ?? null,
    estado: "RESERVADA",
    servicio: { id: servicio.id, nombre: servicio.nombre, tipo: servicio.tipo },
    especialista: {
      id: especialista.id,
      nombreCompleto: especialista.nombreCompleto,
    },
  };
  citasMock.push(nuevaCita);
  return { ...nuevaCita };
}
