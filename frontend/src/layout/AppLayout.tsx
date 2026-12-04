import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CalendarPlus,
  Home,
  LogOut,
  Menu,
  Package,
  SlidersHorizontal,
  Stethoscope,
  X,
} from 'lucide-react';
import { getSession, logout, tienePermisoSesion } from '../services/authService';
import { INVENTARIO_HABILITADO } from '../constants/funciones';
import { APP_VERSION } from '../constants/version';
import type { PermisoSistema } from '../types/auth';

interface ItemNavegacion {
  to: string;
  texto: string;
  Icono: typeof Home;
  permisoRequerido?: PermisoSistema;
}

const ETIQUETA_ROL: Record<string, string> = {
  OWNER: 'Propietario',
  ADMIN: 'Administrador',
  RECEPCION: 'Recepción',
  ADMIN_BODEGA: 'Admin Bodega',
  ESPECIALISTA: 'Especialista',
};

/**
 * Layout global de Citamed Studio:
 * riel lateral clínico sobre el mismo lienzo cálido (sin fragmentar el espacio),
 * cajón móvil responsivo y pie de versión centralizado.
 */
export default function AppLayout() {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const navigate = useNavigate();
  const sesion = getSession();

  const puedeAdministrar =
    tienePermisoSesion(sesion, 'horarios:gestionar') ||
    tienePermisoSesion(sesion, 'especialistas:gestionar') ||
    tienePermisoSesion(sesion, 'usuarios:gestionar') ||
    tienePermisoSesion(sesion, 'servicios:gestionar');
  const soloPuedeGestionarHorarios =
    tienePermisoSesion(sesion, 'horarios:gestionar') &&
    !tienePermisoSesion(sesion, 'especialistas:gestionar') &&
    !tienePermisoSesion(sesion, 'usuarios:gestionar') &&
    !tienePermisoSesion(sesion, 'servicios:gestionar');

  const todosLosEnlaces: ItemNavegacion[] = [
    { to: '/inicio', texto: 'Inicio', Icono: Home },
    { to: '/agendar', texto: 'Agendar cita', Icono: CalendarPlus, permisoRequerido: 'citas:agendar' },
    { to: '/agenda', texto: 'Agenda', Icono: CalendarDays, permisoRequerido: 'agenda:ver' },
    ...(INVENTARIO_HABILITADO
      ? [{ to: '/inventario', texto: 'Inventario', Icono: Package, permisoRequerido: 'inventario:ver' as PermisoSistema }]
      : []),
    ...(puedeAdministrar
      ? [
          {
            to: '/administracion',
            texto: soloPuedeGestionarHorarios ? 'Horarios' : 'Administración',
            Icono: SlidersHorizontal,
          },
        ]
      : []),
  ];
  const enlaces = todosLosEnlaces.filter(
    (item) => !item.permisoRequerido || tienePermisoSesion(sesion, item.permisoRequerido),
  );

  const cerrarSesion = () => {
    logout();
    navigate('/login');
  };

  function claseEnlace({ isActive }: { isActive: boolean }) {
    return `btn-tactil flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
      isActive
        ? 'bg-clinica-100/80 text-clinica-700 font-semibold'
        : 'text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)] hover:text-[var(--color-tinta)]'
    }`;
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Barra superior solo en móvil/tablet */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[var(--borde-sutil)] bg-[var(--color-lienzo)]/95 px-4 backdrop-blur-xs lg:hidden">
        <NavLink to="/inicio" className="flex items-center gap-2 font-semibold text-clinica-700">
          <Stethoscope className="h-5 w-5" />
          <span>Citamed Studio</span>
        </NavLink>
        <button
          type="button"
          className="btn-tactil rounded-lg p-2 text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]"
          onClick={() => setMenuAbierto((v) => !v)}
          aria-label="Abrir menú"
        >
          {menuAbierto ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Menú móvil desplegable */}
      {menuAbierto && (
        <div className="border-b border-[var(--borde-sutil)] bg-[var(--color-superficie)] px-4 py-3 lg:hidden">
          <nav className="flex flex-col gap-1">
            {enlaces.map(({ to, texto, Icono }) => (
              <NavLink
                key={to}
                to={to}
                className={claseEnlace}
                onClick={() => setMenuAbierto(false)}
              >
                <Icono className="h-4 w-4" />
                {texto}
              </NavLink>
            ))}
          </nav>
          <div className="mt-3 flex items-center justify-between border-t border-[var(--borde-sutil)] pt-3 text-xs">
            <div className="min-w-0">
              <p className="truncate font-semibold text-[var(--color-tinta)]">
                {sesion?.nombre ?? sesion?.email}
              </p>
              <p className="text-[var(--color-tinta-terciaria)]">
                {ETIQUETA_ROL[sesion?.role ?? ''] ?? sesion?.role}
              </p>
            </div>
            <button
              type="button"
              onClick={cerrarSesion}
              className="btn-tactil inline-flex items-center gap-1.5 rounded-lg border border-[var(--borde-control)] px-2.5 py-1.5 font-medium text-[var(--color-tinta-secundaria)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          </div>
        </div>
      )}

      {/* Riel lateral izquierdo en escritorio (mismo fondo que el lienzo + borde sutil) */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[var(--borde-sutil)] lg:bg-[var(--color-lienzo)] lg:px-3 lg:py-5">
        <div className="space-y-6">
          <NavLink to="/inicio" className="flex items-center gap-2.5 px-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-clinica-600 text-white">
              <Stethoscope className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-bold text-[var(--color-tinta)]">Clínica Sonrisa</p>
              <p className="text-[11px] font-medium text-[var(--color-tinta-terciaria)]">
                Citamed Studio
              </p>
            </div>
          </NavLink>

          <nav aria-label="Navegación principal" className="flex flex-col gap-1">
            {enlaces.map(({ to, texto, Icono }) => (
              <NavLink key={to} to={to} className={claseEnlace}>
                <Icono className="h-4 w-4 shrink-0" />
                {texto}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="space-y-3 border-t border-[var(--borde-sutil)] pt-4">
          {sesion && (
            <div className="px-2.5">
              <p className="truncate text-xs font-semibold text-[var(--color-tinta)]">
                {sesion.nombre ?? sesion.email}
              </p>
              <p className="truncate text-[11px] text-[var(--color-tinta-terciaria)]">
                {ETIQUETA_ROL[sesion.role] ?? sesion.role}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={cerrarSesion}
            className="btn-tactil flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)] hover:text-rose-700"
          >
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </button>
          <p className="px-2.5 font-mono text-[10px] text-[var(--color-tinta-tenue)]">
            v{APP_VERSION}
          </p>
        </div>
      </aside>

      {/* Área de trabajo principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
        <footer className="border-t border-[var(--borde-sutil)] px-6 py-3 text-center text-xs text-[var(--color-tinta-tenue)] lg:hidden">
          Agendamiento de Citas Médicas · v{APP_VERSION}
        </footer>
      </div>
    </div>
  );
}
