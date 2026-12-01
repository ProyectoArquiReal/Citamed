import { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Package, Plus, RefreshCw } from 'lucide-react';
import type {
  ActualizarInsumoRequest,
  CrearInsumoRequest,
  Insumo,
  ReponerInsumoRequest,
} from '../types/inventario';
import {
  actualizarInsumo,
  crearInsumo,
  eliminarInsumo,
  listarInsumos,
  MENSAJES_INVENTARIO,
  reponerInsumo,
} from '../services/inventarioService';
import { mensajeDeError, USANDO_MOCKS } from '../services/citasService';
import { getSession, tienePermisoSesion } from '../services/authService';
import { formatearUnidadMedida } from '../utils/stock';
import Aviso, { type TipoAviso } from '../components/atoms/Aviso';
import Esqueleto from '../components/molecules/Esqueleto';
import PanelMensaje from '../components/molecules/PanelMensaje';
import ResumenInventario from '../components/molecules/ResumenInventario';
import FormReposicion from '../components/molecules/FormReposicion';
import FormProducto from '../components/molecules/FormProducto';
import TablaInventario from '../components/organisms/TablaInventario';
import EditorReceta from '../components/organisms/EditorReceta';

type Pestana = 'insumos' | 'recetas';

/**
 * Página /inventario — Gestión completa de productos/insumos críticos y recetas clínicas.
 * Contabilidad en 2 fases: Stock Disponible Real = Stock Físico − Stock Comprometido.
 */
export default function Inventario() {
  const puedeEditar = tienePermisoSesion(getSession(), 'inventario:gestionar');

  const [pestana, setPestana] = useState<Pestana>('insumos');
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [recargas, setRecargas] = useState(0);
  const [insumoAReponer, setInsumoAReponer] = useState<Insumo | null>(null);
  const [modalProductoAbierto, setModalProductoAbierto] = useState(false);
  const [insumoAEditar, setInsumoAEditar] = useState<Insumo | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);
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

  const ordenados = useMemo(
    () =>
      [...insumos].sort(
        (a, b) =>
          Number(b.alertaReposicion) - Number(a.alertaReposicion) ||
          a.nombre.localeCompare(b.nombre, 'es'),
      ),
    [insumos],
  );

  function abrirReposicion(insumo: Insumo) {
    setErrorModal(null);
    setInsumoAReponer(insumo);
  }

  async function guardarReposicion(payload: ReponerInsumoRequest) {
    if (!insumoAReponer) return;
    setGuardando(true);
    setErrorModal(null);
    try {
      const actualizado = await reponerInsumo(insumoAReponer.id, payload);
      setInsumos((lista) => lista.map((i) => (i.id === actualizado.id ? actualizado : i)));
      setInsumoAReponer(null);
      setAviso({
        tipo: 'ok',
        texto: `+${payload.cantidad} ${formatearUnidadMedida(actualizado.unidadMedida, payload.cantidad)} de ${actualizado.nombre}. Disponible real: ${actualizado.stockDisponibleReal}.`,
      });
    } catch (e) {
      setErrorModal(mensajeDeError(e, MENSAJES_INVENTARIO));
    } finally {
      setGuardando(false);
    }
  }

  async function manejarCrearProducto(payload: CrearInsumoRequest) {
    setGuardando(true);
    setErrorModal(null);
    try {
      const creado = await crearInsumo(payload);
      setInsumos((lista) => [...lista, creado]);
      setModalProductoAbierto(false);
      setAviso({
        tipo: 'ok',
        texto: `Producto "${creado.nombre}" añadido al inventario.`,
      });
    } catch (e) {
      setErrorModal(
        mensajeDeError(e, {
          ...MENSAJES_INVENTARIO,
          409: 'Ya existe un producto con ese SKU.',
        }),
      );
    } finally {
      setGuardando(false);
    }
  }

  async function manejarActualizarProducto(id: string, payload: ActualizarInsumoRequest) {
    setGuardando(true);
    setErrorModal(null);
    try {
      const actualizado = await actualizarInsumo(id, payload);
      setInsumos((lista) => lista.map((i) => (i.id === actualizado.id ? actualizado : i)));
      setInsumoAEditar(null);
      setModalProductoAbierto(false);
      setAviso({
        tipo: 'ok',
        texto: `Producto "${actualizado.nombre}" actualizado.`,
      });
    } catch (e) {
      setErrorModal(mensajeDeError(e, MENSAJES_INVENTARIO));
    } finally {
      setGuardando(false);
    }
  }

  async function manejarEliminarProducto(insumo: Insumo) {
    if (
      !window.confirm(
        `¿Eliminar "${insumo.nombre}" del inventario? Solo se permite si no tiene stock comprometido.`,
      )
    ) {
      return;
    }
    try {
      await eliminarInsumo(insumo.id);
      setInsumos((lista) => lista.filter((i) => i.id !== insumo.id));
      setAviso({ tipo: 'ok', texto: `Producto "${insumo.nombre}" eliminado del inventario.` });
    } catch (e) {
      setAviso({
        tipo: 'error',
        texto: mensajeDeError(e, {
          409: 'No se puede eliminar este producto porque tiene stock comprometido en citas activas.',
        }),
      });
    }
  }

  const clasePestana = (p: Pestana) =>
    `btn-tactil flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
      pestana === p
        ? 'bg-[var(--color-superficie)] text-clinica-700 shadow-xs'
        : 'text-[var(--color-tinta-secundaria)] hover:text-[var(--color-tinta)]'
    }`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-tinta)]">Inventario y productos</h1>
          <p className="text-sm text-[var(--color-tinta-terciaria)]">
            Disponible real = Físico − Comprometido · Control de productos y recetas clínicas
          </p>
        </div>
        {pestana === 'insumos' && (
          <div className="flex items-center gap-2">
            {puedeEditar && (
              <button
                type="button"
                onClick={() => {
                  setInsumoAEditar(null);
                  setErrorModal(null);
                  setModalProductoAbierto(true);
                }}
                className="btn-tactil inline-flex h-9 items-center gap-1.5 rounded-lg bg-clinica-600 px-3.5 text-xs font-semibold text-white hover:bg-clinica-700"
              >
                <Plus className="h-4 w-4" />
                Nuevo producto
              </button>
            )}
            <button
              type="button"
              onClick={recargar}
              disabled={cargando}
              className="btn-tactil flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)] disabled:opacity-50"
              aria-label="Actualizar inventario"
            >
              <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {USANDO_MOCKS && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200/80">
          Mostrando <strong>datos de prueba</strong>. Para usar la API real configura{' '}
          <code>VITE_USE_MOCKS=false</code>.
        </p>
      )}
      {!puedeEditar && (
        <p className="rounded-lg bg-[var(--color-inset)] px-3 py-2 text-xs text-[var(--color-tinta-secundaria)]">
          Modo consulta: necesitas el permiso <code>inventario:gestionar</code> para añadir, editar, eliminar o reponer productos.
        </p>
      )}

      <div className="inline-flex rounded-xl bg-[var(--color-inset)] p-1" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'insumos'}
          onClick={() => setPestana('insumos')}
          className={clasePestana('insumos')}
        >
          <Package className="h-4 w-4" />
          Insumos y productos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'recetas'}
          onClick={() => setPestana('recetas')}
          className={clasePestana('recetas')}
        >
          <ClipboardList className="h-4 w-4" />
          Recetas
        </button>
      </div>

      {aviso && <Aviso tipo={aviso.tipo} texto={aviso.texto} />}

      {cargando ? (
        <Esqueleto filas={4} />
      ) : errorCarga ? (
        <PanelMensaje
          tipo="error"
          titulo={errorCarga}
          accion={{ texto: 'Reintentar', onClick: recargar }}
        />
      ) : pestana === 'insumos' ? (
        insumos.length === 0 ? (
          <PanelMensaje tipo="vacio" titulo="No hay insumos registrados" />
        ) : (
          <>
            <ResumenInventario insumos={insumos} />
            <TablaInventario
              insumos={ordenados}
              onReponer={puedeEditar ? abrirReposicion : undefined}
              onEditar={
                puedeEditar
                  ? (insumo) => {
                      setInsumoAEditar(insumo);
                      setErrorModal(null);
                      setModalProductoAbierto(true);
                    }
                  : undefined
              }
              onEliminar={puedeEditar ? manejarEliminarProducto : undefined}
            />
          </>
        )
      ) : (
        <EditorReceta insumos={insumos} puedeEditar={puedeEditar} />
      )}

      {insumoAReponer && (
        <FormReposicion
          insumo={insumoAReponer}
          guardando={guardando}
          error={errorModal}
          onGuardar={guardarReposicion}
          onCerrar={() => !guardando && setInsumoAReponer(null)}
        />
      )}

      {modalProductoAbierto && (
        <FormProducto
          insumoEditar={insumoAEditar}
          guardando={guardando}
          error={errorModal}
          onCrear={manejarCrearProducto}
          onActualizar={manejarActualizarProducto}
          onCerrar={() => {
            if (!guardando) {
              setModalProductoAbierto(false);
              setInsumoAEditar(null);
            }
          }}
        />
      )}
    </div>
  );
}
