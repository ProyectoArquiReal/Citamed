import { Fragment, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pencil,
  Plus,
  Search,
  Shield,
  X,
} from 'lucide-react';
import type {
  ActualizarUsuarioAdminPayload,
  DefinicionPermiso,
  UsuarioAdministrable,
} from '../../types/admin';
import type { PermisoSistema, UserRole } from '../../types/auth';

const USUARIOS_POR_PAGINA = 10;

type FiltroUsuarios = 'TODOS' | 'INACTIVOS' | UserRole;

export interface DatosNuevoUsuario {
  nombreCompleto: string;
  email: string;
  password: string;
  rol: UserRole;
}

interface PanelUsuariosAdminProps {
  usuarios: UsuarioAdministrable[];
  catalogoPermisos: DefinicionPermiso[];
  rolesOpciones: { valor: UserRole; etiqueta: string }[];
  onCrearUsuario: (datos: DatosNuevoUsuario) => Promise<void>;
  onCambiarRol: (usuario: UsuarioAdministrable, rol: UserRole) => void;
  onAlternarActivo: (usuario: UsuarioAdministrable) => void;
  onAlternarPermiso: (usuario: UsuarioAdministrable, permiso: PermisoSistema) => void;
  onGuardarEdicion: (
    usuario: UsuarioAdministrable,
    payload: ActualizarUsuarioAdminPayload,
  ) => Promise<void>;
}

/**
 * Vista optimizada de usuarios y permisos para clínicas con decenas de cuentas:
 * buscador instantáneo, filtros por rol/estado, tabla compacta paginada,
 * acordeón de permisos/edición (una fila a la vez) y modal de alta.
 */
export default function PanelUsuariosAdmin({
  usuarios,
  catalogoPermisos,
  rolesOpciones,
  onCrearUsuario,
  onCambiarRol,
  onAlternarActivo,
  onAlternarPermiso,
  onGuardarEdicion,
}: PanelUsuariosAdminProps) {
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<FiltroUsuarios>('TODOS');
  const [pagina, setPagina] = useState(1);
  const [panelAbierto, setPanelAbierto] = useState<{
    usuarioId: string;
    modo: 'permisos' | 'editar';
  } | null>(null);
  const [modalCrearAbierto, setModalCrearAbierto] = useState(false);

  const conteosPorRol = useMemo(() => {
    const mapa = new Map<UserRole, number>();
    let inactivos = 0;
    for (const u of usuarios) {
      mapa.set(u.rol, (mapa.get(u.rol) ?? 0) + 1);
      if (!u.activo) inactivos += 1;
    }
    return { mapa, inactivos };
  }, [usuarios]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return usuarios.filter((u) => {
      if (filtro === 'INACTIVOS' && u.activo) return false;
      if (filtro !== 'TODOS' && filtro !== 'INACTIVOS' && u.rol !== filtro) return false;
      if (!q) return true;
      return (
        u.nombreCompleto.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [usuarios, filtro, busqueda]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / USUARIOS_POR_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);
  const inicio = (paginaActual - 1) * USUARIOS_POR_PAGINA;
  const visibles = filtrados.slice(inicio, inicio + USUARIOS_POR_PAGINA);

  function cambiarBusqueda(valor: string) {
    setBusqueda(valor);
    setPagina(1);
  }

  function cambiarFiltro(nuevoFiltro: FiltroUsuarios) {
    setFiltro(nuevoFiltro);
    setPagina(1);
  }

  function alternarPanel(usuarioId: string, modo: 'permisos' | 'editar') {
    setPanelAbierto((prev) =>
      prev && prev.usuarioId === usuarioId && prev.modo === modo
        ? null
        : { usuarioId, modo },
    );
  }

  function limpiarFiltros() {
    setBusqueda('');
    setFiltro('TODOS');
    setPagina(1);
  }

  return (
    <div className="space-y-4">
      {/* Barra superior: buscador + botón Nuevo usuario */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-tinta-terciaria)]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Buscar usuario"
            placeholder="Buscar por nombre o correo..."
            value={busqueda}
            onChange={(e) => cambiarBusqueda(e.target.value)}
            className="h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] pl-9 pr-8 text-sm text-[var(--color-tinta)] focus:border-clinica-600 focus:outline-none"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => cambiarBusqueda('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--color-tinta-terciaria)] hover:text-[var(--color-tinta)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setModalCrearAbierto(true)}
          className="btn-tactil inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-clinica-600 px-3.5 text-xs font-semibold text-white hover:bg-clinica-700"
        >
          <Plus className="h-4 w-4" />
          Nuevo usuario
        </button>
      </div>

      {/* Chips de filtro rápido por rol y estado */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar usuarios">
        <ChipFiltro
          activo={filtro === 'TODOS'}
          etiqueta={`Todos (${usuarios.length})`}
          onClick={() => cambiarFiltro('TODOS')}
        />
        {rolesOpciones.map((r) => {
          const cantidad = conteosPorRol.mapa.get(r.valor) ?? 0;
          if (cantidad === 0) return null;
          return (
            <ChipFiltro
              key={r.valor}
              activo={filtro === r.valor}
              etiqueta={`${r.etiqueta} (${cantidad})`}
              onClick={() => cambiarFiltro(r.valor)}
            />
          );
        })}
        {conteosPorRol.inactivos > 0 && (
          <ChipFiltro
            activo={filtro === 'INACTIVOS'}
            etiqueta={`Inactivos (${conteosPorRol.inactivos})`}
            onClick={() => cambiarFiltro('INACTIVOS')}
          />
        )}
      </div>

      {/* Tabla compacta */}
      <div className="overflow-hidden rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--borde-sutil)] bg-[var(--color-inset)]/60 text-xs font-semibold text-[var(--color-tinta-terciaria)]">
                <th className="px-4 py-2.5">Usuario</th>
                <th className="px-4 py-2.5">Rol</th>
                <th className="px-4 py-2.5">Permisos</th>
                <th className="px-4 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--borde-sutil)]">
              {visibles.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-[var(--color-tinta-terciaria)]">
                    <p>No hay usuarios que coincidan con el filtro actual.</p>
                    {(busqueda || filtro !== 'TODOS') && (
                      <button
                        type="button"
                        onClick={limpiarFiltros}
                        className="mt-2 text-xs font-semibold text-clinica-700 hover:underline"
                      >
                        Limpiar filtros
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                visibles.map((u) => {
                  const esAdminTotal = u.rol === 'OWNER' || u.rol === 'ADMIN';
                  const abiertoPermisos =
                    panelAbierto?.usuarioId === u.id && panelAbierto.modo === 'permisos';
                  const abiertoEditar =
                    panelAbierto?.usuarioId === u.id && panelAbierto.modo === 'editar';
                  const etiquetaPermisos = esAdminTotal
                    ? 'Todos'
                    : `${u.permisos.length}/${catalogoPermisos.length} permisos`;

                  return (
                    <Fragment key={u.id}>
                      <tr className={!u.activo ? 'bg-[var(--color-inset)]/30 opacity-65' : ''}>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[var(--color-tinta)]">
                              {u.nombreCompleto}
                            </span>
                            {!u.activo && (
                              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                                Inactivo
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-xs text-[var(--color-tinta-terciaria)]">
                            {u.email}
                          </p>
                        </td>

                        <td className="px-4 py-2.5">
                          <select
                            aria-label={`Rol de ${u.nombreCompleto}`}
                            value={u.rol}
                            onChange={(e) => onCambiarRol(u, e.target.value as UserRole)}
                            className="h-8 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2.5 text-xs font-medium"
                          >
                            {rolesOpciones.map((r) => (
                              <option key={r.valor} value={r.valor}>
                                {r.etiqueta}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => alternarPanel(u.id, 'permisos')}
                            aria-label={`Permisos de ${u.nombreCompleto}`}
                            aria-expanded={abiertoPermisos}
                            className={`btn-tactil inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${
                              abiertoPermisos
                                ? 'border-clinica-600 bg-clinica-50 text-clinica-700'
                                : 'border-[var(--borde-control)] bg-[var(--color-inset)]/50 text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]'
                            }`}
                          >
                            <Shield className="h-3.5 w-3.5 text-clinica-600" />
                            <span className="tabular-nums">{etiquetaPermisos}</span>
                            {abiertoPermisos ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>

                        <td className="px-4 py-2.5">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => alternarPanel(u.id, 'editar')}
                              aria-label={`Editar ${u.nombreCompleto}`}
                              aria-expanded={abiertoEditar}
                              className={`btn-tactil inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${
                                abiertoEditar
                                  ? 'border-clinica-600 bg-clinica-50 text-clinica-700'
                                  : 'border-[var(--borde-control)] text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]'
                              }`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </button>

                            <button
                              type="button"
                              onClick={() => onAlternarActivo(u)}
                              className={`btn-tactil h-8 rounded-lg border px-2.5 text-xs font-semibold ${
                                u.activo
                                  ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                  : 'border-clinica-500 text-clinica-700 hover:bg-clinica-50'
                              }`}
                            >
                              {u.activo ? 'Desactivar' : 'Reactivar'}
                            </button>
                          </div>
                        </td>
                      </tr>

                      {abiertoEditar && (
                        <tr className="bg-[var(--color-inset)]/40">
                          <td colSpan={4} className="px-4 py-3">
                            <FormEditarUsuarioInline
                              usuario={u}
                              onCancelar={() => setPanelAbierto(null)}
                              onGuardar={async (payload) => {
                                await onGuardarEdicion(u, payload);
                                setPanelAbierto(null);
                              }}
                            />
                          </td>
                        </tr>
                      )}

                      {abiertoPermisos && (
                        <tr className="bg-[var(--color-inset)]/40">
                          <td colSpan={4} className="px-4 py-3">
                            <MatrizPermisosInline
                              usuario={u}
                              catalogoPermisos={catalogoPermisos}
                              onAlternarPermiso={(permiso) => onAlternarPermiso(u, permiso)}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filtrados.length > USUARIOS_POR_PAGINA && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--borde-sutil)] bg-[var(--color-inset)]/40 px-4 py-2.5 text-xs text-[var(--color-tinta-terciaria)]">
            <span className="tabular-nums">
              Mostrando {inicio + 1}–{Math.min(inicio + USUARIOS_POR_PAGINA, filtrados.length)} de{' '}
              {filtrados.length}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={paginaActual <= 1}
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
                className="btn-tactil inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-2.5 font-semibold text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Anterior
              </button>
              <span className="tabular-nums font-medium text-[var(--color-tinta)]">
                Página {paginaActual} de {totalPaginas}
              </span>
              <button
                type="button"
                disabled={paginaActual >= totalPaginas}
                onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                className="btn-tactil inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-2.5 font-semibold text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)] disabled:opacity-40"
              >
                Siguiente
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {modalCrearAbierto && (
        <ModalNuevoUsuario
          rolesOpciones={rolesOpciones}
          onCerrar={() => setModalCrearAbierto(false)}
          onCrear={onCrearUsuario}
        />
      )}
    </div>
  );
}

function ChipFiltro({
  activo,
  etiqueta,
  onClick,
}: {
  activo: boolean;
  etiqueta: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
        activo
          ? 'border-clinica-600 bg-clinica-600 text-white'
          : 'border-[var(--borde-control)] bg-[var(--color-superficie)] text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]'
      }`}
    >
      {etiqueta}
    </button>
  );
}

function FormEditarUsuarioInline({
  usuario,
  onCancelar,
  onGuardar,
}: {
  usuario: UsuarioAdministrable;
  onCancelar: () => void;
  onGuardar: (payload: ActualizarUsuarioAdminPayload) => Promise<void>;
}) {
  const [nombreEditado, setNombreEditado] = useState(usuario.nombreCompleto);
  const [passwordEditada, setPasswordEditada] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    const payload: ActualizarUsuarioAdminPayload = {
      nombreCompleto: nombreEditado.trim(),
    };
    if (passwordEditada.trim().length > 0) {
      payload.password = passwordEditada;
    }
    setGuardando(true);
    try {
      await onGuardar(payload);
    } catch {
      // El aviso superior ya muestra el error devuelto por el servicio.
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form
      onSubmit={manejarSubmit}
      className="grid gap-3 rounded-lg border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-3 sm:grid-cols-2"
    >
      <div>
        <label
          htmlFor={`usuario-editar-nombre-${usuario.id}`}
          className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
        >
          Nombre completo *
        </label>
        <input
          id={`usuario-editar-nombre-${usuario.id}`}
          type="text"
          required
          minLength={3}
          value={nombreEditado}
          onChange={(e) => setNombreEditado(e.target.value)}
          className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
        />
      </div>

      <div>
        <label
          htmlFor={`usuario-editar-password-${usuario.id}`}
          className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
        >
          Nueva contraseña (opcional, mín. 8 caracteres)
        </label>
        <input
          id={`usuario-editar-password-${usuario.id}`}
          type="password"
          minLength={8}
          placeholder="Dejar vacío para mantener la actual"
          value={passwordEditada}
          onChange={(e) => setPasswordEditada(e.target.value)}
          className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
        />
      </div>

      <div className="flex justify-end gap-2 sm:col-span-2">
        <button
          type="button"
          disabled={guardando}
          onClick={onCancelar}
          className="btn-tactil rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-3 py-1.5 text-xs font-semibold text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={guardando}
          className="btn-tactil rounded-lg bg-clinica-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-clinica-700 disabled:opacity-50"
        >
          {guardando ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>
    </form>
  );
}

function MatrizPermisosInline({
  usuario,
  catalogoPermisos,
  onAlternarPermiso,
}: {
  usuario: UsuarioAdministrable;
  catalogoPermisos: DefinicionPermiso[];
  onAlternarPermiso: (permiso: PermisoSistema) => void;
}) {
  const bloqueadoPorRol = usuario.rol === 'OWNER' || usuario.rol === 'ADMIN';

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-tinta-terciaria)]">
        <Shield className="h-3.5 w-3.5 text-clinica-600" />
        {bloqueadoPorRol
          ? 'Permisos completos heredados por el rol administrativo'
          : 'Permisos asignados (clic para activar o revocar)'}
      </p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {catalogoPermisos.map((perm) => {
          const activo = bloqueadoPorRol || usuario.permisos.includes(perm.clave);
          const idControlPermiso = `permiso-${usuario.id}-${perm.clave}`;
          return (
            <label
              key={perm.clave}
              htmlFor={idControlPermiso}
              aria-label={`${perm.etiqueta}: ${perm.descripcion}`}
              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition-colors ${
                activo
                  ? 'border-clinica-200 bg-clinica-50/50'
                  : 'border-[var(--borde-sutil)] bg-[var(--color-superficie)]'
              }`}
            >
              <input
                id={idControlPermiso}
                type="checkbox"
                checked={activo}
                disabled={bloqueadoPorRol}
                onChange={() => onAlternarPermiso(perm.clave)}
                className="mt-0.5 h-3.5 w-3.5 accent-clinica-600"
              />
              <div>
                <p className="font-semibold text-[var(--color-tinta)]">{perm.etiqueta}</p>
                <p className="text-[11px] text-[var(--color-tinta-terciaria)]">
                  {perm.descripcion}
                </p>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function ModalNuevoUsuario({
  rolesOpciones,
  onCerrar,
  onCrear,
}: {
  rolesOpciones: { valor: UserRole; etiqueta: string }[];
  onCerrar: () => void;
  onCrear: (datos: DatosNuevoUsuario) => Promise<void>;
}) {
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rol, setRol] = useState<UserRole>('RECEPCION');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    function alPresionarTecla(e: KeyboardEvent) {
      if (e.key === 'Escape' && !guardando) onCerrar();
    }
    window.addEventListener('keydown', alPresionarTecla);
    return () => window.removeEventListener('keydown', alPresionarTecla);
  }, [guardando, onCerrar]);

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    try {
      await onCrear({ nombreCompleto, email, password, rol });
      onCerrar();
    } catch {
      // El aviso superior de Administracion ya muestra el error.
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-nuevo-usuario"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b border-[var(--borde-sutil)] pb-3">
          <h2
            id="titulo-modal-nuevo-usuario"
            className="flex items-center gap-2 text-base font-semibold text-[var(--color-tinta)]"
          >
            <Plus className="h-4 w-4 text-clinica-600" />
            Registrar personal
          </h2>
          <button
            type="button"
            disabled={guardando}
            onClick={onCerrar}
            aria-label="Cerrar modal"
            className="rounded-lg p-1 text-[var(--color-tinta-terciaria)] hover:bg-[var(--color-inset)] hover:text-[var(--color-tinta)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={manejarSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="usuario-nombre"
              className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
            >
              Nombre completo *
            </label>
            <input
              id="usuario-nombre"
              type="text"
              required
              minLength={3}
              placeholder="Ej. Luis Fernando Ortiz"
              value={nombreCompleto}
              onChange={(e) => setNombreCompleto(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="usuario-email"
              className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
            >
              Correo electrónico *
            </label>
            <input
              id="usuario-email"
              type="email"
              required
              placeholder="luis@sonrisaintegral.ec"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="usuario-password"
              className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
            >
              Contraseña temporal *
            </label>
            <input
              id="usuario-password"
              type="password"
              required
              minLength={8}
              placeholder="Mínimo 8 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="usuario-rol"
              className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
            >
              Rol base
            </label>
            <select
              id="usuario-rol"
              value={rol}
              onChange={(e) => setRol(e.target.value as UserRole)}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
            >
              {rolesOpciones.map((r) => (
                <option key={r.valor} value={r.valor}>
                  {r.etiqueta}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={guardando}
              onClick={onCerrar}
              className="btn-tactil h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-3.5 text-xs font-semibold text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="btn-tactil h-9 rounded-lg bg-clinica-600 px-4 text-xs font-semibold text-white hover:bg-clinica-700 disabled:opacity-50"
            >
              {guardando ? 'Creando...' : 'Crear usuario'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
