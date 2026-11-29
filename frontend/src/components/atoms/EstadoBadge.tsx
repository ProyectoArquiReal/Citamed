import type { EstadoCita } from "../../types/agenda";
import { ESTADOS } from "../../constants/estados";

// Átomo: etiqueta de color del estado de una cita.
export default function EstadoBadge({ estado }: { estado: EstadoCita }) {
  // Si la API devolviera un estado no previsto, se muestra en gris en lugar de romper la vista.
  const info = ESTADOS[estado] ?? { etiqueta: estado, clases: "bg-slate-100 text-slate-600 ring-slate-200" };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${info.clases}`}>
      {info.etiqueta}
    </span>
  );
}
