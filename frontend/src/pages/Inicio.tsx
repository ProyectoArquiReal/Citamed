import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  Package,
  SlidersHorizontal,
} from 'lucide-react';
import { getSession, tienePermisoSesion } from '../services/authService';
import { INVENTARIO_HABILITADO } from '../constants/funciones';
import { fechaLarga, hoy } from '../utils/fechas';

/**
 * Vista de inicio operativo: resume accesos directos según los permisos reales de la sesión.
 */
export default function Inicio() {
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

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-1 border-b border-[var(--borde-sutil)] pb-5">
        <h1 className="text-2xl font-bold text-[var(--color-tinta)]">
          Hola{sesion?.nombre ? `, ${sesion.nombre}` : ''}
        </h1>
        <p className="text-sm text-[var(--color-tinta-terciaria)]">
          {fechaLarga(hoy())} · Clínica Dental Sonrisa Integral
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        {tienePermisoSesion(sesion, 'citas:agendar') && (
          <Link
            to="/agendar"
            className="group flex flex-col justify-between rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 transition-[border-color,background-color] hover:border-clinica-500"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[var(--color-tinta)]">
                  Agendar con calendario clínico
                </h2>
                <p className="text-sm text-[var(--color-tinta-terciaria)]">
                  Selecciona servicio, verifica stock en vivo y elige fecha y horario disponible sobre el calendario mensual.
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-clinica-50 text-clinica-600">
                <CalendarPlus className="h-5 w-5" />
              </span>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-clinica-700 group-hover:underline">
              Abrir flujo de agendamiento <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        )}

        {tienePermisoSesion(sesion, 'agenda:ver') && (
          <Link
            to="/agenda"
            className="group flex flex-col justify-between rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 transition-[border-color,background-color] hover:border-clinica-500"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[var(--color-tinta)]">
                  Agenda por día, semana, mes y año
                </h2>
                <p className="text-sm text-[var(--color-tinta-terciaria)]">
                  Filtra todo un período en formato hoja de cálculo, ordena columnas, actualiza estados y exporta a CSV.
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-clinica-50 text-clinica-600">
                <CalendarDays className="h-5 w-5" />
              </span>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-clinica-700 group-hover:underline">
              Abrir agenda <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        )}

        {INVENTARIO_HABILITADO && tienePermisoSesion(sesion, 'inventario:ver') && (
          <Link
            to="/inventario"
            className="group flex flex-col justify-between rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 transition-[border-color,background-color] hover:border-clinica-500"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[var(--color-tinta)]">
                  Inventario, productos y recetas
                </h2>
                <p className="text-sm text-[var(--color-tinta-terciaria)]">
                  Añade o retira insumos, controla stock comprometido vs. físico y configura las recetas por procedimiento.
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-clinica-50 text-clinica-600">
                <Package className="h-5 w-5" />
              </span>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-clinica-700 group-hover:underline">
              Gestionar inventario <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        )}

        {puedeAdministrar && (
          <Link
            to="/administracion"
            className="group flex flex-col justify-between rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 transition-[border-color,background-color] hover:border-clinica-500"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[var(--color-tinta)]">
                  {soloPuedeGestionarHorarios
                    ? 'Horarios de especialistas'
                    : 'Administración de la clínica'}
                </h2>
                <p className="text-sm text-[var(--color-tinta-terciaria)]">
                  {soloPuedeGestionarHorarios
                    ? 'Consulta la jornada semanal y actualiza los horarios de atención de cada especialista.'
                    : 'Configura especialistas y sus horarios semanales, administra servicios clínicos y asigna permisos por usuario.'}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-clinica-50 text-clinica-600">
                <SlidersHorizontal className="h-5 w-5" />
              </span>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-clinica-700 group-hover:underline">
              {soloPuedeGestionarHorarios ? 'Editar horarios' : 'Abrir administración'}{' '}
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}
