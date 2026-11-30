import type { Insumo, RecetaItem } from "../types/inventario";

// Datos de prueba del Top 15 de Insumos Críticos (forma exacta del contrato §1.4).
// Hay insumos en rojo/amarillo/verde a propósito para demostrar el semáforo.
function insumo(
  id: string,
  nombre: string,
  unidadMedida: string,
  stockFisico: number,
  stockComprometido: number,
  stockMinimo: number,
): Insumo {
  const stockDisponibleReal = stockFisico - stockComprometido;
  return {
    id,
    nombre,
    unidadMedida,
    stockFisico,
    stockComprometido,
    stockDisponibleReal,
    stockMinimo,
    alertaReposicion: stockDisponibleReal < stockMinimo,
  };
}

export const insumosMock: Insumo[] = [
  insumo("ins-01", "Cartucho de anestesia (lidocaína 2%)", "CARTUCHO", 12, 10, 5),
  insumo("ins-02", "Kit de esterilización", "KIT", 20, 12, 6),
  insumo("ins-03", "Lima de endodoncia (juego)", "JUEGO", 6, 4, 3),
  insumo("ins-04", "Resina fotopolimerizable A2", "JERINGA", 9, 2, 4),
  insumo("ins-05", "Guantes de nitrilo", "CAJA", 40, 5, 10),
  insumo("ins-06", "Mascarillas quirúrgicas", "CAJA", 25, 3, 8),
  insumo("ins-07", "Ácido grabador 37%", "JERINGA", 7, 2, 3),
  insumo("ins-08", "Adhesivo dental", "FRASCO", 5, 1, 2),
  insumo("ins-09", "Pasta profiláctica", "FRASCO", 4, 3, 3),
  insumo("ins-10", "Hilo retractor", "UNIDAD", 15, 2, 5),
  insumo("ins-11", "Agujas dentales cortas", "CAJA", 10, 4, 4),
  insumo("ins-12", "Algodón en rollo", "PAQUETE", 30, 6, 8),
  insumo("ins-13", "Eyectores de saliva", "PAQUETE", 18, 4, 6),
  insumo("ins-14", "Cemento de ionómero de vidrio", "KIT", 3, 1, 2),
  insumo("ins-15", "Hipoclorito de sodio 5%", "FRASCO", 8, 2, 3),
];

// Recetas por servicio PROCEDIMIENTO. Los IDs coinciden con SERVICIOS_MOCK de /agendar (ACM-8).
export const recetasMock: Record<string, RecetaItem[]> = {
  "srv-002": [
    // Profilaxis y Limpieza Dental
    { insumoId: "ins-09", cantidadRequerida: 1 },
    { insumoId: "ins-05", cantidadRequerida: 1 },
    { insumoId: "ins-13", cantidadRequerida: 1 },
  ],
  "srv-003": [
    // Restauración Estética Simple
    { insumoId: "ins-01", cantidadRequerida: 2 },
    { insumoId: "ins-04", cantidadRequerida: 1 },
    { insumoId: "ins-07", cantidadRequerida: 1 },
    { insumoId: "ins-08", cantidadRequerida: 1 },
  ],
};
