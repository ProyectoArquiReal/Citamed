// Offset fijo de Ecuador continental (America/Guayaquil, UTC-5) según contrato de API.
const ECUADOR_OFFSET = '-05:00';

export function construirFechaInicioIso(fecha: string, hora: string): string {
  return `${fecha}T${hora}:00${ECUADOR_OFFSET}`;
}

export function obtenerFechasProximosDias(cantidadDias = 5): string[] {
  const fechas: string[] = [];
  const hoy = new Date();

  for (let i = 1; i <= cantidadDias; i += 1) {
    const d = new Date(hoy);
    d.setDate(hoy.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    fechas.push(`${yyyy}-${mm}-${dd}`);
  }

  return fechas;
}

export function formatearFechaCorta(fechaIso: string): string {
  const [yyyy, mm, dd] = fechaIso.split('-');
  if (!yyyy || !mm || !dd) return fechaIso;
  return `${dd}/${mm}/${yyyy}`;
}