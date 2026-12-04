import { describe, expect, it, vi } from 'vitest';
import { ListarCitasPorRangoUseCase } from './listar-citas-por-rango.use-case';
import { CitaRepository } from '../../domain/repositories/cita.repository';

describe('ListarCitasPorRangoUseCase', () => {
  const consultorioId = '01935a00-0000-7000-8000-000000000001';

  function crearRepo() {
    return {
      listarPorFecha: vi.fn().mockResolvedValue([]),
      listarPorRango: vi.fn().mockResolvedValue([]),
      conTransaccionDelConsultorio: vi.fn(),
    } satisfies CitaRepository;
  }

  it('consulta un rango válido de semana/mes/año con filtros normalizados', async () => {
    const repo = crearRepo();
    const useCase = new ListarCitasPorRangoUseCase(repo);

    await useCase.execute(consultorioId, {
      desde: '2026-12-01',
      hasta: '2026-12-31',
      especialistaId: '01935a00-0000-7000-8000-000000000021',
      estado: 'reservada',
      busqueda: '  Laura  ',
    });

    expect(repo.listarPorRango).toHaveBeenCalledTimes(1);
    const [, filtros] = repo.listarPorRango.mock.calls[0];
    expect(filtros.desde.value).toBe('2026-12-01');
    expect(filtros.hasta.value).toBe('2026-12-31');
    expect(filtros.estado).toBe('RESERVADA');
    expect(filtros.busqueda).toBe('Laura');
  });

  it('rechaza si hasta es anterior a desde', async () => {
    const useCase = new ListarCitasPorRangoUseCase(crearRepo());
    await expect(
      useCase.execute(consultorioId, { desde: '2026-12-10', hasta: '2026-12-01' }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_DATE_RANGE' });
  });

  it('rechaza parámetros de fecha faltantes y un UUID de servicio inválido', async () => {
    const useCase = new ListarCitasPorRangoUseCase(crearRepo());
    await expect(useCase.execute(consultorioId, { desde: '2026-12-01' })).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_DATE_RANGE',
    });
    await expect(
      useCase.execute(consultorioId, {
        desde: '2026-12-01',
        hasta: '2026-12-07',
        servicioId: 'servicio-inválido',
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_SERVICE_ID' });
  });

  it('usa la consulta diaria si el repositorio no implementa rangos', async () => {
    const repo: CitaRepository = {
      listarPorFecha: vi.fn().mockResolvedValue(['cita-del-día']),
      conTransaccionDelConsultorio: vi.fn(),
    };
    const useCase = new ListarCitasPorRangoUseCase(repo);

    await expect(
      useCase.execute(consultorioId, {
        desde: '2026-12-01',
        hasta: '2026-12-01',
      }),
    ).resolves.toEqual(['cita-del-día']);
    expect(repo.listarPorFecha).toHaveBeenCalledWith(
      consultorioId,
      expect.objectContaining({ value: '2026-12-01' }),
    );
  });

  it('rechaza rangos superiores a 366 días', async () => {
    const useCase = new ListarCitasPorRangoUseCase(crearRepo());
    await expect(
      useCase.execute(consultorioId, { desde: '2025-01-01', hasta: '2026-06-01' }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'DATE_RANGE_TOO_LARGE' });
  });

  it('rechaza estados o UUID de especialista inválidos', async () => {
    const useCase = new ListarCitasPorRangoUseCase(crearRepo());
    await expect(
      useCase.execute(consultorioId, {
        desde: '2026-12-01',
        hasta: '2026-12-07',
        especialistaId: 'no-es-uuid',
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_SPECIALIST_ID' });

    await expect(
      useCase.execute(consultorioId, {
        desde: '2026-12-01',
        hasta: '2026-12-07',
        estado: 'INEXISTENTE',
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_CITA_STATUS' });
  });
});
