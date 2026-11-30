import { Link } from "react-router-dom";
import { Package } from "lucide-react";

// Se muestra en /inventario mientras su backend (ACM-19, v0.2.0) no exista.
export default function EnConstruccion() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
      <Package className="h-10 w-10 text-slate-400" />
      <h1 className="text-2xl font-bold text-slate-900">Inventario en construcción</h1>
      <p className="text-slate-500">Estará disponible en la versión 0.2.0.</p>
      <Link to="/inicio" className="rounded-lg bg-clinica-600 px-4 py-2 text-sm font-medium text-white hover:bg-clinica-700">
        Volver al inicio
      </Link>
    </div>
  );
}
