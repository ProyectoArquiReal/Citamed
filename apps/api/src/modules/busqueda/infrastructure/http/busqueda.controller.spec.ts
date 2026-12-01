import { describe, expect, it, vi } from 'vitest';
import { BusquedaController } from './busqueda.controller';

describe('BusquedaController', () => {
  it('envuelve en data la búsqueda delegada con el consultorio autenticado', async () => {
    const useCase = { execute: vi.fn().mockResolvedValue([{ codigo: 'CITA-001' }]) };
    const controller = new BusquedaController(useCase);
    await expect(
      controller.buscar({ consultorioId: 'clinica-1' } as never, 'CITA-001'),
    ).resolves.toEqual({ data: [{ codigo: 'CITA-001' }] });
    expect(useCase.execute).toHaveBeenCalledWith('clinica-1', 'CITA-001');
  });
});
