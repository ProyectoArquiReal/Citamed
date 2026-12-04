import { Link } from "react-router-dom";
import { getSession } from "../services/authService";
import PiePagina from "../components/atoms/PiePagina";

// Dirección que no existe (404 de la SPA).
export default function NoEncontrada() {
  const destino = getSession()?.token ? "/inicio" : "/login";
  return (
    <div className="flex min-h-screen flex-col">
      <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Página no encontrada</h1>
        <p className="text-slate-600">La dirección que escribiste no existe.</p>
        <Link to={destino} className="rounded-lg bg-clinica-600 px-4 py-2 text-sm font-medium text-white hover:bg-clinica-700">
          {destino === "/inicio" ? "Ir al inicio" : "Iniciar sesión"}
        </Link>
      </main>
      <PiePagina />
    </div>
  );
}
