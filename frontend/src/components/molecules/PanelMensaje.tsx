import { AlertCircle, CalendarX } from "lucide-react";

interface Props {
  tipo: "error" | "vacio";
  titulo: string;
  detalle?: string;
  accion?: { texto: string; onClick: () => void };
}

// Molécula: estado de "error al cargar" o "no hay datos", con acción opcional (ej. Reintentar).
export default function PanelMensaje({ tipo, titulo, detalle, accion }: Props) {
  const esError = tipo === "error";
  const Icono = esError ? AlertCircle : CalendarX;
  return (
    <div
      className={`flex flex-col items-center gap-2 rounded-xl p-10 text-center ${
        esError ? "border border-rose-200 bg-rose-50" : "border border-dashed border-slate-300 bg-white"
      }`}
    >
      <Icono className={`h-8 w-8 ${esError ? "text-rose-500" : "text-slate-400"}`} />
      <p className={`font-medium ${esError ? "text-rose-800" : "text-slate-700"}`}>{titulo}</p>
      {detalle && <p className="text-sm text-slate-500">{detalle}</p>}
      {accion && (
        <button onClick={accion.onClick} className="mt-1 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700">
          {accion.texto}
        </button>
      )}
    </div>
  );
}
