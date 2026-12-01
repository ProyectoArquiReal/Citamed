import { describe, expect, it, vi } from 'vitest';
import { ListarServiciosUseCase } from './listar-servicios.use-case';
import { ListarEspecialistasUseCase } from './listar-especialistas.use-case';

describe('cache multi-tenant del catálogo', () => {
  it('lee y guarda servicios con clave de consultorio y TTL de 60 segundos', async () => {
    const servicios = [{ id: 'servicio-1' }] as never[];
    const repository = { listarServiciosActivos: vi.fn().mockResolvedValue(servicios) };
    const cache = { obtener: vi.fn().mockResolvedValue(undefined), guardar: vi.fn() };
    const useCase = new ListarServiciosUseCase(repository, cache);

    await expect(useCase.execute('clinica-1')).resolves.toBe(servicios);
    expect(cache.obtener).toHaveBeenCalledWith('catalogo:clinica-1:servicios');
    expect(cache.guardar).toHaveBeenCalledWith('catalogo:clinica-1:servicios', servicios, 60);

    const cached = new ListarServiciosUseCase(repository, {
      obtener: vi.fn().mockResolvedValue([{ id: 'cached' }]),
      guardar: vi.fn(),
    });
    await expect(cached.execute('clinica-2')).resolves.toEqual([{ id: 'cached' }]);
    expect(repository.listarServiciosActivos).toHaveBeenCalledOnce();
  });

  it('usa un namespace distinto para especialistas y mantiene tenant en la clave', async () => {
    const especialistas = [{ id: 'especialista-1' }] as never[];
    const repository = { listarEspecialistasActivos: vi.fn().mockResolvedValue(especialistas) };
    const cache = { obtener: vi.fn().mockResolvedValue(undefined), guardar: vi.fn() };

    await expect(new ListarEspecialistasUseCase(repository, cache).execute('clinica-a'))
      .resolves.toBe(especialistas);
    expect(cache.obtener).toHaveBeenCalledWith('catalogo:clinica-a:especialistas');
    expect(cache.guardar).toHaveBeenCalledWith(
      'catalogo:clinica-a:especialistas',
      especialistas,
      60,
    );
  });
});
