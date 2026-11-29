// Átomo: píldora "Etiqueta: N" usada en el resumen del día.
export default function Contador({ etiqueta, valor, clases }: { etiqueta: string; valor: number; clases: string }) {
  return (
    <span className={`rounded-full px-3 py-1 ring-1 ring-inset ${clases}`}>
      {etiqueta}: <strong>{valor}</strong>
    </span>
  );
}
