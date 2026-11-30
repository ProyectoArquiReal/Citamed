import { Phone } from "lucide-react";

// Átomo: teléfono del paciente como enlace tel: (en celular se llama con un toque).
export default function Telefono({ telefono }: { telefono: string | null }) {
  if (!telefono) return <span className="block text-xs text-slate-400">Sin teléfono</span>;
  return (
    <a href={`tel:${telefono.replace(/\s/g, "")}`} className="flex items-center gap-1 text-xs text-clinica-600 hover:underline">
      <Phone className="h-3 w-3" />
      {telefono}
    </a>
  );
}
