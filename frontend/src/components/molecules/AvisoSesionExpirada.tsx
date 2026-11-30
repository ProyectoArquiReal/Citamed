import { useEffect, useState } from "react";
import { SESION_EXPIRADA_KEY } from "../../services/api";

// Molécula: explica en /login que la sesión venció (la marca la deja el interceptor 401 de api.ts).
export default function AvisoSesionExpirada() {
  const [visible] = useState(() => sessionStorage.getItem(SESION_EXPIRADA_KEY) === "1");

  useEffect(() => {
    sessionStorage.removeItem(SESION_EXPIRADA_KEY);
  }, []);

  if (!visible) return null;
  return (
    <p role="status" className="fixed inset-x-0 top-0 z-20 bg-amber-100 px-4 py-3 text-center text-sm text-amber-900">
      Tu sesión expiró. Vuelve a iniciar sesión.
    </p>
  );
}
