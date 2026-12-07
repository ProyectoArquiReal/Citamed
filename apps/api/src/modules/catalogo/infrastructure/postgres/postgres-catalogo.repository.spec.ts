import { describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '../../../../shared/database/database.service';
import { PostgresCatalogoRepository } from './postgres-catalogo.repository';

describe('PostgresCatalogoRepository', () => {
  it('incluye duración y precio al listar servicios del consultorio', async () => {
    const consultorioId = '01935a00-0000-7000-8000-000000000001';
    const client = {
      query: vi.fn().mockResolvedValue({
        rows: [
          {
            id: '01935a00-0000-7000-8000-000000000033',
            codigo: 'PRO-001',
            nombre: 'Endodoncia unirradicular',
            descripcion: 'Tratamiento de conducto.',
            tipo: 'PROCEDIMIENTO',
            duracionMinutos: 60,
            precioBase: 180,
            requiereInsumos: true,
          },
        ],
      }),
    };
    const db = {
      withTenantTx: vi.fn(
        async (_tenantId: string, operation: (tx: typeof client) => unknown) =>
          operation(client),
      ),
    } as unknown as DatabaseService;
    const repository = new PostgresCatalogoRepository(db);

    const servicios = await repository.listarServiciosActivos(consultorioId);

    expect(db.withTenantTx).toHaveBeenCalledWith(
      consultorioId,
      expect.any(Function),
    );
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('duracion_minutos AS "duracionMinutos"'),
    );
    expect(servicios[0]).toMatchObject({
      codigo: 'PRO-001',
      duracionMinutos: 60,
      precioBase: 180,
    });
  });
});
