import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { login, loginDemo } from '../services/authService';
import { USANDO_MOCKS } from '../services/citasService';
import type { UserRole } from '../types/auth';
import PiePagina from '../components/atoms/PiePagina';

type ModoAcceso = 'login' | 'registro';

/** Pantalla de inicio de sesión para el personal; el autorregistro está deshabilitado. */
export function LoginPage({ modoInicial: _modoInicial = 'login' }: { modoInicial?: ModoAcceso }) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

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
      const session = await login({ email, password });
      redirectByRole(session.role);
    } catch {
      setError(
        'No se pudo iniciar sesión. Verifica tus credenciales o la conexión con el servidor.',
      );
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
    <div className="flex min-h-screen flex-col bg-[var(--color-lienzo)]">
      <div className="grid flex-1 lg:grid-cols-2">
        {/* Panel izquierdo: identidad clínica centrada */}
        <div className="flex flex-col items-center justify-center border-b border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-10 text-center lg:border-r lg:border-b-0">
          <img
            src="/logo-citamed-positivo.png"
            alt="Logo de Citamed"
            className="h-40 w-40 object-contain sm:h-48 sm:w-48"
          />
          <p className="mt-4 text-lg font-bold text-[var(--color-tinta)]">Citamed</p>
          <h1 className="mt-6 text-2xl font-bold tracking-tight text-[var(--color-tinta)]">
            ¡BIENVENIDO A CLÍNICA SONRISA!
          </h1>
        </div>

        {/* Panel derecho: formulario de acceso */}
        <div className="flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-md space-y-6 rounded-2xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-7 shadow-xs">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-[var(--color-tinta)]">
                Ingreso de personal
              </h2>
              <p className="text-sm text-[var(--color-tinta-terciaria)]">
                Accede con tu correo institucional para gestionar la clínica.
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
                aria-selected="true"
                onClick={() => {
                  setError('');
                }}
                className="btn-tactil rounded-md bg-[var(--color-superficie)] py-1.5 text-xs font-semibold text-clinica-700 shadow-xs"
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                role="tab"
                aria-selected="false"
                aria-disabled="true"
                disabled
                title="El registro está deshabilitado en esta versión."
                className="btn-tactil inline-flex cursor-not-allowed items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold text-[var(--color-tinta-secundaria)] opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Registrarse
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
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
                  minLength={1}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm text-[var(--color-tinta)]"
                />
              </div>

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
                {loading ? 'Ingresando...' : 'Iniciar sesión'}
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

      <PiePagina />
    </div>
  );
}
