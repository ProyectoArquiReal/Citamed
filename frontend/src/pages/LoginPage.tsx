import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Package, ShieldCheck, UserPlus } from 'lucide-react';
import { login, loginDemo, register } from '../services/authService';
import { mensajeDeError, USANDO_MOCKS } from '../services/citasService';
import type { UserRole } from '../types/auth';
import { APP_VERSION } from '../constants/version';

type ModoAcceso = 'login' | 'registro';

/** Pantalla de inicio de sesión para el personal; el autorregistro está deshabilitado. */
export function LoginPage({ modoInicial = 'login' }: { modoInicial?: ModoAcceso }) {
  const navigate = useNavigate();
  const [modo, setModo] = useState<ModoAcceso>(
    modoInicial === 'registro' ? 'login' : modoInicial,
  );
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rolRegistro, setRolRegistro] = useState<'RECEPCION' | 'ADMIN_BODEGA' | 'ESPECIALISTA'>(
    'RECEPCION',
  );
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const redirectByRole = (role: UserRole) => {
    if (role === 'ADMIN_BODEGA') {
      navigate('/inventario');
    } else if (role === 'OWNER' || role === 'ADMIN') {
      navigate('/inicio');
    } else {
      navigate('/agenda');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (modo === 'login') {
        const session = await login({ email, password });
        redirectByRole(session.role);
      } else {
        const session = await register({
          nombreCompleto: nombreCompleto.trim(),
          email: email.trim(),
          password,
          rol: rolRegistro,
        });
        redirectByRole(session.role);
      }
    } catch (err) {
      if (modo === 'registro') {
        setError(
          mensajeDeError(err, {
            409: 'Ya existe una cuenta registrada con ese correo electrónico.',
            400: 'Revisa el nombre, correo y una contraseña de al menos 8 caracteres.',
          }),
        );
      } else {
        setError(
          'No se pudo iniciar sesión. Verifica tus credenciales o la conexión con el servidor.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = (role: UserRole) => {
    const correos: Record<UserRole, string> = {
      OWNER: 'admin@sonrisaintegral.ec',
      ADMIN: 'admin@sonrisaintegral.ec',
      RECEPCION: 'recepcion@sonrisaintegral.ec',
      ADMIN_BODEGA: 'bodega@sonrisaintegral.ec',
      ESPECIALISTA: 'especialista@sonrisaintegral.ec',
    };
    const session = loginDemo(correos[role], role);
    redirectByRole(session.role);
  };

  return (
    <div className="grid min-h-screen bg-[var(--color-lienzo)] lg:grid-cols-12">
      {/* Panel izquierdo: identidad clínica sobria */}
      <div className="hidden flex-col justify-between border-r border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-10 lg:col-span-5 lg:flex">
        <div className="flex items-center gap-3">
          <img
            src="/logo-citamed-positivo.png"
            alt="Logo de Citamed"
            className="h-12 w-12 object-contain"
          />
          <div>
            <p className="text-base font-bold text-[var(--color-tinta)]">Clínica Sonrisa</p>
            <p className="text-xs text-[var(--color-tinta-terciaria)]">Citamed Studio</p>
          </div>
        </div>

        <div className="space-y-6">
          <h1 className="text-3xl font-bold leading-tight text-[var(--color-tinta)]">
            Agenda clínica, inventario y control total para tu consultorio.
          </h1>
          <ul className="space-y-4 text-sm text-[var(--color-tinta-secundaria)]">
            <li className="flex items-start gap-3">
              <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-clinica-600" />
              <span>
                Agendamiento visual con calendario mensual y agenda por día, semana, mes y año estilo hoja de cálculo.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Package className="mt-0.5 h-4 w-4 shrink-0 text-clinica-600" />
              <span>
                Control de insumos en dos fases (físico vs. comprometido), productos y recetas por procedimiento.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-clinica-600" />
              <span>
                Gestión de especialistas, horarios laborales semanales y permisos granulares por usuario.
              </span>
            </li>
          </ul>
        </div>

        <p className="font-mono text-xs text-[var(--color-tinta-tenue)]">
          Instancia clínica única · v{APP_VERSION}
        </p>
      </div>

      {/* Panel derecho: formulario de acceso */}
      <div className="flex items-center justify-center p-6 sm:p-10 lg:col-span-7">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-7 shadow-xs">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-[var(--color-tinta)]">
              {modo === 'login' ? 'Ingreso de personal' : 'Crear cuenta de personal'}
            </h2>
            <p className="text-sm text-[var(--color-tinta-terciaria)]">
              {modo === 'login'
                ? 'Accede con tu correo institucional para gestionar la clínica.'
                : 'Registra tu usuario en la clínica para acceder a la agenda e inventario.'}
            </p>
          </div>

          {/* Selector Iniciar sesión / Registrarse */}
          <div
            role="tablist"
            className="grid grid-cols-2 rounded-lg bg-[var(--color-inset)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={modo === 'login'}
              onClick={() => {
                setModo('login');
                setError('');
              }}
              className={`btn-tactil rounded-md py-1.5 text-xs font-semibold ${
                modo === 'login'
                  ? 'bg-[var(--color-superficie)] text-clinica-700 shadow-xs'
                  : 'text-[var(--color-tinta-secundaria)]'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modo === 'registro'}
              aria-disabled="true"
              disabled
              title="El registro está deshabilitado en esta versión."
              className={`btn-tactil inline-flex cursor-not-allowed items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold opacity-50 ${
                modo === 'registro'
                  ? 'bg-[var(--color-superficie)] text-clinica-700 shadow-xs'
                  : 'text-[var(--color-tinta-secundaria)]'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Registrarse
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {modo === 'registro' && (
              <div>
                <label
                  htmlFor="nombreCompleto"
                  className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                >
                  Nombre completo
                </label>
                <input
                  id="nombreCompleto"
                  name="nombreCompleto"
                  type="text"
                  required
                  minLength={3}
                  placeholder="Ej. Dra. Sofía Delgado"
                  value={nombreCompleto}
                  onChange={(e) => setNombreCompleto(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm text-[var(--color-tinta)]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
              >
                Correo electrónico
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                placeholder="usuario@sonrisaintegral.ec"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm text-[var(--color-tinta)]"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
              >
                Contraseña
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={modo === 'registro' ? 8 : 1}
                placeholder={modo === 'registro' ? 'Mínimo 8 caracteres' : '••••••••'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm text-[var(--color-tinta)]"
              />
            </div>

            {modo === 'registro' && (
              <div>
                <label
                  htmlFor="rolRegistro"
                  className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                >
                  Perfil inicial
                </label>
                <select
                  id="rolRegistro"
                  value={rolRegistro}
                  onChange={(e) =>
                    setRolRegistro(
                      e.target.value as 'RECEPCION' | 'ADMIN_BODEGA' | 'ESPECIALISTA',
                    )
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm text-[var(--color-tinta)]"
                >
                  <option value="RECEPCION">Recepción (agenda y citas)</option>
                  <option value="ADMIN_BODEGA">Administrador de Bodega (inventario)</option>
                  <option value="ESPECIALISTA">Especialista clínico</option>
                </select>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-tactil h-10 w-full rounded-lg bg-clinica-600 text-sm font-semibold text-white hover:bg-clinica-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? modo === 'login'
                  ? 'Ingresando...'
                  : 'Creando cuenta...'
                : modo === 'login'
                  ? 'Iniciar sesión'
                  : 'Crear cuenta y entrar'}
            </button>
          </form>

          {USANDO_MOCKS && (
            <div className="space-y-2 border-t border-[var(--borde-sutil)] pt-4">
              <p className="text-center text-xs text-[var(--color-tinta-terciaria)]">
                Acceso rápido (modo prueba sin servidor)
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleDemoLogin('OWNER')}
                  className="btn-tactil rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2 py-2 text-xs font-semibold text-clinica-700 hover:bg-clinica-50"
                >
                  Propietario
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoLogin('RECEPCION')}
                  className="btn-tactil rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2 py-2 text-xs font-medium text-[var(--color-tinta-secundaria)] hover:bg-clinica-50"
                >
                  Recepción
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoLogin('ADMIN_BODEGA')}
                  className="btn-tactil rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2 py-2 text-xs font-medium text-[var(--color-tinta-secundaria)] hover:bg-clinica-50"
                >
                  Bodega
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
