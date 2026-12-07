import { useEffect, useMemo, useState } from 'react';
import {
  ConflictoAgendaError,
  crearCita,
  listarCitasPorFecha,
  listarCitasPorRango,
  listarEspecialistas,
  listarServicios,
  USANDO_MOCKS,
} from '../../services/citasService';
import { listarInsumos, obtenerReceta } from '../../services/inventarioService';
import { FRANJAS_HORARIAS_MOCK } from '../../mocks/agendaMock';
import { DIRECCION_CONSULTORIO_MOCK } from '../../mocks/comprobanteCita';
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
import { obtenerRangoMes } from '../../utils/periodos';
import {
  evaluarDisponibilidadReceta,
  type EstadoDisponibilidadReceta,
} from '../../utils/stock';
import {
  esTelefonoEcuadorValido,
  formatearTelefonoEcuadorE164,
  normalizarTelefonoEcuadorLocal,
  PREFIJO_TELEFONO_EC,
} from '../../utils/telefono';
import CalendarioMes from '../molecules/CalendarioMes';
import TarjetaComprobanteCita from './TarjetaComprobanteCita';

type PasoFlujo = 1 | 2 | 3;
type EstadoStockServicio =
  | 'SIN_INSUMOS'
  | 'VERIFICANDO'
  | EstadoDisponibilidadReceta;

type ResultadoCitasDia = {
  fecha: string;
  revision: number;
  citas: CitaResumen[];
  error?: string;
};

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

const ETIQUETAS_TIPO_SERVICIO: Record<Servicio['tipo'], string> = {
  VALORACION: 'VALORACIÓN',
  PROCEDIMIENTO: 'PROCEDIMIENTO',
};

const INTERVALO_FRANJA_MINUTOS = 30;
const ESTADOS_QUE_BLOQUEAN_HORARIO = new Set([
  'PENDIENTE_CONFIRMACION',
  'RESERVADA',
  'EN_ATENCION',
]);

function minutosDesdeMedianoche(hora: string): number {
  const [horas, minutos] = hora.split(':').map(Number);
  return horas * 60 + minutos;
}

function formatearHora(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return `${String(horas).padStart(2, '0')}:${String(resto).padStart(2, '0')}`;
}

function obtenerDiaSemana(fecha: string): number | null {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  if (![anio, mes, dia].every(Number.isFinite)) return null;
  return new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
}

function obtenerFranjasCandidatas(
  especialista: Especialista,
  fecha: string,
  duracionMinutos: number,
): string[] {
  const horario = especialista.horarioLaboral;
  if (!horario) return [];

  const diaSemana = obtenerDiaSemana(fecha);
  if (diaSemana === null || !horario.dias.includes(diaSemana)) return [];

  const inicio = minutosDesdeMedianoche(horario.inicio);
  const fin = minutosDesdeMedianoche(horario.fin);
  if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin <= inicio) return [];

  if (USANDO_MOCKS) {
    return FRANJAS_HORARIAS_MOCK.filter((hora) => {
      const inicioFranja = minutosDesdeMedianoche(hora);
      return inicioFranja >= inicio && inicioFranja + duracionMinutos <= fin;
    });
  }

  const franjas: string[] = [];
  for (
    let inicioFranja = inicio;
    inicioFranja + duracionMinutos <= fin;
    inicioFranja += INTERVALO_FRANJA_MINUTOS
  ) {
    franjas.push(formatearHora(inicioFranja));
  }
  return franjas;
}

function estaFranjaOcupada(
  hora: string,
  fecha: string,
  duracionMinutos: number,
  especialistaId: string,
  citas: CitaResumen[],
): boolean {
  const inicioPropuesto = Date.parse(construirFechaInicioIso(fecha, hora));
  const finPropuesto = inicioPropuesto + duracionMinutos * 60_000;

  return citas.some((cita) => {
    if (
      !ESTADOS_QUE_BLOQUEAN_HORARIO.has(cita.estado) ||
      cita.especialista.id !== especialistaId
    ) {
      return false;
    }

    return (
      inicioPropuesto < Date.parse(cita.fechaFin) &&
      Date.parse(cita.fechaInicio) < finPropuesto
    );
  });
}

export default function FlujoAgendar() {
  const [pasoActual, setPasoActual] = useState<PasoFlujo>(1);

  // El servicio elige API o mocks exclusivamente con VITE_USE_MOCKS.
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
  const [revisionConsulta, setRevisionConsulta] = useState(0);
  const [resultadoCitasDia, setResultadoCitasDia] = useState<ResultadoCitasDia | null>(null);
  const [citasMesCalendario, setCitasMesCalendario] = useState<CitaResumen[]>([]);
  const [mesCalendario, setMesCalendario] = useState(() => {
    const [a, m] = (fechasDisponibles[0] ?? '2026-12-01').split('-').map(Number);
    return { anio: a || new Date().getFullYear(), mes: m || new Date().getMonth() + 1 };
  });

  // Datos del paciente (Paso 2).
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

  useEffect(() => {
    if (pasoActual !== 3 || !fechaSeleccionada) return;

    let activo = true;
    listarCitasPorFecha(fechaSeleccionada)
      .then((citas) => {
        if (!activo) return;
        setResultadoCitasDia({ fecha: fechaSeleccionada, revision: revisionConsulta, citas });
      })
      .catch(() => {
        if (!activo) return;
        setResultadoCitasDia({
          fecha: fechaSeleccionada,
          revision: revisionConsulta,
          citas: [],
          error: 'No se pudo consultar la agenda de esta fecha. Intenta de nuevo antes de elegir un horario.',
        });
      });

    return () => {
      activo = false;
    };
  }, [pasoActual, fechaSeleccionada, revisionConsulta]);

  // Carga las citas del mes visible para mostrar indicadores de ocupación en el calendario.
  useEffect(() => {
    if (pasoActual !== 3 || typeof listarCitasPorRango !== 'function') return;
    let activo = true;
    const { desde, hasta } = obtenerRangoMes(mesCalendario.anio, mesCalendario.mes);
    listarCitasPorRango(desde, hasta)
      .then((citas) => {
        if (activo) setCitasMesCalendario(citas);
      })
      .catch(() => {
        if (activo) setCitasMesCalendario([]);
      });
    return () => {
      activo = false;
    };
  }, [pasoActual, mesCalendario.anio, mesCalendario.mes, revisionConsulta]);

  // Cuenta citas activas por fecha (filtradas por el especialista seleccionado si hay uno).
  const citasPorFechaCalendario = useMemo(() => {
    const conteo: Record<string, number> = {};
    citasMesCalendario.forEach((cita) => {
      if (!ESTADOS_QUE_BLOQUEAN_HORARIO.has(cita.estado)) return;
      if (especialistaSeleccionado && cita.especialista.id !== especialistaSeleccionado.id) {
        return;
      }
      const fechaDia = cita.fechaInicio.slice(0, 10);
      conteo[fechaDia] = (conteo[fechaDia] ?? 0) + 1;
    });
    return conteo;
  }, [citasMesCalendario, especialistaSeleccionado]);

  const resultadoCitasActual =
    resultadoCitasDia?.fecha === fechaSeleccionada &&
    resultadoCitasDia.revision === revisionConsulta
      ? resultadoCitasDia
      : null;
  const citasDelDia = resultadoCitasActual?.citas ?? [];
  const cargandoCitasDelDia = pasoActual === 3 && !resultadoCitasActual;
  const citasDelDiaCargadas = Boolean(resultadoCitasActual && !resultadoCitasActual.error);
  const errorDisponibilidad = resultadoCitasActual?.error ?? null;

  const estadoStockSeleccionado = servicioSeleccionado
    ? stockPorServicio[servicioSeleccionado.id] ??
      (servicioSeleccionado.tipo === 'VALORACION' ? 'SIN_INSUMOS' : 'VERIFICANDO')
    : null;
  const puedeAvanzarServicio =
    Boolean(servicioSeleccionado) &&
    estadoStockSeleccionado !== 'INSUFICIENTE' &&
    estadoStockSeleccionado !== 'VERIFICANDO';
  const telefonoInvalido =
    pacienteTelefono.length > 0 && !esTelefonoEcuadorValido(pacienteTelefono);
  const puedeEnviarDatosPaciente =
    pacienteNombre.trim().length >= 2 && esTelefonoEcuadorValido(pacienteTelefono);
  const puedeAvanzarPaciente = puedeAvanzarServicio && puedeEnviarDatosPaciente;
  const franjasCandidatas =
    servicioSeleccionado && especialistaSeleccionado
      ? obtenerFranjasCandidatas(
          especialistaSeleccionado,
          fechaSeleccionada,
          servicioSeleccionado.duracionMinutos,
        )
      : [];
  const puedeConfirmarCita = Boolean(
    puedeAvanzarPaciente &&
      especialistaSeleccionado &&
      fechaSeleccionada &&
      franjaSeleccionada &&
      !cargandoCitasDelDia &&
      citasDelDiaCargadas &&
      !errorDisponibilidad &&
      franjasCandidatas.includes(franjaSeleccionada) &&
      !estaFranjaOcupada(
        franjaSeleccionada,
        fechaSeleccionada,
        servicioSeleccionado?.duracionMinutos ?? 0,
        especialistaSeleccionado?.id ?? '',
        citasDelDia,
      ),
  );

  const manejarConfirmarCita = async () => {
    setErrorMensaje(null);

    if (
      !servicioSeleccionado ||
      !especialistaSeleccionado ||
      !fechaSeleccionada ||
      !franjaSeleccionada ||
      !puedeEnviarDatosPaciente
    ) {
      setErrorMensaje('Completa los datos del paciente y selecciona un horario disponible.');
      return;
    }

    if (stockPorServicio[servicioSeleccionado.id] === 'INSUFICIENTE') {
      setErrorMensaje('No se puede agendar este procedimiento porque el stock disponible es insuficiente.');
      return;
    }

    if (!puedeConfirmarCita) {
      setFranjaSeleccionada('');
      setErrorMensaje(
        errorDisponibilidad ?? 'Ese horario ya no está disponible. Selecciona otra franja.',
      );
      return;
    }

    const payload = {
      fechaInicio: construirFechaInicioIso(fechaSeleccionada, franjaSeleccionada),
      pacienteNombre: pacienteNombre.trim(),
      pacienteTelefono: formatearTelefonoEcuadorE164(pacienteTelefono),
      ...(pacienteDocumento.trim() ? { pacienteDocumento: pacienteDocumento.trim() } : {}),
      servicioId: servicioSeleccionado.id,
      especialistaId: especialistaSeleccionado.id,
    };

    setEnviando(true);
    try {
      const creada = await crearCita(payload);
      setCitaConfirmada(creada);
    } catch (error) {
      // El 409 es la validación final ante concurrencia; una reserva rechazada nunca genera comprobante.
      if (error instanceof ConflictoAgendaError) {
        setErrorMensaje(error.message);
        setFranjaSeleccionada('');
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
    setResultadoCitasDia(null);
    setRevisionConsulta(0);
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
          { num: 2 as const, label: '2. Paciente' },
          { num: 3 as const, label: '3. Fecha y especialista' },
        ].map((step) => {
          const activo = pasoActual === step.num;
          const completado = pasoActual > step.num;
          return (
            <button
              key={step.num}
              type="button"
              onClick={() => {
                if (step.num === 1) setPasoActual(1);
                if (step.num === 2 && puedeAvanzarServicio) setPasoActual(2);
                if (step.num === 3 && puedeAvanzarPaciente) {
                  setRevisionConsulta((revision) => revision + 1);
                  setPasoActual(3);
                }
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
            Selecciona un servicio clínico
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
                          {ETIQUETAS_TIPO_SERVICIO[srv.tipo]}
                        </span>
                      </div>
                      <h3 className="mt-1.5 font-semibold text-slate-900">{srv.nombre}</h3>
                      <p className="mt-1 text-xs text-slate-600">{srv.descripcion}</p>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-2.5 text-xs">
                      <div className="flex items-center text-slate-700">
                        <span className="font-semibold">
                          ${Number(srv.precioBase).toFixed(2)} · {srv.duracionMinutos} min
                        </span>
                      </div>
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
              disabled={!puedeAvanzarServicio}
              onClick={() => setPasoActual(2)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Continuar
            </button>
          </div>
        </div>
      )}

      {/* PASO 2: Datos del paciente */}
      {pasoActual === 2 && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Ingresa los datos del paciente
          </h2>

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
              <div className="mt-1 flex overflow-hidden rounded-lg border border-slate-300 focus-within:border-blue-600">
                <span
                  aria-label="Código de país Ecuador +593"
                  className="inline-flex select-none items-center gap-1.5 border-r border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700"
                >
                  <svg
                    viewBox="0 0 24 16"
                    className="h-4 w-6 shrink-0 rounded-[2px] ring-1 ring-black/10"
                    aria-hidden="true"
                  >
                    <rect width="24" height="8" y="0" fill="#FFDD00" />
                    <rect width="24" height="4" y="8" fill="#034EA2" />
                    <rect width="24" height="4" y="12" fill="#ED1C24" />
                    {/* Escudo de armas de Ecuador */}
                    <path d="M9 4.8 Q12 3.2 15 4.8 L13.8 5.6 Q12 4.9 10.2 5.6 Z" fill="#4B2E1E" />
                    <ellipse cx="12" cy="8.2" rx="2.3" ry="2.8" fill="#C99700" stroke="#7A5600" strokeWidth="0.4" />
                    <ellipse cx="12" cy="7.6" rx="1.5" ry="1.3" fill="#6EC1E4" />
                    <path d="M10.6 8.6 L12 6.9 L13.4 8.6 Z" fill="#FFFFFF" />
                    <path d="M10.4 8.6 Q12 9.8 13.6 8.6 L13.2 10.1 Q12 10.7 10.8 10.1 Z" fill="#2E7D32" />
                  </svg>
                  <span>{PREFIJO_TELEFONO_EC}</span>
                </span>
                <input
                  id="pacienteTelefono"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  required
                  value={pacienteTelefono}
                  onChange={(e) => setPacienteTelefono(normalizarTelefonoEcuadorLocal(e.target.value))}
                  placeholder="987654321"
                  aria-describedby="pacienteTelefonoAyuda"
                  aria-invalid={telefonoInvalido}
                  className="w-full min-w-0 bg-white px-3 py-2 text-sm focus:outline-none"
                />
              </div>
              <p
                id="pacienteTelefonoAyuda"
                className={`mt-1 text-xs ${telefonoInvalido ? 'text-rose-600' : 'text-slate-500'}`}
              >
                {telefonoInvalido
                  ? 'Ingresa 9 dígitos celulares iniciando en 9 (sin +593 ni 0 inicial).'
                  : '9 dígitos celulares iniciando en 9 (ej. 987654321).'}
              </p>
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
              onClick={() => setPasoActual(1)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cambiar servicio
            </button>
            <button
              type="button"
              disabled={!puedeAvanzarPaciente}
              onClick={() => {
                setRevisionConsulta((revision) => revision + 1);
                setPasoActual(3);
              }}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Continuar
            </button>
          </div>
        </div>
      )}

      {/* PASO 3: Fecha, especialista y confirmación */}
      {pasoActual === 3 && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Elige fecha, especialista y horario disponible
          </h2>

          <div className="rounded-lg bg-slate-50 p-3.5 text-xs text-slate-700">
            <strong>Paciente:</strong> {pacienteNombre.trim()} · <strong>Servicio:</strong>{' '}
            {servicioSeleccionado?.nombre}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Columna izquierda: Calendario mensual interactivo + accesos rápidos */}
            <div className="space-y-3 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="block text-sm font-semibold text-[var(--color-tinta)]">
                  Fecha en calendario
                </h3>
                <span className="font-mono text-xs text-clinica-700">
                  {formatearFechaCorta(fechaSeleccionada)}
                </span>
              </div>

              <CalendarioMes
                fechaSeleccionada={fechaSeleccionada}
                diasLaborales={especialistaSeleccionado?.horarioLaboral?.dias}
                citasPorFecha={citasPorFechaCalendario}
                onCambioMesVisible={(anio, mes) => setMesCalendario({ anio, mes })}
                onSeleccionarFecha={(fecha) => {
                  if (fecha !== fechaSeleccionada) {
                    setFechaSeleccionada(fecha);
                    setFranjaSeleccionada('');
                    setRevisionConsulta((revision) => revision + 1);
                  }
                }}
              />

              <div>
                <p className="mb-1.5 text-xs font-medium text-[var(--color-tinta-terciaria)]">
                  Próximos días rápidos
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {fechasDisponibles.map((fecha) => {
                    const activa = fechaSeleccionada === fecha;
                    const diaSemana = obtenerDiaSemana(fecha);
                    const trabajaEseDia =
                      !especialistaSeleccionado?.horarioLaboral ||
                      (diaSemana !== null && especialistaSeleccionado.horarioLaboral.dias.includes(diaSemana));
                    return (
                      <button
                        key={fecha}
                        type="button"
                        disabled={!trabajaEseDia}
                        aria-pressed={activa}
                        aria-label={`${formatearFechaCorta(fecha)}${trabajaEseDia ? '' : ', especialista no atiende'}`}
                        title={trabajaEseDia ? undefined : 'El especialista seleccionado no atiende este día'}
                        onClick={() => {
                          if (fecha !== fechaSeleccionada) {
                            setFechaSeleccionada(fecha);
                            setFranjaSeleccionada('');
                            setRevisionConsulta((revision) => revision + 1);
                          }
                        }}
                        className={`btn-tactil rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums ${
                          activa && trabajaEseDia
                            ? 'border-clinica-600 bg-clinica-600 text-white'
                            : trabajaEseDia
                              ? 'border-[var(--borde-control)] bg-[var(--color-superficie)] text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]'
                              : 'cursor-not-allowed border-transparent bg-[var(--color-inset)]/70 text-[var(--color-tinta-terciaria)] opacity-60'
                        }`}
                      >
                        {formatearFechaCorta(fecha)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Columna derecha: Especialista y horarios disponibles */}
            <div className="space-y-5 lg:col-span-6">
              <div>
                <h3 className="block text-sm font-semibold text-[var(--color-tinta)]">
                  Especialista
                </h3>
                <div className="mt-2 grid grid-cols-1 gap-2.5">
                  {especialistas.map((esp) => {
                    const seleccionado = especialistaSeleccionado?.id === esp.id;
                    return (
                      <button
                        key={esp.id}
                        type="button"
                        aria-pressed={seleccionado}
                        onClick={() => {
                          setEspecialistaSeleccionado(esp);
                          setFranjaSeleccionada('');
                        }}
                        className={`btn-tactil rounded-xl border p-3 text-left ${
                          seleccionado
                            ? 'border-clinica-600 bg-clinica-50/70 ring-1 ring-clinica-500/30'
                            : 'border-[var(--borde-sutil)] bg-[var(--color-superficie)] hover:border-[var(--borde-control)]'
                        }`}
                      >
                        <p className="font-semibold text-[var(--color-tinta)]">
                          {esp.nombreCompleto}
                        </p>
                        <p className="text-xs text-[var(--color-tinta-terciaria)]">
                          {esp.especialidad}
                        </p>
                        {esp.horarioLaboral && (
                          <p className="mt-1 font-mono text-[11px] text-clinica-700">
                            {esp.horarioLaboral.inicio} – {esp.horarioLaboral.fin}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="block text-sm font-semibold text-[var(--color-tinta)]">
                  Horarios disponibles
                </h3>
                {cargandoCitasDelDia && (
                  <p role="status" className="mt-2 text-sm text-[var(--color-tinta-terciaria)]">
                    Consultando la agenda...
                  </p>
                )}
                {errorDisponibilidad && (
                  <div
                    role="alert"
                    className="mt-2 flex flex-wrap items-center gap-3 text-sm text-rose-700"
                  >
                    <span>{errorDisponibilidad}</span>
                    <button
                      type="button"
                      onClick={() => setRevisionConsulta((revision) => revision + 1)}
                      className="font-semibold underline underline-offset-2"
                    >
                      Reintentar consulta
                    </button>
                  </div>
                )}
                {!especialistaSeleccionado && (
                  <p className="mt-2 text-sm text-[var(--color-tinta-terciaria)]">
                    Selecciona un especialista para consultar sus horarios.
                  </p>
                )}
                {especialistaSeleccionado &&
                  citasDelDiaCargadas &&
                  !errorDisponibilidad &&
                  franjasCandidatas.length === 0 && (
                    <p className="mt-2 text-sm text-[var(--color-tinta-terciaria)]">
                      Este especialista no atiende en la fecha seleccionada o no tiene un horario configurado.
                    </p>
                  )}
                {especialistaSeleccionado &&
                  citasDelDiaCargadas &&
                  !errorDisponibilidad &&
                  franjasCandidatas.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {franjasCandidatas.map((hora) => {
                        const activa = franjaSeleccionada === hora;
                        const ocupada = estaFranjaOcupada(
                          hora,
                          fechaSeleccionada,
                          servicioSeleccionado?.duracionMinutos ?? 0,
                          especialistaSeleccionado.id,
                          citasDelDia,
                        );
                        return (
                          <button
                            key={hora}
                            type="button"
                            aria-pressed={activa}
                            aria-label={ocupada ? `${hora}, horario ocupado` : hora}
                            disabled={ocupada || cargandoCitasDelDia}
                            onClick={() => {
                              setFranjaSeleccionada(hora);
                              setErrorMensaje(null);
                            }}
                            className={`btn-tactil rounded-lg border px-3 py-1.5 font-mono text-sm font-medium tabular-nums ${
                              ocupada
                                ? 'cursor-not-allowed border-[var(--borde-sutil)] bg-[var(--color-inset)] text-[var(--color-tinta-tenue)] line-through'
                                : activa
                                  ? 'border-clinica-600 bg-clinica-600 text-white'
                                  : 'border-[var(--borde-control)] bg-[var(--color-superficie)] text-[var(--color-tinta)] hover:border-clinica-500 hover:bg-clinica-50/40'
                            }`}
                            title={ocupada ? 'Horario ocupado para este especialista' : undefined}
                          >
                            {hora}
                            {ocupada ? ' · Ocupado' : ''}
                          </button>
                        );
                      })}
                      {franjasCandidatas.every((hora) =>
                        estaFranjaOcupada(
                          hora,
                          fechaSeleccionada,
                          servicioSeleccionado?.duracionMinutos ?? 0,
                          especialistaSeleccionado.id,
                          citasDelDia,
                        ),
                      ) && (
                        <p role="status" className="w-full text-sm text-[var(--color-tinta-terciaria)]">
                          No quedan horarios disponibles para esta fecha y especialista.
                        </p>
                      )}
                    </div>
                  )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setPasoActual(2)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Volver a datos del paciente
            </button>
            <button
              type="button"
              disabled={!puedeConfirmarCita || enviando}
              onClick={manejarConfirmarCita}
              className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {enviando ? 'Registrando cita...' : 'Confirmar cita'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
