import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getSession } from "../services/authService";

// Guarda de rutas: sin sesión se vuelve a /login (también al usar "Atrás" después de Salir).
// Es una ayuda de navegación: la seguridad real la aplica el backend validando el JWT en cada petición.
export default function RutaProtegida() {
  useLocation(); // vuelve a evaluar la sesión en cada cambio de ruta
  return getSession()?.token ? <Outlet /> : <Navigate to="/login" replace />;
}
