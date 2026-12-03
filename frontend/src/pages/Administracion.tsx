import { useEffect, useState, type FormEvent } from 'react';
import {
  BriefcaseMedical,
  Clock,
  Plus,
  Shield,
  Stethoscope,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  DefinicionPermiso,
  EspecialistaAdministrable,
  ServicioAdministrable,
  UsuarioAdministrable,
} from '../types/admin';
import type { PermisoSistema, UserRole } from '../types/auth';
import {
  actualizarEspecialistaAdmin,
  actualizarServicioAdmin,
  actualizarUsuarioAdmin,
  CATALOGO_PERMISOS_LOCAL,
  crearEspecialistaAdmin,
  crearServicioAdmin,
  crearUsuarioAdmin,
  desactivarEspecialistaAdmin,
  desactivarServicioAdmin,
  desactivarUsuarioAdmin,
  listarEspecialistasAdmin,
  listarPermisosCatalogo,
  listarServiciosAdmin,
  listarUsuariosAdmin,
} from '../services/adminService';
import { getSession, permisosPorRol, tienePermisoSesion } from '../services/authService';
import { mensajeDeError } from '../services/citasService';
import Aviso, { type TipoAviso } from '../components/atoms/Aviso';
import Esqueleto from '../components/molecules/Esqueleto';

type PestanaAdmin = 'especialistas' | 'usuarios' | 'servicios';

const DIAS_SEMANA = [
  { id: 1, corto: 'Lun' },
  { id: 2, corto: 'Mar' },
  { id: 3, corto: 'Mié' },
  { id: 4, corto: 'Jue' },
  { id: 5, corto: 'Vie' },
  { id: 6, corto: 'Sáb' },
  { id: 0, corto: 'Dom' },
] as const;

const ROLES_OPCIONES: { valor: UserRole; etiqueta: string }[] = [
  { valor: 'OWNER', etiqueta: 'Propietario' },
  { valor: 'ADMIN', etiqueta: 'Administrador' },
  { valor: 'RECEPCION', etiqueta: 'Recepción' },
  { valor: 'ADMIN_BODEGA', etiqueta: 'Admin Bodega' },
  { valor: 'ESPECIALISTA', etiqueta: 'Especialista' },
];

/**
 * Panel de Administración integral de la clínica única:
 * - Especialistas y configuración visual de sus horarios semanales.
 * - Usuarios, roles y matriz granular de permisos (añadir/quitar permisos).
 * - Servicios clínicos (valoraciones y procedimientos).
 */
export default function Administracion() {
  const sesion = getSession();
  const puedeEspecialistas = tienePermisoSesion(sesion, 'especialistas:gestionar');
  const puedeUsuarios = tienePermisoSesion(sesion, 'usuarios:gestionar');
  const puedeServicios = tienePermisoSesion(sesion, 'servicios:gestionar');

  const pestanaInicial: PestanaAdmin = puedeEspecialistas
    ? 'especialistas'
    : puedeUsuarios
      ? 'usuarios'
      : 'servicios';

  const [pestana, setPestana] = useState<PestanaAdmin>(pestanaInicial);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: TipoAviso; texto: string } | null>(null);

  const [especialistas, setEspecialistas] = useState<EspecialistaAdministrable[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioAdministrable[]>([]);
  const [servicios, setServicios] = useState<ServicioAdministrable[]>([]);
  const [catalogoPermisos, setCatalogoPermisos] = useState<DefinicionPermiso[]>(
    CATALOGO_PERMISOS_LOCAL,
  );

  // Estado formulario nuevo especialista
  const [espNombre, setEspNombre] = useState('');
  const [espRegistro, setEspRegistro] = useState('');
  const [espEspecialidad, setEspEspecialidad] = useState('');
  const [espSillon, setEspSillon] = useState('');
  const [espDias, setEspDias] = useState<number[]>([1, 2, 3, 4, 5]);
  const [espInicio, setEspInicio] = useState('08:30');
  const [espFin, setEspFin] = useState('17:30');
  const [guardandoEsp, setGuardandoEsp] = useState(false);

  // Estado formulario nuevo usuario
  const [usrNombre, setUsrNombre] = useState('');
  const [usrEmail, setUsrEmail] = useState('');
  const [usrPassword, setUsrPassword] = useState('');
  const [usrRol, setUsrRol] = useState<UserRole>('RECEPCION');
  const [guardandoUsr, setGuardandoUsr] = useState(false);

  // Estado formulario nuevo servicio
  const [srvCodigo, setSrvCodigo] = useState('');
  const [srvNombre, setSrvNombre] = useState('');
  const [srvTipo, setSrvTipo] = useState<'VALORACION' | 'PROCEDIMIENTO'>('VALORACION');
  const [srvDuracion, setSrvDuracion] = useState('30');
  const [srvPrecio, setSrvPrecio] = useState('30');
  const [srvDescripcion, setSrvDescripcion] = useState('');
  const [guardandoSrv, setGuardandoSrv] = useState(false);

  useEffect(() => {
    let cancelado = false;
    async function cargarTodo() {
      setCargando(true);
      try {
        const [permisos, esps, usrs, srvs] = await Promise.all([
          listarPermisosCatalogo().catch(() => CATALOGO_PERMISOS_LOCAL),
          puedeEspecialistas ? listarEspecialistasAdmin() : Promise.resolve([]),
          puedeUsuarios ? listarUsuariosAdmin() : Promise.resolve([]),
          puedeServicios ? listarServiciosAdmin() : Promise.resolve([]),
        ]);
        if (cancelado) return;
        setCatalogoPermisos(permisos);
        setEspecialistas(esps);
        setUsuarios(usrs);
        setServicios(srvs);
      } catch (err) {
        if (!cancelado) {
          setAviso({ tipo: 'error', texto: mensajeDeError(err) });
        }
      } finally {
        if (!cancelado) setCargando(false);
      }
    }
    cargarTodo();
    return () => {
      cancelado = true;
    };
  }, [puedeEspecialistas, puedeUsuarios, puedeServicios]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  function alternarDiaEnLista(lista: number[], dia: number): number[] {
    return lista.includes(dia)
      ? lista.filter((d) => d !== dia)
      : [...lista, dia].sort((a, b) => a - b);
  }

  // --- Handlers Especialistas ---

  async function crearEspecialista(e: FormEvent) {
    e.preventDefault();
    if (espDias.length === 0) {
      setAviso({ tipo: 'error', texto: 'Selecciona al menos un día laboral.' });
      return;
    }
    setGuardandoEsp(true);
    try {
      const creado = await crearEspecialistaAdmin({
        nombreCompleto: espNombre,
        registroProfesional: espRegistro,
        especialidad: espEspecialidad,
        sillonOCabina: espSillon || undefined,
        horarioLaboral: { dias: espDias, inicio: espInicio, fin: espFin },
      });
      setEspecialistas((prev) => [creado, ...prev]);
      setEspNombre('');
      setEspRegistro('');
      setEspEspecialidad('');
      setEspSillon('');
      setAviso({ tipo: 'ok', texto: `Especialista ${creado.nombreCompleto} registrado.` });
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeDeError(err) });
    } finally {
      setGuardandoEsp(false);
    }
  }

  async function guardarHorarioEspecialista(
    esp: EspecialistaAdministrable,
    nuevoHorario: { dias: number[]; inicio: string; fin: string },
  ) {
    if (nuevoHorario.dias.length === 0) {
      setAviso({ tipo: 'error', texto: 'El especialista debe tener al menos un día laboral.' });
      return;
    }
    try {
      const actualizado = await actualizarEspecialistaAdmin(esp.id, {
        horarioLaboral: nuevoHorario,
      });
      setEspecialistas((prev) =>
        prev.map((item) => (item.id === actualizado.id ? actualizado : item)),
      );
      setAviso({
        tipo: 'ok',
        texto: `Horario de ${actualizado.nombreCompleto} actualizado.`,
      });
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeDeError(err) });
    }
  }

  async function alternarActivoEspecialista(esp: EspecialistaAdministrable) {
    try {
      if (esp.activo) {
        await desactivarEspecialistaAdmin(esp.id);
        setEspecialistas((prev) =>
          prev.map((item) => (item.id === esp.id ? { ...item, activo: false } : item)),
        );
        setAviso({ tipo: 'ok', texto: `${esp.nombreCompleto} desactivado.` });
      } else {
        const actualizado = await actualizarEspecialistaAdmin(esp.id, { activo: true });
        setEspecialistas((prev) =>
          prev.map((item) => (item.id === actualizado.id ? actualizado : item)),
        );
        setAviso({ tipo: 'ok', texto: `${esp.nombreCompleto} reactivado.` });
      }
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeDeError(err) });
    }
  }

  // --- Handlers Usuarios y Permisos ---

  async function crearUsuario(e: FormEvent) {
    e.preventDefault();
    setGuardandoUsr(true);
    try {
      const creado = await crearUsuarioAdmin({
        nombreCompleto: usrNombre,
        email: usrEmail,
        password: usrPassword,
        rol: usrRol,
        permisos: permisosPorRol(usrRol),
      });
      setUsuarios((prev) => [creado, ...prev]);
      setUsrNombre('');
      setUsrEmail('');
      setUsrPassword('');
      setAviso({ tipo: 'ok', texto: `Usuario ${creado.nombreCompleto} creado.` });
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeDeError(err) });
    } finally {
      setGuardandoUsr(false);
    }
  }

  async function alternarPermisoUsuario(
    usuario: UsuarioAdministrable,
    permiso: PermisoSistema,
  ) {
    const tiene = usuario.permisos.includes(permiso);
    const nuevosPermisos = tiene
      ? usuario.permisos.filter((p) => p !== permiso)
      : [...usuario.permisos, permiso];
    try {
      const actualizado = await actualizarUsuarioAdmin(usuario.id, {
        permisos: nuevosPermisos,
      });
      setUsuarios((prev) =>
        prev.map((item) => (item.id === actualizado.id ? actualizado : item)),
      );
      setAviso({
        tipo: 'ok',
        texto: `Permisos de ${actualizado.nombreCompleto} actualizados.`,
      });
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeDeError(err) });
    }
  }

  async function cambiarRolUsuario(usuario: UsuarioAdministrable, nuevoRol: UserRole) {
    try {
      const actualizado = await actualizarUsuarioAdmin(usuario.id, {
        rol: nuevoRol,
        permisos: permisosPorRol(nuevoRol),
      });
      setUsuarios((prev) =>
        prev.map((item) => (item.id === actualizado.id ? actualizado : item)),
      );
      setAviso({
        tipo: 'ok',
        texto: `Rol de ${actualizado.nombreCompleto} cambiado a ${nuevoRol}.`,
      });
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeDeError(err) });
    }
  }

  async function alternarActivoUsuario(usuario: UsuarioAdministrable) {
    try {
      if (usuario.activo) {
        await desactivarUsuarioAdmin(usuario.id);
        setUsuarios((prev) =>
          prev.map((item) => (item.id === usuario.id ? { ...item, activo: false } : item)),
        );
        setAviso({ tipo: 'ok', texto: `Usuario ${usuario.nombreCompleto} desactivado.` });
      } else {
        const actualizado = await actualizarUsuarioAdmin(usuario.id, { activo: true });
        setUsuarios((prev) =>
          prev.map((item) => (item.id === actualizado.id ? actualizado : item)),
        );
        setAviso({ tipo: 'ok', texto: `Usuario ${usuario.nombreCompleto} reactivado.` });
      }
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeDeError(err) });
    }
  }

  // --- Handlers Servicios ---

  async function crearServicio(e: FormEvent) {
    e.preventDefault();
    setGuardandoSrv(true);
    try {
      const creado = await crearServicioAdmin({
        codigo: srvCodigo,
        nombre: srvNombre,
        tipo: srvTipo,
        duracionMinutos: Number(srvDuracion),
        precioBase: Number(srvPrecio),
        descripcion: srvDescripcion || undefined,
        requiereInsumos: srvTipo === 'PROCEDIMIENTO',
      });
      setServicios((prev) => [creado, ...prev]);
      setSrvCodigo('');
      setSrvNombre('');
      setSrvDescripcion('');
      setAviso({ tipo: 'ok', texto: `Servicio ${creado.nombre} añadido al catálogo.` });
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeDeError(err) });
    } finally {
      setGuardandoSrv(false);
    }
  }

  async function alternarActivoServicio(srv: ServicioAdministrable) {
    try {
      if (srv.activo) {
        await desactivarServicioAdmin(srv.id);
        setServicios((prev) =>
          prev.map((item) => (item.id === srv.id ? { ...item, activo: false } : item)),
        );
        setAviso({ tipo: 'ok', texto: `Servicio "${srv.nombre}" desactivado.` });
      } else {
        const actualizado = await actualizarServicioAdmin(srv.id, { activo: true });
        setServicios((prev) =>
          prev.map((item) => (item.id === actualizado.id ? actualizado : item)),
        );
        setAviso({ tipo: 'ok', texto: `Servicio "${srv.nombre}" reactivado.` });
      }
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeDeError(err) });
    }
  }

  const clasePestana = (p: PestanaAdmin) =>
    `btn-tactil inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
      pestana === p
        ? 'bg-[var(--color-superficie)] text-clinica-700 shadow-xs'
        : 'text-[var(--color-tinta-secundaria)] hover:text-[var(--color-tinta)]'
    }`;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-[var(--color-tinta)]">
          Administración de la clínica
        </h1>
        <p className="text-sm text-[var(--color-tinta-terciaria)]">
          Configura especialistas, horarios laborales semanales, servicios y permisos del personal.
        </p>
      </header>

      <div className="inline-flex flex-wrap rounded-xl bg-[var(--color-inset)] p-1" role="tablist">
        {puedeEspecialistas && (
          <button
            type="button"
            role="tab"
            aria-selected={pestana === 'especialistas'}
            onClick={() => setPestana('especialistas')}
            className={clasePestana('especialistas')}
          >
            <Stethoscope className="h-4 w-4" />
            Especialistas y horarios
          </button>
        )}
        {puedeUsuarios && (
          <button
            type="button"
            role="tab"
            aria-selected={pestana === 'usuarios'}
            onClick={() => setPestana('usuarios')}
            className={clasePestana('usuarios')}
          >
            <Users className="h-4 w-4" />
            Usuarios y permisos
          </button>
        )}
        {puedeServicios && (
          <button
            type="button"
            role="tab"
            aria-selected={pestana === 'servicios'}
            onClick={() => setPestana('servicios')}
            className={clasePestana('servicios')}
          >
            <BriefcaseMedical className="h-4 w-4" />
            Servicios clínicos
          </button>
        )}
      </div>

      {aviso && <Aviso tipo={aviso.tipo} texto={aviso.texto} />}

      {cargando ? (
        <Esqueleto filas={4} />
      ) : (
        <>
          {/* ==================== PESTAÑA 1: ESPECIALISTAS Y HORARIOS ==================== */}
          {pestana === 'especialistas' && puedeEspecialistas && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={crearEspecialista}
                className="space-y-4 rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 lg:col-span-4 lg:self-start"
              >
                <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--color-tinta)]">
                  <Plus className="h-4 w-4 text-clinica-600" />
                  Nuevo especialista
                </h2>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    placeholder="Ej. Dra. Elena Vera"
                    value={espNombre}
                    onChange={(e) => setEspNombre(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                      Registro profesional *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="MSP-OD-12500"
                      value={espRegistro}
                      onChange={(e) => setEspRegistro(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 font-mono text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                      Sillón / Cabina
                    </label>
                    <input
                      type="text"
                      placeholder="Sillón 3"
                      value={espSillon}
                      onChange={(e) => setEspSillon(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                    Especialidad *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ortodoncia y Estética"
                    value={espEspecialidad}
                    onChange={(e) => setEspEspecialidad(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                    Días laborales *
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {DIAS_SEMANA.map((d) => {
                      const activo = espDias.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setEspDias((prev) => alternarDiaEnLista(prev, d.id))}
                          className={`btn-tactil rounded-md border px-2.5 py-1 text-xs font-semibold ${
                            activo
                              ? 'border-clinica-600 bg-clinica-600 text-white'
                              : 'border-[var(--borde-control)] bg-[var(--color-inset)] text-[var(--color-tinta-secundaria)]'
                          }`}
                        >
                          {d.corto}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                      Hora inicio
                    </label>
                    <input
                      type="time"
                      value={espInicio}
                      onChange={(e) => setEspInicio(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                      Hora fin
                    </label>
                    <input
                      type="time"
                      value={espFin}
                      onChange={(e) => setEspFin(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2.5 font-mono text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={guardandoEsp}
                  className="btn-tactil h-9 w-full rounded-lg bg-clinica-600 text-xs font-semibold text-white hover:bg-clinica-700 disabled:opacity-50"
                >
                  {guardandoEsp ? 'Guardando...' : 'Añadir especialista'}
                </button>
              </form>

              <div className="space-y-3 lg:col-span-8">
                {especialistas.map((esp) => (
                  <TarjetaEspecialistaHorario
                    key={esp.id}
                    especialista={esp}
                    onGuardarHorario={(horario) => guardarHorarioEspecialista(esp, horario)}
                    onAlternarActivo={() => alternarActivoEspecialista(esp)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ==================== PESTAÑA 2: USUARIOS Y PERMISOS ==================== */}
          {pestana === 'usuarios' && puedeUsuarios && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={crearUsuario}
                className="space-y-4 rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 lg:col-span-4 lg:self-start"
              >
                <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--color-tinta)]">
                  <Plus className="h-4 w-4 text-clinica-600" />
                  Registrar personal
                </h2>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    placeholder="Ej. Luis Fernando Ortiz"
                    value={usrNombre}
                    onChange={(e) => setUsrNombre(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                    Correo electrónico *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="luis@sonrisaintegral.ec"
                    value={usrEmail}
                    onChange={(e) => setUsrEmail(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                    Contraseña temporal *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    placeholder="Mínimo 8 caracteres"
                    value={usrPassword}
                    onChange={(e) => setUsrPassword(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                    Rol base
                  </label>
                  <select
                    value={usrRol}
                    onChange={(e) => setUsrRol(e.target.value as UserRole)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
                  >
                    {ROLES_OPCIONES.map((r) => (
                      <option key={r.valor} value={r.valor}>
                        {r.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={guardandoUsr}
                  className="btn-tactil h-9 w-full rounded-lg bg-clinica-600 text-xs font-semibold text-white hover:bg-clinica-700 disabled:opacity-50"
                >
                  {guardandoUsr ? 'Creando...' : 'Crear usuario'}
                </button>
              </form>

              <div className="space-y-4 lg:col-span-8">
                {usuarios.map((u) => (
                  <div
                    key={u.id}
                    className={`rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 ${
                      !u.activo ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--borde-sutil)] pb-3">
                      <div>
                        <p className="font-semibold text-[var(--color-tinta)]">
                          {u.nombreCompleto}
                        </p>
                        <p className="font-mono text-xs text-[var(--color-tinta-terciaria)]">
                          {u.email}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Rol de ${u.nombreCompleto}`}
                          value={u.rol}
                          onChange={(e) => cambiarRolUsuario(u, e.target.value as UserRole)}
                          className="h-8 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2.5 text-xs font-medium"
                        >
                          {ROLES_OPCIONES.map((r) => (
                            <option key={r.valor} value={r.valor}>
                              {r.etiqueta}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => alternarActivoUsuario(u)}
                          className={`btn-tactil h-8 rounded-lg border px-2.5 text-xs font-semibold ${
                            u.activo
                              ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                              : 'border-clinica-500 text-clinica-700 hover:bg-clinica-50'
                          }`}
                        >
                          {u.activo ? 'Desactivar' : 'Reactivar'}
                        </button>
                      </div>
                    </div>

                    {/* Matriz granular de permisos (añadir / quitar permisos) */}
                    <div className="mt-3">
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--color-tinta-terciaria)]">
                        <Shield className="h-3.5 w-3.5 text-clinica-600" />
                        Permisos asignados (clic para activar o revocar)
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {catalogoPermisos.map((perm) => {
                          const activo =
                            u.rol === 'OWNER' ||
                            u.rol === 'ADMIN' ||
                            u.permisos.includes(perm.clave);
                          const bloqueadoPorRol = u.rol === 'OWNER' || u.rol === 'ADMIN';
                          return (
                            <label
                              key={perm.clave}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition-colors ${
                                activo
                                  ? 'border-clinica-200 bg-clinica-50/50'
                                  : 'border-[var(--borde-sutil)] bg-[var(--color-inset)]/40'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={activo}
                                disabled={bloqueadoPorRol}
                                onChange={() => alternarPermisoUsuario(u, perm.clave)}
                                className="mt-0.5 h-3.5 w-3.5 accent-clinica-600"
                              />
                              <div>
                                <p className="font-semibold text-[var(--color-tinta)]">
                                  {perm.etiqueta}
                                </p>
                                <p className="text-[11px] text-[var(--color-tinta-terciaria)]">
                                  {perm.descripcion}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ==================== PESTAÑA 3: SERVICIOS CLÍNICOS ==================== */}
          {pestana === 'servicios' && puedeServicios && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={crearServicio}
                className="space-y-4 rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 lg:col-span-4 lg:self-start"
              >
                <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--color-tinta)]">
                  <Plus className="h-4 w-4 text-clinica-600" />
                  Nuevo servicio clínico
                </h2>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                      Código *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="PRO-003"
                      value={srvCodigo}
                      onChange={(e) => setSrvCodigo(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 font-mono text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                      Tipo *
                    </label>
                    <select
                      value={srvTipo}
                      onChange={(e) =>
                        setSrvTipo(e.target.value as 'VALORACION' | 'PROCEDIMIENTO')
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2.5 text-xs"
                    >
                      <option value="VALORACION">Valoración</option>
                      <option value="PROCEDIMIENTO">Procedimiento</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                    Nombre *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Blanqueamiento Dental LED"
                    value={srvNombre}
                    onChange={(e) => setSrvNombre(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                      Duración (min) *
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={480}
                      required
                      value={srvDuracion}
                      onChange={(e) => setSrvDuracion(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                      Precio base ($) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      value={srvPrecio}
                      onChange={(e) => setSrvPrecio(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]">
                    Descripción
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Detalle breve para recepción..."
                    value={srvDescripcion}
                    onChange={(e) => setSrvDescripcion(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] p-2.5 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={guardandoSrv}
                  className="btn-tactil h-9 w-full rounded-lg bg-clinica-600 text-xs font-semibold text-white hover:bg-clinica-700 disabled:opacity-50"
                >
                  {guardandoSrv ? 'Guardando...' : 'Añadir servicio'}
                </button>
              </form>

              <div className="space-y-2.5 lg:col-span-8">
                {servicios.map((srv) => (
                  <div
                    key={srv.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-4 ${
                      !srv.activo ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-clinica-700">
                          {srv.codigo}
                        </span>
                        <span className="rounded bg-[var(--color-inset)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-tinta-secundaria)]">
                          {srv.tipo === 'VALORACION' ? 'Valoración' : 'Procedimiento'}
                        </span>
                      </div>
                      <p className="font-semibold text-[var(--color-tinta)]">{srv.nombre}</p>
                      {srv.descripcion && (
                        <p className="text-xs text-[var(--color-tinta-terciaria)]">
                          {srv.descripcion}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right font-mono text-xs tabular-nums">
                        <p className="font-semibold text-[var(--color-tinta)]">
                          ${Number(srv.precioBase).toFixed(2)}
                        </p>
                        <p className="text-[var(--color-tinta-terciaria)]">
                          {srv.duracionMinutos} min
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => alternarActivoServicio(srv)}
                        className={`btn-tactil h-8 rounded-lg border px-2.5 text-xs font-semibold ${
                          srv.activo
                            ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                            : 'border-clinica-500 text-clinica-700 hover:bg-clinica-50'
                        }`}
                      >
                        {srv.activo ? 'Desactivar' : 'Reactivar'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Tarjeta interactiva para editar el horario semanal de un especialista existente.
 */
function TarjetaEspecialistaHorario({
  especialista,
  onGuardarHorario,
  onAlternarActivo,
}: {
  especialista: EspecialistaAdministrable;
  onGuardarHorario: (horario: { dias: number[]; inicio: string; fin: string }) => Promise<void>;
  onAlternarActivo: () => Promise<void>;
}) {
  const [dias, setDias] = useState<number[]>(especialista.horarioLaboral.dias);
  const [inicio, setInicio] = useState(especialista.horarioLaboral.inicio);
  const [fin, setFin] = useState(especialista.horarioLaboral.fin);
  const [guardando, setGuardando] = useState(false);

  const modificado =
    inicio !== especialista.horarioLaboral.inicio ||
    fin !== especialista.horarioLaboral.fin ||
    JSON.stringify([...dias].sort((a, b) => a - b)) !==
      JSON.stringify([...especialista.horarioLaboral.dias].sort((a, b) => a - b));

  async function guardar() {
    setGuardando(true);
    try {
      await onGuardarHorario({ dias, inicio, fin });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div
      className={`rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 ${
        !especialista.activo ? 'opacity-60' : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-[var(--color-tinta)]">
              {especialista.nombreCompleto}
            </h3>
            {!especialista.activo && (
              <span className="rounded bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                Inactivo
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--color-tinta-terciaria)]">
            {especialista.especialidad} ·{' '}
            <span className="font-mono">{especialista.registroProfesional}</span>
            {especialista.sillonOCabina ? ` · ${especialista.sillonOCabina}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onAlternarActivo}
          className={`btn-tactil inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${
            especialista.activo
              ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
              : 'border-clinica-500 text-clinica-700 hover:bg-clinica-50'
          }`}
        >
          {especialista.activo ? (
            <>
              <Trash2 className="h-3.5 w-3.5" />
              Retirar
            </>
          ) : (
            'Reactivar'
          )}
        </button>
      </div>

      {/* Editor inline de horario semanal */}
      <div className="mt-4 flex flex-col gap-3 border-t border-[var(--borde-sutil)] pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <Clock className="mr-1 h-3.5 w-3.5 text-clinica-600" />
          {DIAS_SEMANA.map((d) => {
            const activo = dias.includes(d.id);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() =>
                  setDias((prev) =>
                    prev.includes(d.id)
                      ? prev.filter((x) => x !== d.id)
                      : [...prev, d.id].sort((a, b) => a - b),
                  )
                }
                className={`btn-tactil rounded-md border px-2 py-1 text-xs font-semibold ${
                  activo
                    ? 'border-clinica-600 bg-clinica-600 text-white'
                    : 'border-[var(--borde-control)] bg-[var(--color-inset)] text-[var(--color-tinta-terciaria)]'
                }`}
              >
                {d.corto}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="time"
            aria-label={`Hora inicio de ${especialista.nombreCompleto}`}
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
            className="h-8 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2 font-mono text-xs"
          />
          <span className="text-xs text-[var(--color-tinta-terciaria)]">a</span>
          <input
            type="time"
            aria-label={`Hora fin de ${especialista.nombreCompleto}`}
            value={fin}
            onChange={(e) => setFin(e.target.value)}
            className="h-8 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2 font-mono text-xs"
          />
          <button
            type="button"
            disabled={!modificado || guardando}
            onClick={guardar}
            className="btn-tactil h-8 rounded-lg bg-clinica-600 px-3 text-xs font-semibold text-white hover:bg-clinica-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {guardando ? 'Guardando...' : 'Guardar horario'}
          </button>
        </div>
      </div>
    </div>
  );
}
