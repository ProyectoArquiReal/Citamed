import { useEffect, useMemo, useState } from "react";
import type { CambiarEstadoCitaRequest, CitaResumen } from "../types/agenda";
import { cambiarEstadoCita, listarCitasPorFecha, mensajeDeError, USANDO_MOCKS } from "../services/citasService";
import { ESTADOS } from "../constants/estados";
import { fechaLarga, horaLocal, hoy } from "../utils/fechas";
import Aviso, { type TipoAviso } from "../components/atoms/Aviso";
import Esqueleto from "../components/molecules/Esqueleto";
import SelectorFecha from "../components/molecules/SelectorFecha";
import ResumenDia from "../components/molecules/ResumenDia";
import PanelMensaje from "../components/molecules/PanelMensaje";
import AccionesCita from "../components/molecules/AccionesCita";
import ListadoCitas from "../components/organisms/ListadoCitas";

type NuevoEstado = CambiarEstadoCitaRequest["estado"];

// Página /agenda — Tablero Diario (T3.2 - ACM-11) + acciones Completar/Cancelar (T3.3 - ACM-12).
// La página solo maneja ESTADO y DATOS; la presentación vive en átomos/moléculas/organismos.
export default function Agenda() {
  const [fecha, setFecha] = useState(hoy());
  const [citas, setCitas] = useState<CitaResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [recargas, setRecargas] = useState(0);
  // Estado de UI POR FILA (id de cita → acción en curso): cada cita tiene su propio spinner
  // y la recepcionista puede seguir operando otras citas mientras una se procesa.
  const [procesando, setProcesando] = useState<Record<string, NuevoEstado>>({});
  const [aviso, setAviso] = useState<{ tipo: TipoAviso; texto: string } | null>(null);

  useEffect(() => {
    // Evita una race condition: si el usuario cambia de día rápido, la respuesta de la fecha
    // anterior puede llegar después; con `cancelado` se descarta y no pisa la fecha actual.
    let cancelado = false;
    listarCitasPorFecha(fecha)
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
  }, [fecha, recargas]);

  // El aviso verde/rojo desaparece solo a los 4 segundos.
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  function cambiarFecha(nueva: string) {
    if (!nueva || nueva === fecha) return;
    setCargando(true);
    setFecha(nueva);
  }

  function recargar() {
    setCargando(true);
    setErrorCarga(null);
    setRecargas((n) => n + 1);
  }

  // T3.3: PATCH /citas/:id/estado y actualización inmediata del tablero (sin recargar la página).
  async function ejecutarAccion(cita: CitaResumen, nuevo: NuevoEstado) {
    if (
      nuevo === "CANCELADA" &&
      !window.confirm(`¿Cancelar la cita de ${cita.pacienteNombre} a las ${horaLocal(cita.fechaInicio)}?`)
    ) {
      return;
    }

    setProcesando((p) => ({ ...p, [cita.id]: nuevo }));
    setAviso(null);
    try {
      const actualizada = await cambiarEstadoCita(cita.id, { estado: nuevo });
      // Se usa el estado que confirma el backend (fuente de verdad), no el que se pidió.
      setCitas((lista) => lista.map((c) => (c.id === actualizada.id ? { ...c, estado: actualizada.estado } : c)));
      setAviso({ tipo: "ok", texto: `Cita ${actualizada.codigo} de ${cita.pacienteNombre} marcada como ${ESTADOS[actualizada.estado].etiqueta.toLowerCase()}.` });
    } catch (error) {
      setAviso({ tipo: "error", texto: mensajeDeError(error) });
    } finally {
      setProcesando((p) => {
        const resto = { ...p };
        delete resto[cita.id];
        return resto;
      });
    }
  }

  // Orden cronológico por fechaInicio (la API no garantiza orden).
  const ordenadas = useMemo(
    () => [...citas].sort((a, b) => new Date(a.fechaInicio).getTime() - new Date(b.fechaInicio).getTime()),
    [citas],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Agenda del día</h1>
          <p className="text-slate-500">{fechaLarga(fecha)}</p>
        </div>
        <SelectorFecha fecha={fecha} cargando={cargando} onCambiarFecha={cambiarFecha} onRecargar={recargar} />
      </div>

      {USANDO_MOCKS && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 ring-1 ring-amber-200">
          Mostrando <strong>datos de prueba</strong>. Para usar la API real pon <code>VITE_USE_MOCKS=false</code> en <code>.env</code>.
        </p>
      )}

      {!cargando && !errorCarga && <ResumenDia citas={citas} />}

      {aviso && <Aviso tipo={aviso.tipo} texto={aviso.texto} />}

      {cargando ? (
        <Esqueleto />
      ) : errorCarga ? (
        <PanelMensaje tipo="error" titulo={errorCarga} accion={{ texto: "Reintentar", onClick: recargar }} />
      ) : ordenadas.length === 0 ? (
        <PanelMensaje tipo="vacio" titulo="No hay citas para este día" detalle="Elige otra fecha o agenda una nueva cita." />
      ) : (
        <ListadoCitas
          citas={ordenadas}
          renderAcciones={(c) => <AccionesCita cita={c} enCurso={procesando[c.id]} onAccion={ejecutarAccion} />}
        />
      )}
    </div>
  );
}
