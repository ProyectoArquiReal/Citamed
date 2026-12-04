import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getSession, tienePermisoSesion } from "../services/authService";
import type { PermisoSistema } from "../types/auth";

interface Props {
  permisoRequerido?: PermisoSistema;
}

// Guarda de rutas: sin sesión se vuelve a /login (también al usar "Atrás" después de Salir).
// Es una ayuda de navegación: la seguridad real la aplica el backend validando el JWT en cada petición.
export default function RutaProtegida({ permisoRequerido }: Props) {
  useLocation(); // vuelve a evaluar la sesión en cada cambio de ruta
  const sesion = getSession();
  if (!sesion?.token) return <Navigate to="/login" replace />;
  if (permisoRequerido && !tienePermisoSesion(sesion, permisoRequerido)) {
    return <Navigate to="/inicio" replace />;
  }
  return <Outlet />;
}
