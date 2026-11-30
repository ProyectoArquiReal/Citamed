import { useEffect, useState } from 'react';
import {
  ConflictoAgendaError,
  crearCita,
  listarEspecialistas,
  listarServicios,
  USANDO_MOCKS,
} from '../../services/citasService';
import { listarInsumos, obtenerReceta } from '../../services/inventarioService';
import { FRANJAS_HORARIAS_MOCK } from '../../mocks/agendaMock';
import type {
  CitaResumen,
  Especialista,
  Servicio,
} from '../../types/agenda';
import {
  construirFechaInicioIso,
  formatearFechaCorta,
  obtenerFechasProximosDias,
} from '../../utils/fechas';
import {
  evaluarDisponibilidadReceta,
  type EstadoDisponibilidadReceta,
} from '../../utils/stock';
import TarjetaComprobanteCita from './TarjetaComprobanteCita';

type PasoFlujo = 1 | 2 | 3;
type EstadoStockServicio =
  | 'SIN_INSUMOS'
  | 'VERIFICANDO'
  | EstadoDisponibilidadReceta;

const ETIQUETAS_STOCK: Record<EstadoStockServicio, string> = {
  SIN_INSUMOS: 'Sin insumos',
  VERIFICANDO: 'Verificando stock...',
  DISPONIBLE: 'Stock disponible',
  INSUFICIENTE: 'Stock insuficiente',
  NO_VERIFICADO: 'Stock no verificado',
};

const CLASES_STOCK: Record<EstadoStockServicio, string> = {
  SIN_INSUMOS: 'text-slate-400',
  VERIFICANDO: 'text-slate-400',
  DISPONIBLE: 'font-medium text-emerald-700',
  INSUFICIENTE: 'font-medium text-red-700',
  NO_VERIFICADO: 'font-medium text-amber-700',
};

const DIRECCION_CONSULTORIO_MOCK = 'Dirección de prueba, Quito, Ecuador';

export default function FlujoAgendar() {
  const [pasoActual, setPasoActual] = useState<PasoFlujo>(1);

  // El servicio selecciona la API real o los mocks según VITE_USE_MOCKS.
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [especialistas, setEspecialistas] = useState<Especialista[]>([]);
  const [cargandoCatalogos, setCargandoCatalogos] = useState(true);
  const [stockPorServicio, setStockPorServicio] = useState<
    Record<string, EstadoStockServicio>
  >({});

  // Estado seleccionado en los 3 pasos.
  const [servicioSeleccionado, setServicioSeleccionado] = useState<Servicio | null>(null);
  const [especialistaSeleccionado, setEspecialistaSeleccionado] = useState<Especialista | null>(null);

  const fechasDisponibles = obtenerFechasProximosDias(5);
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>(fechasDisponibles[0] ?? '');
  const [franjaSeleccionada, setFranjaSeleccionada] = useState<string>('');

  // Datos del paciente (Paso 3).
  const [pacienteNombre, setPacienteNombre] = useState('');
  const [pacienteTelefono, setPacienteTelefono] = useState('');
  const [pacienteDocumento, setPacienteDocumento] = useState('');

  // Estado de envío y confirmación.
  const [enviando, setEnviando] = useState(false);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);
  const [citaConfirmada, setCitaConfirmada] = useState<CitaResumen | null>(null);

  useEffect(() => {
    let activo = true;

    async function cargarDisponibilidadStock(dataServicios: Servicio[]) {
      const procedimientos = dataServicios.filter(
        (servicio) => servicio.tipo === 'PROCEDIMIENTO',
      );
      const estadosIniciales: Record<string, EstadoStockServicio> = {};

      dataServicios.forEach((servicio) => {
        estadosIniciales[servicio.id] =
          servicio.tipo === 'VALORACION' ? 'SIN_INSUMOS' : 'VERIFICANDO';
      });
      setStockPorServicio(estadosIniciales);

      if (procedimientos.length === 0) return;

      try {
        const insumos = await listarInsumos();
        const recetas = await Promise.all(
          procedimientos.map((servicio) => obtenerReceta(servicio.id)),
        );

        if (!activo) return;

        const estadosActualizados = { ...estadosIniciales };
        procedimientos.forEach((servicio, indice) => {
          estadosActualizados[servicio.id] = evaluarDisponibilidadReceta(
            recetas[indice],
            insumos,
          );
        });
        setStockPorServicio(estadosActualizados);
      } catch {
        if (!activo) return;

        const estadosActualizados = { ...estadosIniciales };
        procedimientos.forEach((servicio) => {
          estadosActualizados[servicio.id] = 'NO_VERIFICADO';
        });
        setStockPorServicio(estadosActualizados);
      }
    }

    async function cargarCatalogos() {
      setCargandoCatalogos(true);
      try {
        const [dataServicios, dataEspecialistas] = await Promise.all([
          listarServicios(),
          listarEspecialistas(),
        ]);

        if (!activo) return;
        setServicios(dataServicios);
        setEspecialistas(dataEspecialistas);
        await cargarDisponibilidadStock(dataServicios);
      } catch {
        if (!activo) return;
        setServicios([]);
        setEspecialistas([]);
        setStockPorServicio({});
        setErrorMensaje('No se pudieron cargar los servicios y especialistas. Verifica la conexión con el servidor.');
      } finally {
        if (activo) setCargandoCatalogos(false);
      }
    }

    cargarCatalogos();

    return () => {
      activo = false;
    };
  }, []);

  const estadoStockSeleccionado = servicioSeleccionado
    ? stockPorServicio[servicioSeleccionado.id] ??
      (servicioSeleccionado.tipo === 'VALORACION' ? 'SIN_INSUMOS' : 'VERIFICANDO')
    : null;
  const puedeAvanzarPaso1 =
    Boolean(servicioSeleccionado) &&
    estadoStockSeleccionado !== 'INSUFICIENTE' &&
    estadoStockSeleccionado !== 'VERIFICANDO';
  const puedeAvanzarPaso2 = Boolean(
    especialistaSeleccionado && fechaSeleccionada && franjaSeleccionada
  );
  const puedeEnviarPaso3 =
    pacienteNombre.trim().length >= 2 && pacienteTelefono.trim().length >= 7;

  const manejarConfirmarCita = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMensaje(null);

    if (!servicioSeleccionado || !especialistaSeleccionado || !fechaSeleccionada || !franjaSeleccionada) {
      setErrorMensaje('Completa todos los pasos previos antes de confirmar la cita.');
      return;
    }

    if (stockPorServicio[servicioSeleccionado.id] === 'INSUFICIENTE') {
      setErrorMensaje('No se puede agendar este procedimiento porque el stock disponible es insuficiente.');
      return;
    }

    if (!puedeEnviarPaso3) {
      setErrorMensaje('Ingresa el nombre completo y un teléfono válido del paciente.');
      return;
    }

    const payload = {
      fechaInicio: construirFechaInicioIso(fechaSeleccionada, franjaSeleccionada),
      pacienteNombre: pacienteNombre.trim(),
      pacienteTelefono: pacienteTelefono.trim(),
      ...(pacienteDocumento.trim() ? { pacienteDocumento: pacienteDocumento.trim() } : {}),
      servicioId: servicioSeleccionado.id,
      especialistaId: especialistaSeleccionado.id,
    };

    setEnviando(true);
    try {
      const creada = await crearCita(payload);
      setCitaConfirmada(creada);
    } catch (error) {
      if (error instanceof ConflictoAgendaError) {
        setErrorMensaje(error.message);
      } else {
        setErrorMensaje('No se pudo registrar la cita. Verifica la conexión con el servidor.');
      }
    } finally {
      setEnviando(false);
    }
  };

  const reiniciarFlujo = () => {
    setCitaConfirmada(null);
    setErrorMensaje(null);
    setServicioSeleccionado(null);
    setEspecialistaSeleccionado(null);
    setFranjaSeleccionada('');
    setPacienteNombre('');
    setPacienteTelefono('');
    setPacienteDocumento('');
    setPasoActual(1);
  };

  if (citaConfirmada) {
    return (
      <div className="mx-auto max-w-2xl">
        <TarjetaComprobanteCita
          cita={citaConfirmada}
          direccionConsultorio={DIRECCION_CONSULTORIO_MOCK}
        />
        <button
          type="button"
          onClick={reiniciarFlujo}
          className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Agendar otra cita
        </button>
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Agendar nueva cita</h1>
          <p className="text-sm text-slate-600">
            Flujo guiado en 3 pasos: servicio, agenda y datos del paciente.
          </p>
        </div>
        {USANDO_MOCKS && (
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
            Modo prueba (mocks de contrato)
          </span>
        )}
      </header>

      {/* Indicador de 3 pasos */}
      <nav aria-label="Progreso del agendamiento" className="grid grid-cols-3 gap-2">
        {[
          { num: 1 as const, label: '1. Servicio' },
          { num: 2 as const, label: '2. Fecha y especialista' },
          { num: 3 as const, label: '3. Paciente' },
        ].map((step) => {
          const activo = pasoActual === step.num;
          const completado = pasoActual > step.num;
          return (
            <button
              key={step.num}
              type="button"
              onClick={() => {
                if (step.num === 1) setPasoActual(1);
                if (step.num === 2 && puedeAvanzarPaso1) setPasoActual(2);
                if (step.num === 3 && puedeAvanzarPaso1 && puedeAvanzarPaso2) setPasoActual(3);
              }}
              className={`rounded-lg border px-3 py-2 text-left text-sm font-medium transition ${
                activo
                  ? 'border-blue-600 bg-blue-50 text-blue-900'
                  : completado
                    ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              {step.label}
            </button>
          );
        })}
      </nav>

      {errorMensaje && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMensaje}
        </div>
      )}

      {/* PASO 1: Selección de servicio */}
      {pasoActual === 1 && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Paso 1: Selecciona el servicio clínico
          </h2>

          {cargandoCatalogos ? (
            <p className="text-sm text-slate-500">Cargando servicios...</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {servicios.map((srv) => {
                const seleccionado = servicioSeleccionado?.id === srv.id;
                const estadoStock =
                  stockPorServicio[srv.id] ??
                  (srv.tipo === 'VALORACION' ? 'SIN_INSUMOS' : 'VERIFICANDO');
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => {
                      setServicioSeleccionado(srv);
                      setErrorMensaje(null);
                    }}
                    className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                      seleccionado
                        ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-500">
                          {srv.codigo}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {srv.tipo}
                        </span>
                      </div>
                      <h3 className="mt-1.5 font-semibold text-slate-900">{srv.nombre}</h3>
                      <p className="mt-1 text-xs text-slate-600">{srv.descripcion}</p>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-2.5 text-xs">
                      <div className="flex items-center justify-between text-slate-700">
                        <span>{srv.duracionMinutos} min</span>
                        <span className="font-semibold">${Number(srv.precioBase).toFixed(2)}</span>
                      </div>
                      {/* Espacio reservado para el indicador de stock/insumos de v0.2.0 */}
                      <div
                        data-slot="stock-indicator-v02"
                        className={`min-h-[18px] text-[11px] ${CLASES_STOCK[estadoStock]}`}
                      >
                        {ETIQUETAS_STOCK[estadoStock]}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={!puedeAvanzarPaso1}
              onClick={() => setPasoActual(2)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Continuar al paso 2
            </button>
          </div>
        </div>
      )}

      {/* PASO 2: Selección de especialista, fecha y franja horaria */}
      {pasoActual === 2 && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Paso 2: Elige especialista, fecha y franja horaria
          </h2>

          <div>
            <label className="block text-sm font-medium text-slate-700">Especialista</label>
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {especialistas.map((esp) => {
                const seleccionado = especialistaSeleccionado?.id === esp.id;
                return (
                  <button
                    key={esp.id}
                    type="button"
                    onClick={() => setEspecialistaSeleccionado(esp)}
                    className={`rounded-lg border p-3 text-left transition ${
                      seleccionado
                        ? 'border-blue-600 bg-blue-50/60'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <p className="font-medium text-slate-900">{esp.nombreCompleto}</p>
                    <p className="text-xs text-slate-600">{esp.especialidad}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Fecha</label>
            <div className="mt-2 flex flex-wrap gap-2">
              {fechasDisponibles.map((fecha) => {
                const activa = fechaSeleccionada === fecha;
                return (
                  <button
                    key={fecha}
                    type="button"
                    onClick={() => setFechaSeleccionada(fecha)}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${
                      activa
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {formatearFechaCorta(fecha)}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Franja horaria disponible
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {USANDO_MOCKS ? (
                FRANJAS_HORARIAS_MOCK.map((hora) => {
                  const activa = franjaSeleccionada === hora;
                  return (
                    <button
                      key={hora}
                      type="button"
                      onClick={() => setFranjaSeleccionada(hora)}
                      className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${
                        activa
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {hora}
                    </button>
                  );
                })
              ) : (
                <p role="status" className="text-sm text-slate-500">
                  La disponibilidad real aún no está integrada; no se pueden seleccionar franjas.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setPasoActual(1)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Volver al paso 1
            </button>
            <button
              type="button"
              disabled={!puedeAvanzarPaso2}
              onClick={() => setPasoActual(3)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Continuar al paso 3
            </button>
          </div>
        </div>
      )}

      {/* PASO 3: Datos del paciente y confirmación */}
      {pasoActual === 3 && (
        <form
          onSubmit={manejarConfirmarCita}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-lg font-semibold text-slate-900">
            Paso 3: Datos del paciente
          </h2>

          <div className="rounded-lg bg-slate-50 p-3.5 text-xs text-slate-700">
            <strong>Resumen:</strong> {servicioSeleccionado?.nombre} con{' '}
            <strong>{especialistaSeleccionado?.nombreCompleto}</strong> el{' '}
            <strong>{formatearFechaCorta(fechaSeleccionada)}</strong> a las{' '}
            <strong>{franjaSeleccionada}</strong>.
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="pacienteNombre" className="block text-sm font-medium text-slate-700">
                Nombre completo *
              </label>
              <input
                id="pacienteNombre"
                type="text"
                required
                value={pacienteNombre}
                onChange={(e) => setPacienteNombre(e.target.value)}
                placeholder="Ej. Laura Gómez"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pacienteTelefono" className="block text-sm font-medium text-slate-700">
                Teléfono *
              </label>
              <input
                id="pacienteTelefono"
                type="tel"
                required
                value={pacienteTelefono}
                onChange={(e) => setPacienteTelefono(e.target.value)}
                placeholder="Ej. +593987654321"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="pacienteDocumento"
                className="block text-sm font-medium text-slate-700"
              >
                Documento de identidad (opcional)
              </label>
              <input
                id="pacienteDocumento"
                type="text"
                value={pacienteDocumento}
                onChange={(e) => setPacienteDocumento(e.target.value)}
                placeholder="Ej. 1712345678"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setPasoActual(2)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Volver al paso 2
            </button>
            <button
              type="submit"
              disabled={!puedeEnviarPaso3 || enviando}
              className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {enviando ? 'Registrando cita...' : 'Confirmar cita'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}