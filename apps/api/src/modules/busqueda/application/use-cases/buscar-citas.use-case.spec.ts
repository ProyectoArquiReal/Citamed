import { describe, expect, it, vi } from 'vitest';
import { ApplicationError } from '../../../../shared/application/application-error';
import { BuscarCitasUseCase } from './buscar-citas.use-case';

describe('BuscarCitasUseCase', () => {
  it('normaliza espacios y delega búsqueda dentro del tenant', async () => {
    const citas = [{ codigo: 'CITA-001' }];
    const repository = { buscar: vi.fn().mockResolvedValue(citas) };
    const useCase = new BuscarCitasUseCase(repository);
    await expect(useCase.execute('clinica-1', ' CITA-001 ')).resolves.toBe(citas);
    expect(repository.buscar).toHaveBeenCalledWith('clinica-1', 'CITA-001');
  });

  it.each(['', 'a', 'x'.repeat(101)])('rechaza consulta de longitud inválida %s', (q) => {
    const repository = { buscar: vi.fn() };
    const useCase = new BuscarCitasUseCase(repository);
    expect(() => useCase.execute('clinica-1', q)).toThrow(ApplicationError);
    expect(repository.buscar).not.toHaveBeenCalled();
  });
});
