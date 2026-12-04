import { useEffect, useState, type FormEvent } from 'react';
import {
  BriefcaseMedical,
  Pencil,
  Plus,
  Shield,
  Stethoscope,
  Users,
} from 'lucide-react';
import type {
  ActualizarUsuarioAdminPayload,
  DefinicionPermiso,
  EspecialistaAdministrable,
  ServicioAdministrable,
  UsuarioAdministrable,
} from '../types/admin';
import type { PermisoSistema, UserRole } from '../types/auth';
import {
  actualizarEspecialistaAdmin,
  actualizarHorarioEspecialistaAdmin,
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
import TarjetaHorarioEspecialista from '../components/organisms/TarjetaHorarioEspecialista';
import { DIAS_SEMANA } from '../constants/diasSemana';

type PestanaAdmin = 'especialistas' | 'usuarios' | 'servicios';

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
  const puedeHorarios = tienePermisoSesion(sesion, 'horarios:gestionar');
  const puedeVerHorarios = puedeEspecialistas || puedeHorarios;
  const puedeUsuarios = tienePermisoSesion(sesion, 'usuarios:gestionar');
  const puedeServicios = tienePermisoSesion(sesion, 'servicios:gestionar');

  const pestanaInicial: PestanaAdmin = puedeVerHorarios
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
          puedeVerHorarios ? listarEspecialistasAdmin() : Promise.resolve([]),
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
    void cargarTodo();
    return () => {
      cancelado = true;
    };
  }, [puedeVerHorarios, puedeUsuarios, puedeServicios]);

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
      const actualizado = await actualizarHorarioEspecialistaAdmin(esp.id, nuevoHorario);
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

  async function editarUsuario(
    usuario: UsuarioAdministrable,
    payload: ActualizarUsuarioAdminPayload,
  ) {
    try {
      const actualizado = await actualizarUsuarioAdmin(usuario.id, payload);
      setUsuarios((prev) =>
        prev.map((item) => (item.id === actualizado.id ? actualizado : item)),
      );
      setAviso({
        tipo: 'ok',
        texto: `Datos de ${actualizado.nombreCompleto} actualizados.`,
      });
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeDeError(err) });
      throw err;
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
          {puedeEspecialistas || puedeUsuarios || puedeServicios
            ? 'Administración de la clínica'
            : 'Horarios de especialistas'}
        </h1>
        <p className="text-sm text-[var(--color-tinta-terciaria)]">
          {puedeEspecialistas || puedeUsuarios || puedeServicios
            ? 'Configura especialistas, horarios laborales semanales, servicios y permisos del personal.'
            : 'Consulta la jornada semanal y actualiza los horarios de atención de cada especialista.'}
        </p>
      </header>

      <div className="inline-flex flex-wrap rounded-xl bg-[var(--color-inset)] p-1" role="tablist">
        {puedeVerHorarios && (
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
          {pestana === 'especialistas' && puedeVerHorarios && (
            <div className="grid gap-6 lg:grid-cols-12">
              {puedeEspecialistas && (
                <form
                  onSubmit={crearEspecialista}
                  className="space-y-4 rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 lg:col-span-4 lg:self-start"
                >
                <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--color-tinta)]">
                  <Plus className="h-4 w-4 text-clinica-600" />
                  Nuevo especialista
                </h2>

                <div>
                  <label
                    htmlFor="especialista-nombre"
                    className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                  >
                    Nombre completo *
                  </label>
                  <input
                    id="especialista-nombre"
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
                    <label
                      htmlFor="especialista-registro"
                      className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                    >
                      Registro profesional *
                    </label>
                    <input
                      id="especialista-registro"
                      type="text"
                      required
                      placeholder="MSP-OD-12500"
                      value={espRegistro}
                      onChange={(e) => setEspRegistro(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 font-mono text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="especialista-sillon"
                      className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                    >
                      Sillón / Cabina
                    </label>
                    <input
                      id="especialista-sillon"
                      type="text"
                      placeholder="Sillón 3"
                      value={espSillon}
                      onChange={(e) => setEspSillon(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="especialista-especialidad"
                    className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                  >
                    Especialidad *
                  </label>
                  <input
                    id="especialista-especialidad"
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
                          aria-pressed={activo}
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
                    <label
                      htmlFor="especialista-hora-inicio"
                      className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                    >
                      Hora de inicio
                    </label>
                    <input
                      id="especialista-hora-inicio"
                      type="time"
                      value={espInicio}
                      onChange={(e) => setEspInicio(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="especialista-hora-fin"
                      className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                    >
                      Hora de fin
                    </label>
                    <input
                      id="especialista-hora-fin"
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
              )}

              <div className={`space-y-3 ${puedeEspecialistas ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
                {especialistas.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--borde-control)] bg-[var(--color-superficie)] p-5 text-sm text-[var(--color-tinta-terciaria)]">
                    No hay especialistas registrados.
                  </p>
                ) : (
                  especialistas.map((esp) => (
                    <TarjetaHorarioEspecialista
                      key={`${esp.id}-${esp.horarioLaboral.dias.join(',')}-${esp.horarioLaboral.inicio}-${esp.horarioLaboral.fin}`}
                      especialista={esp}
                      puedeEditarHorario={puedeHorarios}
                      puedeGestionarEspecialistas={puedeEspecialistas}
                      onGuardarHorario={(horario) => guardarHorarioEspecialista(esp, horario)}
                      onAlternarActivo={() => alternarActivoEspecialista(esp)}
                    />
                  ))
                )}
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
                    value={usrNombre}
                    onChange={(e) => setUsrNombre(e.target.value)}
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
                    value={usrEmail}
                    onChange={(e) => setUsrEmail(e.target.value)}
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
                    value={usrPassword}
                    onChange={(e) => setUsrPassword(e.target.value)}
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
                  <TarjetaUsuarioAdmin
                    key={u.id}
                    usuario={u}
                    catalogoPermisos={catalogoPermisos}
                    onCambiarRol={(rol) => cambiarRolUsuario(u, rol)}
                    onAlternarActivo={() => alternarActivoUsuario(u)}
                    onAlternarPermiso={(permiso) => alternarPermisoUsuario(u, permiso)}
                    onGuardarEdicion={(payload) => editarUsuario(u, payload)}
                  />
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
                    <label
                      htmlFor="servicio-codigo"
                      className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                    >
                      Código *
                    </label>
                    <input
                      id="servicio-codigo"
                      type="text"
                      required
                      placeholder="PRO-003"
                      value={srvCodigo}
                      onChange={(e) => setSrvCodigo(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 font-mono text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="servicio-tipo"
                      className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                    >
                      Tipo *
                    </label>
                    <select
                      id="servicio-tipo"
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
                  <label
                    htmlFor="servicio-nombre"
                    className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                  >
                    Nombre *
                  </label>
                  <input
                    id="servicio-nombre"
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
                    <label
                      htmlFor="servicio-duracion"
                      className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                    >
                      Duración (min) *
                    </label>
                    <input
                      id="servicio-duracion"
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
                    <label
                      htmlFor="servicio-precio"
                      className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                    >
                      Precio base ($) *
                    </label>
                    <input
                      id="servicio-precio"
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
                  <label
                    htmlFor="servicio-descripcion"
                    className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                  >
                    Descripción
                  </label>
                  <textarea
                    id="servicio-descripcion"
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

interface TarjetaUsuarioAdminProps {
  usuario: UsuarioAdministrable;
  catalogoPermisos: DefinicionPermiso[];
  onCambiarRol: (rol: UserRole) => void;
  onAlternarActivo: () => void;
  onAlternarPermiso: (permiso: PermisoSistema) => void;
  onGuardarEdicion: (payload: ActualizarUsuarioAdminPayload) => Promise<void>;
}

function TarjetaUsuarioAdmin({
  usuario: u,
  catalogoPermisos,
  onCambiarRol,
  onAlternarActivo,
  onAlternarPermiso,
  onGuardarEdicion,
}: TarjetaUsuarioAdminProps) {
  const [editando, setEditando] = useState(false);
  const [nombreEditado, setNombreEditado] = useState(u.nombreCompleto);
  const [passwordEditada, setPasswordEditada] = useState('');
  const [guardando, setGuardando] = useState(false);

  function abrirEdicion() {
    setNombreEditado(u.nombreCompleto);
    setPasswordEditada('');
    setEditando((v) => !v);
  }

  async function manejarGuardarEdicion(e: FormEvent) {
    e.preventDefault();
    const payload: ActualizarUsuarioAdminPayload = {
      nombreCompleto: nombreEditado.trim(),
    };
    if (passwordEditada.trim().length > 0) {
      payload.password = passwordEditada;
    }
    setGuardando(true);
    try {
      await onGuardarEdicion(payload);
      setEditando(false);
      setPasswordEditada('');
    } catch {
      // El aviso superior ya muestra el error devuelto por el servicio.
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div
      className={`rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 ${
        !u.activo ? 'opacity-60' : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--borde-sutil)] pb-3">
        <div>
          <p className="font-semibold text-[var(--color-tinta)]">{u.nombreCompleto}</p>
          <p className="font-mono text-xs text-[var(--color-tinta-terciaria)]">{u.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={`Rol de ${u.nombreCompleto}`}
            value={u.rol}
            onChange={(e) => onCambiarRol(e.target.value as UserRole)}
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
            onClick={abrirEdicion}
            aria-label={`Editar ${u.nombreCompleto}`}
            className="btn-tactil inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--borde-control)] px-2.5 text-xs font-semibold text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]"
          >
            <Pencil className="h-3.5 w-3.5" />
            Editar
          </button>

          <button
            type="button"
            onClick={onAlternarActivo}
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

      {editando && (
        <form
          onSubmit={manejarGuardarEdicion}
          className="mt-3 grid gap-3 rounded-lg border border-[var(--borde-sutil)] bg-[var(--color-inset)]/60 p-3 sm:grid-cols-2"
        >
          <div>
            <label
              htmlFor={`usuario-editar-nombre-${u.id}`}
              className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
            >
              Nombre completo *
            </label>
            <input
              id={`usuario-editar-nombre-${u.id}`}
              type="text"
              required
              minLength={3}
              value={nombreEditado}
              onChange={(e) => setNombreEditado(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor={`usuario-editar-password-${u.id}`}
              className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
            >
              Nueva contraseña (opcional, mín. 8 caracteres)
            </label>
            <input
              id={`usuario-editar-password-${u.id}`}
              type="password"
              minLength={8}
              placeholder="Dejar vacío para mantener la actual"
              value={passwordEditada}
              onChange={(e) => setPasswordEditada(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-3 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              disabled={guardando}
              onClick={() => setEditando(false)}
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
      )}

      {/* Matriz granular de permisos (añadir / quitar permisos) */}
      <div className="mt-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--color-tinta-terciaria)]">
          <Shield className="h-3.5 w-3.5 text-clinica-600" />
          Permisos asignados (clic para activar o revocar)
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {catalogoPermisos.map((perm) => {
            const activo =
              u.rol === 'OWNER' || u.rol === 'ADMIN' || u.permisos.includes(perm.clave);
            const bloqueadoPorRol = u.rol === 'OWNER' || u.rol === 'ADMIN';
            const idControlPermiso = `permiso-${u.id}-${perm.clave}`;
            return (
              <label
                key={perm.clave}
                htmlFor={idControlPermiso}
                aria-label={`${perm.etiqueta}: ${perm.descripcion}`}
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition-colors ${
                  activo
                    ? 'border-clinica-200 bg-clinica-50/50'
                    : 'border-[var(--borde-sutil)] bg-[var(--color-inset)]/40'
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
    </div>
  );
}
