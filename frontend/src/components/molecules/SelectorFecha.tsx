import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { hoy, sumarDias } from "../../utils/fechas";

interface Props {
  fecha: string; // YYYY-MM-DD
  cargando: boolean;
  onCambiarFecha: (fecha: string) => void;
  onRecargar: () => void;
}

// Molécula: navegación por días (anterior / calendario / siguiente / hoy) + recargar.
export default function SelectorFecha({ fecha, cargando, onCambiarFecha, onRecargar }: Props) {
  const boton = "rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50";
  return (
    <div className="flex items-center gap-2">
      <button onClick={() => onCambiarFecha(sumarDias(fecha, -1))} className={boton} aria-label="Día anterior">
        <ChevronLeft className="h-4 w-4" />
      </button>
      <input
        type="date"
        value={fecha}
        onChange={(e) => onCambiarFecha(e.target.value)}
        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-clinica-500 focus:outline-none focus:ring-2 focus:ring-clinica-100"
        aria-label="Fecha de la agenda"
      />
      <button onClick={() => onCambiarFecha(sumarDias(fecha, 1))} className={boton} aria-label="Día siguiente">
        <ChevronRight className="h-4 w-4" />
      </button>
      {fecha !== hoy() && (
        <button onClick={() => onCambiarFecha(hoy())} className="rounded-lg bg-clinica-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-clinica-700">
          Hoy
        </button>
      )}
      <button onClick={onRecargar} disabled={cargando} className={`${boton} disabled:opacity-50`} aria-label="Actualizar agenda">
        <RefreshCw className={`h-4 w-4 ${cargando ? "animate-spin" : ""}`} />
      </button>
    </div>
  );
}
