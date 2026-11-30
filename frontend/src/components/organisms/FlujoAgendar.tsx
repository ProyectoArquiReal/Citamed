import { useEffect, useState } from 'react';
import {
  ConflictoAgendaError,
  crearCita,
  listarEspecialistas,
  listarCitasPorFecha,
  listarServicios,
} from '../../services/citasService';
import {
  ESPECIALISTAS_MOCK,
  FRANJAS_HORARIAS_MOCK,
  SERVICIOS_MOCK,
} from '../../mocks/agendaMock';
import TarjetaComprobanteCita, {
  DIRECCION_CONSULTORIO_MOCK,
} from './TarjetaComprobanteCita';
import type {
  CitaResumen,
  Especialista,
  EstadoCita,
  Servicio,
} from '../../types/agenda';
import {
  construirFechaInicioIso,
  formatearFechaCorta,
  obtenerFechasProximosDias,
} from '../../utils/fechas';

type PasoFlujo = 1 | 2 | 3;

const ESTADOS_CITA_ACTIVOS: EstadoCita[] = [
  'PENDIENTE_CONFIRMACION',
  'RESERVADA',
  'EN_ATENCION',
];

type ResultadoDisponibilidad =
  | { clave: string; citas: CitaResumen[] }
  | { clave: string; error: string };

function seCruzaConCitaActiva(
  fecha: string,
  hora: string,
  duracionMinutos: number,
  especialistaId: string,
  cita: CitaResumen,
): boolean {
  if (
    cita.especialista.id !== especialistaId ||
    !ESTADOS_CITA_ACTIVOS.includes(cita.estado)
  ) {
    return false;
  }

  const inicioNuevo = new Date(construirFechaInicioIso(fecha, hora)).getTime();
  const finNuevo = inicioNuevo + duracionMinutos * 60_000;
  const inicioExistente = new Date(cita.fechaInicio).getTime();
  const finExistente = new Date(cita.fechaFin).getTime();
  return inicioNuevo < finExistente && finNuevo > inicioExistente;
}

export default function FlujoAgendar() {
  const [pasoActual, setPasoActual] = useState<PasoFlujo>(1);

  // Catálogos (consumidos desde API con fallback a mocks mientras se integra el backend).
  const [servicios, setServicios] = useState<Servicio[]>(SERVICIOS_MOCK);
  const [especialistas, setEspecialistas] = useState<Especialista[]>(ESPECIALISTAS_MOCK);
  const [cargandoCatalogos, setCargandoCatalogos] = useState(true);
  const [usandoMocks, setUsandoMocks] = useState(false);

  // Estado seleccionado en los 3 pasos.
  const [servicioSeleccionado, setServicioSeleccionado] = useState<Servicio | null>(null);
  const [especialistaSeleccionado, setEspecialistaSeleccionado] = useState<Especialista | null>(null);

  const fechasDisponibles = obtenerFechasProximosDias(5);
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>(fechasDisponibles[0] ?? '');
  const [franjaSeleccionada, setFranjaSeleccionada] = useState<string>('');
  const [resultadoDisponibilidad, setResultadoDisponibilidad] = useState<ResultadoDisponibilidad | null>(null);
  const especialistaIdSeleccionado = especialistaSeleccionado?.id;
  const claveDisponibilidad = especialistaIdSeleccionado && fechaSeleccionada
    ? `${especialistaIdSeleccionado}:${fechaSeleccionada}`
    : null;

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

    async function cargarCatalogos() {
      setCargandoCatalogos(true);
      try {
        const [dataServicios, dataEspecialistas] = await Promise.all([
          listarServicios(),
          listarEspecialistas(),
        ]);

        if (!activo) return;
        if (dataServicios.length > 0) setServicios(dataServicios);
        if (dataEspecialistas.length > 0) setEspecialistas(dataEspecialistas);
        setUsandoMocks(false);
      } catch {
        // Si el backend aún no está disponible, se mantiene el contrato mock para avanzar con el flujo.
        if (!activo) return;
        setServicios(SERVICIOS_MOCK);
        setEspecialistas(ESPECIALISTAS_MOCK);
        setUsandoMocks(true);
      } finally {
        if (activo) setCargandoCatalogos(false);
      }
    }

    void cargarCatalogos();

    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    if (!claveDisponibilidad || !fechaSeleccionada) return;

    let activo = true;

    void listarCitasPorFecha(fechaSeleccionada)
      .then((citas) => {
        if (activo) {
          setResultadoDisponibilidad({ clave: claveDisponibilidad, citas });
        }
      })
      .catch(() => {
        if (activo) {
          setResultadoDisponibilidad({
            clave: claveDisponibilidad,
            error: 'No se pudo consultar la disponibilidad. Intenta de nuevo antes de continuar.',
          });
        }
      });

    return () => {
      activo = false;
    };
  }, [fechaSeleccionada, claveDisponibilidad]);

  const puedeAvanzarPaso1 = Boolean(servicioSeleccionado);
  const disponibilidadActual =
    claveDisponibilidad && resultadoDisponibilidad?.clave === claveDisponibilidad
      ? resultadoDisponibilidad
      : null;
  const citasDelDia = disponibilidadActual && 'citas' in disponibilidadActual
    ? disponibilidadActual.citas
    : [];
  const errorDisponibilidad = disponibilidadActual && 'error' in disponibilidadActual
    ? disponibilidadActual.error
    : null;
  const cargandoDisponibilidad = Boolean(claveDisponibilidad && !disponibilidadActual);
  const disponibilidadConsultadaPara =
    disponibilidadActual && 'citas' in disponibilidadActual ? disponibilidadActual.clave : null;
  const horariosOcupados = new Set(
    FRANJAS_HORARIAS_MOCK.filter((hora) =>
      especialistaSeleccionado && servicioSeleccionado
        ? citasDelDia.some((cita) =>
            seCruzaConCitaActiva(
              fechaSeleccionada,
              hora,
              servicioSeleccionado.duracionMinutos,
              especialistaSeleccionado.id,
              cita,
            ),
          )
        : false,
    ),
  );
  const puedeAvanzarPaso2 = Boolean(
    especialistaSeleccionado &&
      fechaSeleccionada &&
      franjaSeleccionada &&
      !horariosOcupados.has(franjaSeleccionada) &&
      disponibilidadConsultadaPara === claveDisponibilidad &&
      !cargandoDisponibilidad &&
      !errorDisponibilidad,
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
      // Si el backend devuelve 409 Conflict (solapamiento o stock insuficiente), se muestra al usuario.
      if (error instanceof ConflictoAgendaError) {
        setErrorMensaje(error.message);
      } else if (usandoMocks) {
        // Simulación local cuando aún no está conectado el endpoint POST /citas.
        const simulada: CitaResumen = {
          id: crypto.randomUUID ? crypto.randomUUID() : `cita-${Date.now()}`,
          codigo: 'CITA-SIM-01',
          fechaInicio: payload.fechaInicio,
          fechaFin: payload.fechaInicio,
          pacienteNombre: payload.pacienteNombre,
          pacienteTelefono: payload.pacienteTelefono,
          pacienteDocumento: payload.pacienteDocumento ?? null,
          estado: 'RESERVADA',
          servicio: {
            id: servicioSeleccionado.id,
            nombre: servicioSeleccionado.nombre,
            tipo: servicioSeleccionado.tipo,
          },
          especialista: {
            id: especialistaSeleccionado.id,
            nombreCompleto: especialistaSeleccionado.nombreCompleto,
          },
        };
        setCitaConfirmada(simulada);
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
        {usandoMocks && (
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
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => {
                      setServicioSeleccionado(srv);
                      setFranjaSeleccionada('');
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
                      <div
                        className="min-h-[18px] text-[11px] text-slate-400"
                      >
                        {srv.requiereInsumos ? 'Requiere insumos' : 'Sin insumos'}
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
              Continuar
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
            <p className="block text-sm font-medium text-slate-700">Especialista</p>
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {especialistas.map((esp) => {
                const seleccionado = especialistaSeleccionado?.id === esp.id;
                return (
                  <button
                    key={esp.id}
                    type="button"
                    onClick={() => {
                      setEspecialistaSeleccionado(esp);
                      setFranjaSeleccionada('');
                      setErrorMensaje(null);
                    }}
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
            <p className="block text-sm font-medium text-slate-700">Fecha</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {fechasDisponibles.map((fecha) => {
                const activa = fechaSeleccionada === fecha;
                return (
                  <button
                    key={fecha}
                    type="button"
                    onClick={() => {
                      setFechaSeleccionada(fecha);
                      setFranjaSeleccionada('');
                      setErrorMensaje(null);
                    }}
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
            <p className="block text-sm font-medium text-slate-700">
              Franja horaria disponible
            </p>
            {cargandoDisponibilidad && (
              <p role="status" className="mt-2 text-sm text-slate-500">
                Consultando horarios disponibles...
              </p>
            )}
            {errorDisponibilidad && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                {errorDisponibilidad}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              {FRANJAS_HORARIAS_MOCK.map((hora) => {
                const activa = franjaSeleccionada === hora;
                const ocupada = horariosOcupados.has(hora);
                return (
                  <button
                    key={hora}
                    type="button"
                    disabled={
                      !especialistaSeleccionado ||
                      !servicioSeleccionado ||
                      disponibilidadConsultadaPara !== claveDisponibilidad ||
                      ocupada ||
                      cargandoDisponibilidad ||
                      Boolean(errorDisponibilidad)
                    }
                    onClick={() => setFranjaSeleccionada(hora)}
                    aria-label={ocupada ? `${hora}, ocupado` : hora}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${
                      ocupada
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                        : activa
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {ocupada ? `${hora} · Ocupado` : hora}
                  </button>
                );
              })}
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
              onClick={() => {
                if (puedeAvanzarPaso2) setPasoActual(3);
              }}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Continuar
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
