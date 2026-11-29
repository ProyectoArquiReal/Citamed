import { AlertCircle, Check } from "lucide-react";

export type TipoAviso = "ok" | "error";

// Átomo: aviso verde (éxito) o rojo (error) tras una acción. role="status" lo anuncia
// a lectores de pantalla sin robar el foco.
export default function Aviso({ tipo, texto }: { tipo: TipoAviso; texto: string }) {
  const ok = tipo === "ok";
  return (
    <div
      role="status"
      className={`flex items-center gap-2 rounded-lg px-4 py-3 text-sm ring-1 ${
        ok ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-rose-50 text-rose-800 ring-rose-200"
      }`}
    >
      {ok ? <Check className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
      {texto}
    </div>
  );
}
