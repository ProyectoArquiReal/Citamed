import { useEffect, useMemo, useState } from "react";
import { ClipboardList, Package, RefreshCw } from "lucide-react";
import type { Insumo, ReponerInsumoRequest } from "../types/inventario";
import { listarInsumos, reponerInsumo, MENSAJES_INVENTARIO } from "../services/inventarioService";
import { mensajeDeError, USANDO_MOCKS } from "../services/citasService";
import { getSession } from "../services/authService";
import { formatearUnidadMedida } from "../utils/stock";
import Aviso, { type TipoAviso } from "../components/atoms/Aviso";
import Esqueleto from "../components/molecules/Esqueleto";
import PanelMensaje from "../components/molecules/PanelMensaje";
import ResumenInventario from "../components/molecules/ResumenInventario";
import FormReposicion from "../components/molecules/FormReposicion";
import TablaInventario from "../components/organisms/TablaInventario";
import EditorReceta from "../components/organisms/EditorReceta";

type Pestana = "insumos" | "recetas";

// Página /inventario — Top 15 Insumos Críticos y Recetas (T3.5 - ACM-24, v0.2.0).
// Contabilidad en 2 fases: Stock Disponible Real = Stock Físico − Stock Comprometido.
export default function Inventario() {
  // Ambos roles pueden CONSULTAR; solo ADMIN_BODEGA repone y edita recetas.
  // (La UI solo oculta controles: la autorización real la valida el backend con el JWT → 403).
  const puedeEditar = getSession()?.role === "ADMIN_BODEGA";

  const [pestana, setPestana] = useState<Pestana>("insumos");
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [recargas, setRecargas] = useState(0);
  const [insumoAReponer, setInsumoAReponer] = useState<Insumo | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errorReposicion, setErrorReposicion] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: TipoAviso; texto: string } | null>(null);

  useEffect(() => {
    let cancelado = false;
    listarInsumos()
      .then((datos) => {
        if (cancelado) return;
        setInsumos(datos);
        setErrorCarga(null);
      })
      .catch((e) => {
        if (!cancelado) setErrorCarga(mensajeDeError(e, MENSAJES_INVENTARIO));
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [recargas]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  function recargar() {
    setCargando(true);
    setErrorCarga(null);
    setRecargas((n) => n + 1);
  }

  // Los que requieren reposición primero (lo urgente arriba), luego por nombre.
  const ordenados = useMemo(
    () =>
      [...insumos].sort(
        (a, b) => Number(b.alertaReposicion) - Number(a.alertaReposicion) || a.nombre.localeCompare(b.nombre, "es"),
      ),
    [insumos],
  );

  function abrirReposicion(insumo: Insumo) {
    setErrorReposicion(null);
    setInsumoAReponer(insumo);
  }

  async function guardarReposicion(payload: ReponerInsumoRequest) {
    if (!insumoAReponer) return;
    setGuardando(true);
    setErrorReposicion(null);
    try {
      // Se reemplaza el insumo con lo que devuelve el backend (saldos y alerta recalculados allá).
      const actualizado = await reponerInsumo(insumoAReponer.id, payload);
      setInsumos((lista) => lista.map((i) => (i.id === actualizado.id ? actualizado : i)));
      setInsumoAReponer(null);
      setAviso({
        tipo: "ok",
        texto: `+${payload.cantidad} ${formatearUnidadMedida(actualizado.unidadMedida, payload.cantidad)} de ${actualizado.nombre}. Disponible real: ${actualizado.stockDisponibleReal}.`,
      });
    } catch (e) {
      // El error se muestra dentro del formulario para no perder lo escrito.
      setErrorReposicion(mensajeDeError(e, MENSAJES_INVENTARIO));
    } finally {
      setGuardando(false);
    }
  }

  const clasePestana = (p: Pestana) =>
    `flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
      pestana === p ? "bg-white text-clinica-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
    }`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventario</h1>
          <p className="text-slate-500">Top 15 insumos críticos · Disponible real = Físico − Comprometido</p>
        </div>
        {pestana === "insumos" && (
          <button onClick={recargar} disabled={cargando} className="self-start rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-50 sm:self-auto" aria-label="Actualizar inventario">
            <RefreshCw className={`h-4 w-4 ${cargando ? "animate-spin" : ""}`} />
          </button>
        )}
      </div>

      {USANDO_MOCKS && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 ring-1 ring-amber-200">
          Mostrando <strong>datos de prueba</strong>. Para usar la API real pon <code>VITE_USE_MOCKS=false</code> en <code>.env</code>.
        </p>
      )}
      {!puedeEditar && (
        <p className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
          Modo consulta: solo el Administrador de Bodega puede reponer stock o editar recetas.
        </p>
      )}

      <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist">
        <button role="tab" aria-selected={pestana === "insumos"} onClick={() => setPestana("insumos")} className={clasePestana("insumos")}>
          <Package className="h-4 w-4" />
          Insumos
        </button>
        <button role="tab" aria-selected={pestana === "recetas"} onClick={() => setPestana("recetas")} className={clasePestana("recetas")}>
          <ClipboardList className="h-4 w-4" />
          Recetas
        </button>
      </div>

      {aviso && <Aviso tipo={aviso.tipo} texto={aviso.texto} />}

      {cargando ? (
        <Esqueleto filas={4} />
      ) : errorCarga ? (
        <PanelMensaje tipo="error" titulo={errorCarga} accion={{ texto: "Reintentar", onClick: recargar }} />
      ) : pestana === "insumos" ? (
        insumos.length === 0 ? (
          <PanelMensaje tipo="vacio" titulo="No hay insumos registrados" />
        ) : (
          <>
            <ResumenInventario insumos={insumos} />
            <TablaInventario insumos={ordenados} onReponer={puedeEditar ? abrirReposicion : undefined} />
          </>
        )
      ) : (
        <EditorReceta insumos={insumos} puedeEditar={puedeEditar} />
      )}

      {insumoAReponer && (
        <FormReposicion
          insumo={insumoAReponer}
          guardando={guardando}
          error={errorReposicion}
          onGuardar={guardarReposicion}
          onCerrar={() => !guardando && setInsumoAReponer(null)}
        />
      )}
    </div>
  );
}
