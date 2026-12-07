import { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, Table2 } from 'lucide-react';
import type { CambiarEstadoCitaRequest, CitaResumen } from '../types/agenda';
import {
  cambiarEstadoCita,
  listarCitasPorFecha,
  listarCitasPorRango,
  mensajeDeError,
  USANDO_MOCKS,
} from '../services/citasService';
import { getSession, tienePermisoSesion } from '../services/authService';
import { ESTADOS } from '../constants/estados';
import { fechaLarga, horaLocal, hoy } from '../utils/fechas';
import {
  formatearDiaMesCorto,
  NOMBRES_MESES,
  obtenerSemanaIso,
  type RangoFechas,
  type TipoPeriodo,
} from '../utils/periodos';
import Aviso, { type TipoAviso } from '../components/atoms/Aviso';
import Esqueleto from '../components/molecules/Esqueleto';
import SelectorPeriodo from '../components/molecules/SelectorPeriodo';
import ResumenDia from '../components/molecules/ResumenDia';
import PanelMensaje from '../components/molecules/PanelMensaje';
import AccionesCita from '../components/molecules/AccionesCita';
import ListadoCitas from '../components/organisms/ListadoCitas';
import TablaCitasSheets from '../components/organisms/TablaCitasSheets';

type NuevoEstado = CambiarEstadoCitaRequest['estado'];
type ModoVista = 'hoja' | 'tarjetas';

/**
 * Página /agenda — Libro Clínico de Citas por Período.
 * Soporta filtrado por Día, Semana (eligiendo semana ISO), Mes, Año o Rango personalizado,
 * con vista principal tipo Google Sheets (filtros, ordenamiento, CSV) y vista de tarjetas.
 */
export default function Agenda() {
  const fechaInicial = hoy();
  const [tipoPeriodo, setTipoPeriodo] = useState<TipoPeriodo>('dia');
  const [rango, setRango] = useState<RangoFechas>({
    desde: fechaInicial,
    hasta: fechaInicial,
  });
  const [modoVista, setModoVista] = useState<ModoVista>('hoja');
  const [citas, setCitas] = useState<CitaResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [recargas, setRecargas] = useState(0);
  const [procesando, setProcesando] = useState<Record<string, NuevoEstado>>({});
  const [aviso, setAviso] = useState<{ tipo: TipoAviso; texto: string } | null>(null);

  const sesion = getSession();
  const puedeGestionarCitas = tienePermisoSesion(sesion, 'agenda:gestionar');

  useEffect(() => {
    let cancelado = false;
    const consulta =
      tipoPeriodo === 'dia' && rango.desde === rango.hasta
        ? listarCitasPorFecha(rango.desde)
        : listarCitasPorRango(rango.desde, rango.hasta);

    consulta
      .then((datos) => {
        if (cancelado) return;
        setCitas(datos);
        setErrorCarga(null);
      })
      .catch((error) => {
        if (!cancelado) setErrorCarga(mensajeDeError(error));
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [tipoPeriodo, rango.desde, rango.hasta, recargas]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  function cambiarPeriodo(nuevoTipo: TipoPeriodo, nuevoRango: RangoFechas) {
    setCargando(true);
    setErrorCarga(null);
    setTipoPeriodo(nuevoTipo);
    setRango(nuevoRango);
  }

  function recargar() {
    setCargando(true);
    setErrorCarga(null);
    setRecargas((n) => n + 1);
  }

  async function ejecutarAccion(cita: CitaResumen, nuevo: NuevoEstado) {
    if (
      nuevo === 'CANCELADA' &&
      !window.confirm(
        `¿Cancelar la cita de ${cita.pacienteNombre} a las ${horaLocal(cita.fechaInicio)}?`,
      )
    ) {
      return;
    }

    setProcesando((p) => ({ ...p, [cita.id]: nuevo }));
    setAviso(null);
    try {
      const actualizada = await cambiarEstadoCita(cita.id, { estado: nuevo });
      setCitas((lista) =>
        lista.map((c) => (c.id === actualizada.id ? { ...c, estado: actualizada.estado } : c)),
      );
      setAviso({
        tipo: 'ok',
        texto: `Cita ${actualizada.codigo} de ${cita.pacienteNombre} marcada como ${ESTADOS[actualizada.estado].etiqueta.toLowerCase()}.`,
      });
    } catch (error) {
      setAviso({ tipo: 'error', texto: mensajeDeError(error) });
    } finally {
      setProcesando((p) => {
        const resto = { ...p };
        delete resto[cita.id];
        return resto;
      });
    }
  }

  const ordenadas = useMemo(
    () =>
      [...citas].sort(
        (a, b) => new Date(a.fechaInicio).getTime() - new Date(b.fechaInicio).getTime(),
      ),
    [citas],
  );

  const subtituloPeriodo = useMemo(() => {
    if (tipoPeriodo === 'dia') return fechaLarga(rango.desde);
    if (tipoPeriodo === 'semana') {
      const iso = obtenerSemanaIso(rango.desde);
      return `Semana ${iso.semana} de ${iso.anio} · ${formatearDiaMesCorto(rango.desde)} al ${formatearDiaMesCorto(rango.hasta)}`;
    }
    if (tipoPeriodo === 'mes') {
      const [a, m] = rango.desde.split('-').map(Number);
      return `${NOMBRES_MESES[m - 1]} de ${a}`;
    }
    if (tipoPeriodo === 'anio') {
      return `Resumen anual ${rango.desde.slice(0, 4)}`;
    }
    return `Período del ${formatearDiaMesCorto(rango.desde)} al ${formatearDiaMesCorto(rango.hasta)}`;
  }, [tipoPeriodo, rango]);

  const nombreExportacion = `citamed-agenda-${tipoPeriodo}-${rango.desde}${
    rango.desde !== rango.hasta ? `-a-${rango.hasta}` : ''
  }`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-tinta)]">Agenda de citas</h1>
          <p className="text-sm text-[var(--color-tinta-terciaria)]">{subtituloPeriodo}</p>
        </div>

        {/* Interruptor Hoja de cálculo vs Tarjetas */}
        <div className="inline-flex w-fit rounded-lg border border-[var(--borde-sutil)] bg-[var(--color-inset)] p-1">
          <button
            type="button"
            onClick={() => setModoVista('hoja')}
            className={`btn-tactil inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              modoVista === 'hoja'
                ? 'bg-[var(--color-superficie)] text-clinica-700 shadow-xs'
                : 'text-[var(--color-tinta-secundaria)] hover:text-[var(--color-tinta)]'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Hoja de cálculo
          </button>
          <button
            type="button"
            onClick={() => setModoVista('tarjetas')}
            className={`btn-tactil inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              modoVista === 'tarjetas'
                ? 'bg-[var(--color-superficie)] text-clinica-700 shadow-xs'
                : 'text-[var(--color-tinta-secundaria)] hover:text-[var(--color-tinta)]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Tarjetas
          </button>
        </div>
      </div>

      <SelectorPeriodo
        tipo={tipoPeriodo}
        rango={rango}
        cargando={cargando}
        onCambiarPeriodo={cambiarPeriodo}
        onRecargar={recargar}
      />

      {USANDO_MOCKS && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200/80">
          Mostrando <strong>datos de prueba</strong>. Para conectar con tu servidor configura{' '}
          <code>VITE_USE_MOCKS=false</code>.
        </p>
      )}

      {!cargando && !errorCarga && <ResumenDia citas={citas} />}

      {aviso && <Aviso tipo={aviso.tipo} texto={aviso.texto} />}

      {cargando ? (
        <Esqueleto />
      ) : errorCarga ? (
        <PanelMensaje
          tipo="error"
          titulo={errorCarga}
          accion={{ texto: 'Reintentar', onClick: recargar }}
        />
      ) : ordenadas.length === 0 ? (
        <PanelMensaje
          tipo="vacio"
          titulo="No hay citas registradas en este período"
          detalle="Cambia a otro día, semana, mes o año, o agenda una nueva cita desde el calendario."
        />
      ) : modoVista === 'hoja' ? (
        <TablaCitasSheets
          citas={ordenadas}
          nombreExportacion={nombreExportacion}
          renderAcciones={
            puedeGestionarCitas
              ? (c) => (
                  <AccionesCita cita={c} enCurso={procesando[c.id]} onAccion={ejecutarAccion} />
                )
              : undefined
          }
        />
      ) : (
        <ListadoCitas
          citas={ordenadas}
          renderAcciones={
            puedeGestionarCitas
              ? (c) => (
                  <AccionesCita cita={c} enCurso={procesando[c.id]} onAccion={ejecutarAccion} />
                )
              : undefined
          }
        />
      )}
    </div>
  );
}
