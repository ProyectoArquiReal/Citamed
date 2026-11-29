import type { CitaResumen, EstadoCita } from "../../types/agenda";
import { ESTADOS } from "../../constants/estados";
import Contador from "../atoms/Contador";

// Molécula: totales del día por estado (se recalcula solo al cambiar una cita).
export default function ResumenDia({ citas }: { citas: CitaResumen[] }) {
  const cuenta = (e: EstadoCita) => citas.filter((c) => c.estado === e).length;
  return (
    <div className="flex flex-wrap gap-2 text-sm">
      <Contador etiqueta="Total" valor={citas.length} clases="bg-white text-slate-700 ring-slate-200" />
      <Contador etiqueta="Reservadas" valor={cuenta("RESERVADA")} clases={ESTADOS.RESERVADA.clases} />
      <Contador etiqueta="Completadas" valor={cuenta("COMPLETADA")} clases={ESTADOS.COMPLETADA.clases} />
      <Contador etiqueta="Canceladas" valor={cuenta("CANCELADA")} clases={ESTADOS.CANCELADA.clases} />
    </div>
  );
}
