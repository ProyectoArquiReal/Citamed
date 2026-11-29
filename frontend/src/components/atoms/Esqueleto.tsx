// Átomo: barras grises animadas mientras carga (skeleton). Evita el "salto" de la página
// y le indica al usuario que se está consultando la API.
export default function Esqueleto({ filas = 3 }: { filas?: number }) {
  return (
    <div className="space-y-3" aria-label="Cargando">
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200/70" />
      ))}
    </div>
  );
}
