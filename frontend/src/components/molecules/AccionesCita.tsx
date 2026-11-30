import { Check, Loader2, X } from "lucide-react";
import type { CambiarEstadoCitaRequest, CitaResumen } from "../../types/agenda";
import { ESTADOS_ACCIONABLES } from "../../constants/estados";

type NuevoEstado = CambiarEstadoCitaRequest["estado"];

interface Props {
  cita: CitaResumen;
  enCurso?: NuevoEstado; // acción que se está procesando para ESTA cita (si hay alguna)
  onAccion: (cita: CitaResumen, nuevo: NuevoEstado) => void;
}

// Molécula: botones Completar / Cancelar de una cita (T3.3 - ACM-12).
// Mientras hay una acción en curso, ambos botones se deshabilitan: evita doble clic
// y dos PATCH simultáneos sobre la misma cita.
export default function AccionesCita({ cita, enCurso, onAccion }: Props) {
  if (!ESTADOS_ACCIONABLES.includes(cita.estado)) {
    return <span className="block text-xs text-slate-400 md:text-right">Sin acciones</span>;
  }
  const ocupado = enCurso !== undefined;
  const base = "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-60";
  return (
    <div className="flex gap-2 md:justify-end">
      <button
        onClick={() => onAccion(cita, "COMPLETADA")}
        disabled={ocupado}
        className={`${base} bg-emerald-600 text-white hover:bg-emerald-700`}
      >
        {enCurso === "COMPLETADA" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
        Completar
      </button>
      <button
        onClick={() => onAccion(cita, "CANCELADA")}
        disabled={ocupado}
        className={`${base} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}
      >
        {enCurso === "CANCELADA" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
        Cancelar
      </button>
    </div>
  );
}
