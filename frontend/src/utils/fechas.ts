// Utilidades de fecha compartidas por /agendar (ACM-8) y /agenda (ACM-11).
// La BD guarda en UTC (TIMESTAMPTZ); la UI siempre muestra la hora del consultorio.
export const ZONA_HORARIA = "America/Guayaquil";

// Offset fijo de Ecuador continental (America/Guayaquil, UTC-5) según contrato de API.
const ECUADOR_OFFSET = "-05:00";

export function construirFechaInicioIso(fecha: string, hora: string): string {
  return `${fecha}T${hora}:00${ECUADOR_OFFSET}`;
}

export function obtenerFechasProximosDias(cantidadDias = 5): string[] {
  const fechas: string[] = [];
  const hoyLocal = new Date();

  for (let i = 1; i <= cantidadDias; i += 1) {
    const d = new Date(hoyLocal);
    d.setDate(hoyLocal.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    fechas.push(`${yyyy}-${mm}-${dd}`);
  }

  return fechas;
}

export function formatearFechaCorta(fechaIso: string): string {
  const [yyyy, mm, dd] = fechaIso.split("-");
  if (!yyyy || !mm || !dd) return fechaIso;
  return `${dd}/${mm}/${yyyy}`;
}

// Fecha "YYYY-MM-DD" de un instante, vista en la zona del consultorio
// (evita que una cita de las 20:00 en Ecuador aparezca al día siguiente por estar en UTC).
export function fechaLocal(instante: Date | string): string {
  // en-CA formatea como YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(instante));
}

export function hoy(): string {
  return fechaLocal(new Date());
}

// "09:30" a partir de un ISO (con Z o con offset).
export function horaLocal(iso: string): string {
  return new Intl.DateTimeFormat("es-EC", {
    timeZone: ZONA_HORARIA,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

// "Martes, 24 de noviembre de 2026" a partir de "2026-11-24".
export function fechaLarga(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const texto = new Intl.DateTimeFormat("es-EC", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(a, m - 1, d)));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// Suma (o resta) días a "YYYY-MM-DD".
export function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}
