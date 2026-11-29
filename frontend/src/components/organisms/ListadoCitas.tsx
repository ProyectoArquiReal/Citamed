import type { ReactNode } from "react";
import type { CitaResumen } from "../../types/agenda";
import { horaLocal } from "../../utils/fechas";
import EstadoBadge from "../atoms/EstadoBadge";
import Telefono from "../atoms/Telefono";

interface Props {
  citas: CitaResumen[]; // ya ordenadas cronológicamente
  // "Ranura" para los botones de cada cita: el organismo no sabe qué acciones existen,
  // así se reutiliza tal cual en ACM-11 (solo lectura) y ACM-12 (Completar/Cancelar).
  renderAcciones?: (cita: CitaResumen) => ReactNode;
}

// Organismo: listado de citas del día. Un solo componente para escritorio (tabla) y
// celular (tarjetas): ambos usan los mismos átomos y la misma ranura de acciones (DRY).
export default function ListadoCitas({ citas, renderAcciones }: Props) {
  return (
    <>
      {/* Escritorio (md+): tabla */}
      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Hora</th>
              <th className="px-4 py-3">Paciente</th>
              <th className="px-4 py-3">Servicio</th>
              <th className="px-4 py-3">Especialista</th>
              <th className="px-4 py-3">Estado</th>
              {renderAcciones && <th className="px-4 py-3 text-right">Acciones</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {citas.map((c) => (
              <tr key={c.id} className={c.estado === "CANCELADA" ? "text-slate-400" : ""}>
                <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                  {horaLocal(c.fechaInicio)}
                  <span className="block text-xs font-normal text-slate-400">hasta {horaLocal(c.fechaFin)}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="font-medium">{c.pacienteNombre}</span>
                  <Telefono telefono={c.pacienteTelefono} />
                </td>
                <td className="px-4 py-3">{c.servicio.nombre}</td>
                <td className="px-4 py-3">{c.especialista.nombreCompleto}</td>
                <td className="px-4 py-3">
                  <EstadoBadge estado={c.estado} />
                </td>
                {renderAcciones && <td className="px-4 py-3">{renderAcciones(c)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Celular: tarjetas */}
      <ul className="space-y-3 md:hidden">
        {citas.map((c) => (
          <li key={c.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-lg font-semibold text-slate-900">
                  {horaLocal(c.fechaInicio)}
                  <span className="ml-1 text-sm font-normal text-slate-400">– {horaLocal(c.fechaFin)}</span>
                </p>
                <p className="font-medium">{c.pacienteNombre}</p>
              </div>
              <EstadoBadge estado={c.estado} />
            </div>
            <Telefono telefono={c.pacienteTelefono} />
            <p className="mt-2 text-sm text-slate-600">
              {c.servicio.nombre} · {c.especialista.nombreCompleto}
            </p>
            {renderAcciones && <div className="mt-3">{renderAcciones(c)}</div>}
          </li>
        ))}
      </ul>
    </>
  );
}
