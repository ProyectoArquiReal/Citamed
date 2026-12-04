import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  FilterX,
  Rows2,
  Rows3,
  Search,
} from 'lucide-react';
import type { CitaResumen, EstadoCita } from '../../types/agenda';
import { ESTADOS } from '../../constants/estados';
import { fechaLocal, formatearFechaCorta, horaLocal } from '../../utils/fechas';
import { descargarCsvCitas } from '../../utils/periodos';
import EstadoBadge from '../atoms/EstadoBadge';
import Telefono from '../atoms/Telefono';

type ColumnaOrden = 'fecha' | 'codigo' | 'paciente' | 'servicio' | 'especialista' | 'estado';
type DireccionOrden = 'asc' | 'desc';

interface TablaCitasSheetsProps {
  citas: CitaResumen[];
  nombreExportacion: string;
  renderAcciones?: (cita: CitaResumen) => ReactNode;
}

/**
 * Grilla tabular estilo Google Sheets para auditar y gestionar citas en cualquier período.
 * Incluye búsqueda instantánea, filtros por columna, ordenamiento, densidad compacta y CSV.
 */
export default function TablaCitasSheets({
  citas,
  nombreExportacion,
  renderAcciones,
}: TablaCitasSheetsProps) {
  const [busqueda, setBusqueda] = useState('');
  const [filtroEspecialista, setFiltroEspecialista] = useState('');
  const [filtroServicio, setFiltroServicio] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [ordenPor, setOrdenPor] = useState<ColumnaOrden>('fecha');
  const [direccion, setDireccion] = useState<DireccionOrden>('asc');
  const [compacta, setCompacta] = useState(true);

  const especialistasUnicos = useMemo(() => {
    const mapa = new Map<string, string>();
    citas.forEach((c) => mapa.set(c.especialista.id, c.especialista.nombreCompleto));
    return Array.from(mapa.entries()).sort((a, b) => a[1].localeCompare(b[1], 'es'));
  }, [citas]);

  const serviciosUnicos = useMemo(() => {
    const mapa = new Map<string, string>();
    citas.forEach((c) => mapa.set(c.servicio.id, c.servicio.nombre));
    return Array.from(mapa.entries()).sort((a, b) => a[1].localeCompare(b[1], 'es'));
  }, [citas]);

  const estadosPresentes = useMemo(() => {
    const set = new Set<EstadoCita>();
    citas.forEach((c) => set.add(c.estado));
    return Array.from(set);
  }, [citas]);

  const hayFiltros = Boolean(
    busqueda.trim() || filtroEspecialista || filtroServicio || filtroEstado,
  );

  const citasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtradas = citas.filter((c) => {
      if (filtroEspecialista && c.especialista.id !== filtroEspecialista) return false;
      if (filtroServicio && c.servicio.id !== filtroServicio) return false;
      if (filtroEstado && c.estado !== filtroEstado) return false;
      if (q) {
        const texto = `${c.codigo} ${c.pacienteNombre} ${c.pacienteTelefono} ${c.pacienteDocumento ?? ''} ${c.especialista.nombreCompleto} ${c.servicio.nombre}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });

    const factor = direccion === 'asc' ? 1 : -1;
    return [...filtradas].sort((a, b) => {
      switch (ordenPor) {
        case 'codigo':
          return a.codigo.localeCompare(b.codigo, 'es') * factor;
        case 'paciente':
          return a.pacienteNombre.localeCompare(b.pacienteNombre, 'es') * factor;
        case 'servicio':
          return a.servicio.nombre.localeCompare(b.servicio.nombre, 'es') * factor;
        case 'especialista':
          return (
            a.especialista.nombreCompleto.localeCompare(
              b.especialista.nombreCompleto,
              'es',
            ) * factor
          );
        case 'estado':
          return a.estado.localeCompare(b.estado, 'es') * factor;
        case 'fecha':
        default:
          return (
            (new Date(a.fechaInicio).getTime() - new Date(b.fechaInicio).getTime()) *
            factor
          );
      }
    });
  }, [citas, busqueda, filtroEspecialista, filtroServicio, filtroEstado, ordenPor, direccion]);

  const resumen = useMemo(() => {
    let reservadas = 0;
    let completadas = 0;
    let canceladas = 0;
    citasFiltradas.forEach((c) => {
      if (c.estado === 'RESERVADA') reservadas += 1;
      else if (c.estado === 'COMPLETADA') completadas += 1;
      else if (c.estado === 'CANCELADA') canceladas += 1;
    });
    return { reservadas, completadas, canceladas };
  }, [citasFiltradas]);

  function alternarOrden(columna: ColumnaOrden) {
    if (ordenPor === columna) {
      setDireccion((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setOrdenPor(columna);
      setDireccion('asc');
    }
  }

  function limpiarFiltros() {
    setBusqueda('');
    setFiltroEspecialista('');
    setFiltroServicio('');
    setFiltroEstado('');
  }

  function iconoOrden(columna: ColumnaOrden) {
    if (ordenPor !== columna) return <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />;
    return direccion === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-clinica-600" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-clinica-600" />
    );
  }

  const pyCelda = compacta ? 'py-2' : 'py-3';

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)]">
      {/* Barra de herramientas estilo hoja de cálculo */}
      <div className="flex flex-col gap-2.5 border-b border-[var(--borde-sutil)] bg-[var(--color-inset)]/60 p-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-[var(--color-tinta-terciaria)]" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Filtrar paciente, código, teléfono..."
              aria-label="Filtrar citas en la tabla"
              className="h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] pr-3 pl-8 text-sm text-[var(--color-tinta)] placeholder:text-[var(--color-tinta-tenue)]"
            />
          </div>

          <select
            aria-label="Filtrar por especialista"
            value={filtroEspecialista}
            onChange={(e) => setFiltroEspecialista(e.target.value)}
            className="h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-2.5 text-xs font-medium text-[var(--color-tinta-secundaria)]"
          >
            <option value="">Todos los especialistas</option>
            {especialistasUnicos.map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por servicio"
            value={filtroServicio}
            onChange={(e) => setFiltroServicio(e.target.value)}
            className="h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-2.5 text-xs font-medium text-[var(--color-tinta-secundaria)]"
          >
            <option value="">Todos los servicios</option>
            {serviciosUnicos.map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por estado"
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value)}
            className="h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-2.5 text-xs font-medium text-[var(--color-tinta-secundaria)]"
          >
            <option value="">Todos los estados</option>
            {estadosPresentes.map((est) => (
              <option key={est} value={est}>
                {ESTADOS[est]?.etiqueta ?? est}
              </option>
            ))}
          </select>

          {hayFiltros && (
            <button
              type="button"
              onClick={limpiarFiltros}
              className="btn-tactil inline-flex h-9 items-center gap-1 rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-2.5 text-xs font-medium text-[var(--color-tinta-secundaria)] hover:text-rose-700"
            >
              <FilterX className="h-3.5 w-3.5" />
              Limpiar
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCompacta((c) => !c)}
            title={compacta ? 'Cambiar a vista cómoda' : 'Cambiar a vista compacta'}
            className="btn-tactil inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-2.5 text-xs font-medium text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]"
          >
            {compacta ? <Rows3 className="h-3.5 w-3.5" /> : <Rows2 className="h-3.5 w-3.5" />}
            {compacta ? 'Compacta' : 'Cómoda'}
          </button>

          <button
            type="button"
            disabled={citasFiltradas.length === 0}
            onClick={() => descargarCsvCitas(citasFiltradas, nombreExportacion)}
            className="btn-tactil inline-flex h-9 items-center gap-1.5 rounded-lg bg-clinica-600 px-3 text-xs font-semibold text-white hover:bg-clinica-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Tabla con líneas de grilla discretas estilo hoja de cálculo */}
      <div className="max-h-[62vh] overflow-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-[var(--color-inset)] text-[11px] font-semibold uppercase tracking-wide text-[var(--color-tinta-terciaria)]">
            <tr>
              <th className="w-10 border-b border-r border-[var(--borde-sutil)] px-2.5 py-2.5 text-center font-mono">
                #
              </th>
              <th className="border-b border-r border-[var(--borde-sutil)] px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('codigo')}
                  className="inline-flex items-center gap-1 hover:text-[var(--color-tinta)]"
                >
                  Código {iconoOrden('codigo')}
                </button>
              </th>
              <th className="border-b border-r border-[var(--borde-sutil)] px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('fecha')}
                  className="inline-flex items-center gap-1 hover:text-[var(--color-tinta)]"
                >
                  Fecha y hora {iconoOrden('fecha')}
                </button>
              </th>
              <th className="border-b border-r border-[var(--borde-sutil)] px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('paciente')}
                  className="inline-flex items-center gap-1 hover:text-[var(--color-tinta)]"
                >
                  Paciente {iconoOrden('paciente')}
                </button>
              </th>
              <th className="border-b border-r border-[var(--borde-sutil)] px-3 py-2.5">
                Teléfono
              </th>
              <th className="border-b border-r border-[var(--borde-sutil)] px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('servicio')}
                  className="inline-flex items-center gap-1 hover:text-[var(--color-tinta)]"
                >
                  Servicio {iconoOrden('servicio')}
                </button>
              </th>
              <th className="border-b border-r border-[var(--borde-sutil)] px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('especialista')}
                  className="inline-flex items-center gap-1 hover:text-[var(--color-tinta)]"
                >
                  Especialista {iconoOrden('especialista')}
                </button>
              </th>
              <th className="border-b border-r border-[var(--borde-sutil)] px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('estado')}
                  className="inline-flex items-center gap-1 hover:text-[var(--color-tinta)]"
                >
                  Estado {iconoOrden('estado')}
                </button>
              </th>
              {renderAcciones && (
                <th className="border-b border-[var(--borde-sutil)] px-3 py-2.5 text-right">
                  Acciones
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {citasFiltradas.length === 0 ? (
              <tr>
                <td
                  colSpan={renderAcciones ? 9 : 8}
                  className="px-4 py-10 text-center text-sm text-[var(--color-tinta-terciaria)]"
                >
                  Ninguna cita coincide con los filtros aplicados.
                </td>
              </tr>
            ) : (
              citasFiltradas.map((cita, idx) => (
                <tr
                  key={cita.id}
                  className="border-b border-[var(--borde-sutil)] transition-colors hover:bg-clinica-50/45"
                >
                  <td
                    className={`border-r border-[var(--borde-sutil)] bg-[var(--color-inset)]/40 px-2.5 ${pyCelda} text-center font-mono text-xs tabular-nums text-[var(--color-tinta-tenue)]`}
                  >
                    {idx + 1}
                  </td>
                  <td
                    className={`border-r border-[var(--borde-sutil)] px-3 ${pyCelda} font-mono text-xs font-medium tabular-nums text-[var(--color-tinta-secundaria)] whitespace-nowrap`}
                  >
                    {cita.codigo}
                  </td>
                  <td
                    className={`border-r border-[var(--borde-sutil)] px-3 ${pyCelda} whitespace-nowrap tabular-nums`}
                  >
                    <div className="font-medium text-[var(--color-tinta)]">
                      {formatearFechaCorta(fechaLocal(cita.fechaInicio))}
                    </div>
                    <div className="font-mono text-xs text-[var(--color-tinta-terciaria)]">
                      {horaLocal(cita.fechaInicio)} – {horaLocal(cita.fechaFin)}
                    </div>
                  </td>
                  <td className={`border-r border-[var(--borde-sutil)] px-3 ${pyCelda}`}>
                    <div className="font-medium text-[var(--color-tinta)]">
                      {cita.pacienteNombre}
                    </div>
                    {cita.pacienteDocumento && (
                      <div className="font-mono text-xs text-[var(--color-tinta-terciaria)]">
                        ID: {cita.pacienteDocumento}
                      </div>
                    )}
                  </td>
                  <td
                    className={`border-r border-[var(--borde-sutil)] px-3 ${pyCelda} whitespace-nowrap`}
                  >
                    <Telefono telefono={cita.pacienteTelefono} />
                  </td>
                  <td className={`border-r border-[var(--borde-sutil)] px-3 ${pyCelda}`}>
                    <div className="font-medium text-[var(--color-tinta)]">
                      {cita.servicio.nombre}
                    </div>
                    <span className="text-[11px] font-medium text-[var(--color-tinta-terciaria)]">
                      {cita.servicio.tipo === 'VALORACION' ? 'Valoración' : 'Procedimiento'}
                    </span>
                  </td>
                  <td
                    className={`border-r border-[var(--borde-sutil)] px-3 ${pyCelda} text-[var(--color-tinta-secundaria)]`}
                  >
                    {cita.especialista.nombreCompleto}
                  </td>
                  <td
                    className={`border-r border-[var(--borde-sutil)] px-3 ${pyCelda} whitespace-nowrap`}
                  >
                    <EstadoBadge estado={cita.estado} />
                  </td>
                  {renderAcciones && (
                    <td className={`px-3 ${pyCelda} text-right whitespace-nowrap`}>
                      {renderAcciones(cita)}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Barra de estado inferior estilo hoja de cálculo */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--borde-sutil)] bg-[var(--color-inset)]/60 px-3 py-2 text-xs tabular-nums text-[var(--color-tinta-terciaria)]">
        <div>
          Mostrando <strong className="text-[var(--color-tinta)]">{citasFiltradas.length}</strong> de{' '}
          <strong className="text-[var(--color-tinta)]">{citas.length}</strong> citas en el período
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Reservadas: <strong className="text-clinica-700">{resumen.reservadas}</strong>
          </span>
          <span>
            Completadas: <strong className="text-emerald-700">{resumen.completadas}</strong>
          </span>
          <span>
            Canceladas: <strong className="text-rose-700">{resumen.canceladas}</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
